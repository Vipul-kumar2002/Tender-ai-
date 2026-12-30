import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { isBox, isBlank, norm } from '../services/pdfLayout.js';
import { resolveValue, isManual, ticked, bare } from './render.js';

const TOKEN = /\{\{([A-Za-z0-9_.:-]+)\}\}/g;
const RED = rgb(0.75, 0, 0), BLUE = rgb(0.12, 0.3, 0.62), BLACK = rgb(0.05, 0.05, 0.35);
const clean = (s) => String(s ?? '').replace(/₹/g, 'Rs.').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();

// Writes values for one annexure on the ORIGINAL pages. `pages` = layout pages of the range.
export async function overlayAnnexure(originalBytes, pages, a, ctx) {
  const src = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p.num - 1));
  copied.forEach((p) => out.addPage(p));
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const times = await out.embedFont(StandardFonts.TimesRoman);
  const pgOf = new Map(pages.map((p, i) => [p.num, copied[i]]));

  const missing = [], manual = [], unplaced = [];
  const reference = a.kind === 'reference';
  const resolve = (k) => resolveValue(k, ctx.plan, ctx.catalog, ctx.overrides, ctx.projectIndex);
  const flat = pages.flatMap((pg) => pg.lines.map((line) => ({ pg, line })));
  let cursor = 0;

  // ---------- drawing helpers ----------
  const fit = (text, width, size, f = bold) => { let s = size; while (s > 5.5 && f.widthOfTextAtSize(text, s) > width) s -= 0.5; return s; };
  const touched = new Set();
  const marks = []; // where we wrote something: used by the compare view to highlight it
  const pageIdx = new Map(pages.map((p, i) => [p.num, i]));
  const draw = (pg, x, y, text, { color = BLACK, width, size = 9, white, f = bold, hl, slot } = {}) => {
    touched.add(`${pg.num}:${Math.round(y / 3)}`);
    const t = clean(text);
    const page = pgOf.get(pg.num);
    if (!t) { if (white) page.drawRectangle({ x: white.x - 0.5, y: y - 3.2, width: white.w + 1, height: size + 4.2, color: rgb(1, 1, 1) }); return; }
    const sz = width ? fit(t, width, size, f) : size;
    const w = f.widthOfTextAtSize(t, sz);
    if (white) page.drawRectangle({ x: white.x - 0.5, y: y - 3.2, width: white.w + 1, height: sz + 4, color: rgb(1, 1, 1) });
    if (hl) page.drawRectangle({ x: x - 1, y: y - 1.5, width: w + 2, height: sz + 3, color: rgb(1, 0.97, 0.6) });
    let tx = x;
    if (slot && w < slot) tx = x + (slot - w) / 2; // centre short values inside a bracketed placeholder slot
    page.drawText(t, { x: tx, y, size: sz, font: f, color });
    if (!ctx.header || y < pg.view[3] - 30) marks.push({ n: pageIdx.get(pg.num), x: Math.round(tx * 10) / 10, y: Math.round(y * 10) / 10, w: Math.round(Math.max(w, slot || 0) * 10) / 10, h: Math.round(sz * 10) / 10, miss: /^\[(MISSING|MANUAL)/.test(t) });
    if (slot) page.drawLine({ start: { x, y: y - 1.6 }, end: { x: x + Math.max(slot, w), y: y - 1.6 }, thickness: 0.4, color: rgb(0.35, 0.35, 0.35) });
  };
  const wrapDraw = (pg, x, y, text, width, size = 7) => {
    const words = clean(text).split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (bold.widthOfTextAtSize(t, size) > width && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    lines.slice(0, 6).forEach((l, i) => draw(pg, x, y - i * (size + 1), l, { size }));
  };
  const mark = (pg, x, y, label, kind, width, white) => {
    const text = kind === 'manual' ? `[MANUAL: ${label}]` : `[MISSING: ${label}]`;
    if (white) pgOf.get(pg.num).drawRectangle({ x: white.x - 0.5, y: y - 3.2, width: white.w + 1, height: 13, color: rgb(1, 1, 1) });
    draw(pg, x, y, text, { color: kind === 'manual' ? BLUE : RED, size: 8, width, hl: kind !== 'manual' });
  };
  const note = (kind, label) => (kind === 'manual' ? manual : missing).push(label);

  // ---------- locating ----------
  const find = (label, win = Infinity) => {
    const full = findExact(label, win);
    if (full >= 0) return full;
    const n = norm(label);
    for (const len of [32, 20]) if (n.length > len + 4) { const r = findExact(label, win, n.slice(0, len)); if (r >= 0) return r; }
    if (cursor > 0 && n.length >= 8) { const keep = cursor; cursor = 0; const r = findExact(label, Infinity); cursor = keep; if (r >= 0) return r; }
    return -1;
  };
  const findExact = (label, win = Infinity, forced) => {
    const n = forced || norm(label); if (n.length < 3) return -1;
    // short labels (Date, Name...) must start the line, otherwise 'date' would match inside 'updated'
    const hay = (ln) => (n.length < 10 ? ln.norm.startsWith(n) : ln.norm.includes(n));
    for (let i = cursor; i < Math.min(flat.length, cursor + win); i++) if (hay(flat[i].line)) return i;
    for (let i = cursor; i < Math.min(flat.length - 1, cursor + win); i++) {
      if (flat[i].pg !== flat[i + 1].pg) continue;
      const j = flat[i].line.norm + flat[i + 1].line.norm; if (j.includes(n) && !flat[i].line.norm.includes(n)) return i;
    }
    return -1;
  };
  const BLANK_RE = /\[[^\]]{1,60}\]|<[^>]{1,60}>|Insert [^"”“\n]{3,40}|[._…]{3,}|\[[^\]\[]{1,60}\s*$|^[^\[\]]{1,40}\]/g;
  // x position of char index `idx` inside an item, measured with a serif font so label text vs dots is proportionate
  // Original font is unknown, so: dots/underscores get fixed widths, the other characters are measured with a
  // serif font and scaled so that the whole item matches its real printed width.
  const offsetsCache = new WeakMap();
  const offsetsOf = (it) => {
    if (offsetsCache.has(it)) return offsetsCache.get(it);
    const h = it.h || 10; const widths = []; let fixed = 0; let var_ = 0;
    for (const ch of it.str) {
      if (ch === '…') { widths.push([h * 0.8, true]); fixed += h * 0.8; }
      else if (ch === '.') { widths.push([h * 0.26, true]); fixed += h * 0.26; }
      else if (ch === '_') { widths.push([h * 0.4, true]); fixed += h * 0.4; }
      else { const w = times.widthOfTextAtSize(/[\x20-\x7E\xA0-\xFF]/.test(ch) ? ch : 'M', h); widths.push([w, false]); var_ += w; }
    }
    const k = var_ > 0 ? Math.max(0.6, Math.min(1.6, (it.w - fixed) / var_)) : 1;
    const scale = var_ > 0 ? 1 : it.w / (fixed || 1);
    const offs = [0]; let acc = 0;
    for (const [w, isFixed] of widths) { acc += isFixed ? w * scale : w * k; offs.push(acc); }
    offsetsCache.set(it, offs);
    return offs;
  };
  const xAt = (it, idx) => { const o = offsetsOf(it); return it.x + o[Math.min(idx, o.length - 1)]; };
  const spansInItem = (it, pg, onlyBlank) => {
    const out2 = []; BLANK_RE.lastIndex = 0; let m;
    while ((m = BLANK_RE.exec(it.str))) {
      if (onlyBlank && !/^[._…]/.test(m[0])) continue;
      const x = xAt(it, m.index); const x2 = xAt(it, m.index + m[0].length);
      out2.push({ pg, x, w: Math.max(4, x2 - x), y: it.y, text: m[0], open: /^\[[^\]]*$/.test(m[0]), close: /^[^\[\]]*\]$/.test(m[0]) && !/^\[/.test(m[0]) });
    }
    return out2;
  };
  // Same as spansInItem but over a whole line, so "[Name of the Bidder]" printed as separate word items is one span.
  const spansInLine = (line, pg, onlyBlank) => {
    let str = ''; const map = [];
    for (const it of line.items) { map.push({ it, start: str.length }); str += `${it.str} `; }
    const locate = (idx, isEnd) => {
      let k = 0;
      for (let n = 0; n < map.length; n++) if (map[n].start < idx || (!isEnd && map[n].start === idx)) k = n;
      const { it, start } = map[k]; return xAt(it, Math.min(it.str.length, Math.max(0, idx - start)));
    };
    const out2 = []; BLANK_RE.lastIndex = 0; let m;
    while ((m = BLANK_RE.exec(str))) {
      const text = m[0].trim();
      if (onlyBlank && !/^[._…]/.test(text)) continue;
      const x = locate(m.index, false); const x2 = locate(m.index + m[0].length, true);
      out2.push({ pg, x, w: Math.max(4, x2 - x), y: line.y, text, open: /^\[[^\]]*$/.test(text), close: /^[^\[\]]*\]$/.test(text) && !/^\[/.test(text) });
    }
    return out2;
  };
  const blanksAfter = (line, x0, pg) => spansInLine(line, pg, true).filter((s) => s.x >= x0 - 1);
  // x where answers are typed on this page: left-most blank / placeholder to the right of the labels
  const valueCol = (pg) => {
    const xs = pg.items.filter((i) => isBlank(i.str) && i.x > 150).map((i) => i.x);
    return xs.length ? Math.min(...xs) : null;
  };
  const labelEnd = (line, label) => {
    const n = norm(label); let acc = ''; let end = line.items[0]?.x ?? 0;
    for (const it of line.items) {
      const before = acc.length; acc += norm(it.str); end = it.x + it.w;
      if (acc.length >= n.length) {
        // end falls inside this item: count raw chars until enough alphanumerics were passed
        let need = n.length - before; let idx = 0;
        while (idx < it.str.length && need > 0) { if (/[a-z0-9]/i.test(it.str[idx])) need--; idx++; }
        end = xAt(it, idx); break;
      }
    }
    return end;
  };

  // Place a resolved value (or missing/manual marker) on a line at the best blank.
  const putValue = (hit, label, key, { manualNow, after } = {}) => {
    const { pg, line } = hit;
    const val = manualNow ? null : resolve(key);
    const x0 = after ?? 0;
    const allBl = blanksAfter(line, x0, pg);
    const bl = allBl[0];
    const col = valueCol(pg);
    const x = bl ? bl.x : Math.max(col && col > x0 ? col + 4 : 0, x0 + 6);
    const width = bl ? Math.max(bl.w, 60) : Math.max(40, pg.view[2] - x - 36);
    if (manualNow) { mark(pg, x, line.y, label.replace(/:$/, ''), 'manual', width); note('manual', label); return; }
    if (val) {
      allBl.slice(1).forEach((s) => draw(pg, s.x, line.y, '', { white: { x: s.x, w: s.w } }));
      const endX = allBl.length ? allBl[allBl.length - 1].x + allBl[allBl.length - 1].w : x + width;
      if (allBl.length) pgOf.get(pg.num).drawRectangle({ x: bl.x - 0.5, y: line.y - 2, width: endX - bl.x + 1, height: 13, color: rgb(1, 1, 1) });
      draw(pg, x, line.y, val, { width: Math.max(endX - x, 120) });
    }
    else { mark(pg, x, line.y, label.replace(/:$/, ''), 'missing', width); note('missing', key); }
  };

  // Tokens ({{k}}) in a text vs printed placeholders ([..], <..>, ....., ____) on the page lines.
  // Only look at the lines that belong to this paragraph (so we never steal the next paragraph's blanks).
  const spansOf = (hit, lastLines = 3, budget = Infinity) => {
    const spans = []; let used = 0; let wrapOpen = false;
    for (let k = 0; k < lastLines && flat[hit + k] && flat[hit + k].pg === flat[hit].pg && (k === 0 || used < budget || wrapOpen); k++) {
      used += flat[hit + k].line.norm.length;
      const ls = spansInLine(flat[hit + k].line, flat[hit].pg, false);
      wrapOpen = ls.length > 0 && ls[ls.length - 1].open;
      spans.push(...ls);
    }
    // a [placeholder] that wraps onto the next line: join the two halves into one slot
    const joined = [];
    for (let k = 0; k < spans.length; k++) {
      const sp = spans[k];
      if (sp.open) {
        const ci = spans.findIndex((q, n) => n > k && q.close);
        if (ci > k) { joined.push({ ...sp, extra: [spans[ci]] }); spans.splice(ci, 1); continue; }
      }
      if (sp.close) continue;
      joined.push(sp);
    }
    return joined;
  };
  const pad = (sp) => (/^insert/i.test(sp.text || '') ? { x: sp.x - 5, w: sp.w + 11 } : /^[\[<]/.test(sp.text || '') ? { x: sp.x - 2, w: sp.w + 4 } : { x: sp.x, w: sp.w });
  const tokensIn = (text) => [...String(text).matchAll(TOKEN)].map((m) => m[1]);
  const anchorText = (text) => String(text).split(TOKEN)[0].trim() || String(text).replace(TOKEN, ' ').trim();

  const withTokens = (text, hint) => {
    const keys = tokensIn(text);
    if (!keys.length) { const i = find(anchorText(text).slice(0, 60), 40); if (i >= 0) cursor = i + 1; return; }
    const anchor = (hint || anchorText(text)).replace(/\s+/g, ' ').slice(0, 45);
    let i = anchor.length >= 3 ? find(anchor, 60) : -1;
    if (i < 0) { const alt = String(text).replace(TOKEN, '\u0001').split('\u0001').sort((p, q) => q.length - p.length)[0]; i = alt.trim().length >= 3 ? find(alt.trim().slice(0, 45), 60) : -1; }
    // a token that is the whole text (e.g. "<Place>"): look for a bracketed/blank line mentioning the key
    if (i < 0 && keys.length === 1 && !String(text).replace(TOKEN, '').trim()) {
      const kn = norm(keys[0].replace(/_/g, ''));
      for (let k = cursor; k < flat.length; k++) {
        const t = flat[k].line.text.trim();
        if (/^[<\[(].{1,50}[>\])]$|^[._…]{3,}$/.test(t) && norm(t).includes(kn.slice(0, 5))) { i = k; break; }
      }
    }
    if (i < 0) { keys.forEach((k) => unplaced.push({ field: k, reason: 'text not found on page' })); return; }
    const fixedLen = norm(String(text).replace(TOKEN, '')).length;
    const spans = spansOf(i, 4, fixedLen + 6);
    keys.forEach((k, n) => {
      if (reference) return;
      let sp = spans[n];
      // one printed placeholder ("Insert RFE Title and RFE no") for several keys: show the values together there
      if (!sp && spans.length === 1 && /^insert/i.test(spans[0].text) && n > 0) return;
      if (!sp) {
        // no printed blank: use the column header positions (table row) or the space after the label
        const { pg, line } = flat[i];
        let hdr = null;
        for (let j = i - 1; j >= Math.max(0, i - 14) && flat[j].pg === pg && !hdr; j--) { if (flat[j].line.items.length >= keys.length + 1) hdr = flat[j].line; }
        const base = line.items[0];
        if (hdr && keys.length > 1) {
          const cols = hdr.items.slice(-keys.length);
          if (cols[n]) sp = { pg, x: cols[n].x, w: 80, y: line.y };
        } else if (hdr && keys.length === 1) {
          const last = hdr.items[hdr.items.length - 1]; sp = { pg, x: last.x, w: 80, y: line.y };
        } else if (keys.length === 1) {
          const end = line.items[line.items.length - 1]; sp = { pg, x: end.x + end.w + 6, w: 80, y: line.y };
        }
        if (!sp || (base && sp.x < base.x + 5)) { unplaced.push({ field: k, reason: 'no blank found' }); return; }
        sp.noWhite = true;
      }
      const manualNow = isManual(k);
      let val = manualNow ? null : resolve(k);
      if (val && /^insert/i.test(sp.text || '') && spans.length === 1 && n === 0 && keys.length > 1) val = keys.map((kk) => resolve(kk)).filter(Boolean).join(' and ');
      (sp.extra || []).forEach((e2) => draw(sp.pg, e2.x, e2.y, '', { white: { x: e2.x, w: e2.w } }));
      const slotted = !sp.noWhite && /^(\[|<|insert)/i.test(sp.text || '');
      if (val) draw(sp.pg, sp.x, sp.y, val, { width: Math.max(sp.w, 60), white: sp.noWhite ? undefined : pad(sp), slot: slotted ? Math.max(sp.w, 60) : undefined });
      else { mark(sp.pg, sp.x, sp.y, k, manualNow ? 'manual' : 'missing', Math.max(sp.w, 110), sp.noWhite ? undefined : { x: sp.x, w: sp.w }); note(manualNow ? 'manual' : 'missing', k); }
    });
    cursor = i + 1;
  };

  // ---------- walk blocks ----------
  for (let bi = 0; bi < a.blocks.length; bi++) {
    const b = a.blocks[bi];
    try {
      if (b.type === 'heading') { const i = find(b.text, 80); if (i >= 0) cursor = i + 1; continue; }
      if (b.type === 'paragraph') { withTokens(b.text); continue; }

      if (b.type === 'field') {
        const i = find(b.text.replace(/[:：]\s*$/, ''), 80);
        if (i < 0) { unplaced.push({ field: b.text, reason: 'label not found' }); continue; }
        if (reference) { cursor = i + 1; continue; }
        const hit = flat[i];
        putValue(hit, b.text, b.field_key, { manualNow: isManual(b.text) || isManual(b.field_key), after: labelEnd(hit.line, b.text.replace(/[:：]\s*$/, '')) });
        cursor = i + 1; continue;
      }

      if (b.type === 'choice') {
        const i = find(b.text, 80);
        if (i < 0) { unplaced.push({ field: b.text, reason: 'question not found' }); continue; }
        if (reference) { cursor = i + 1; continue; }
        const val = resolve(b.field_key);
        let ok = false; let last = i;
        const optHits = [];
        for (const opt of b.options || []) {
          const on = norm(opt);
          for (let j = i; j < Math.min(flat.length, i + 14); j++) {
            if (flat[j].pg !== flat[i].pg) break;
            const its = flat[j].line.items;
            for (let k = 0; k < its.length; k++) {
              if (!isBox(its[k].str)) continue;
              let acc = ''; for (let m = k + 1; m < its.length && !isBox(its[m].str); m++) acc += norm(its[m].str);
              if (acc && (acc === on || acc.startsWith(on) || on.startsWith(acc))) { optHits.push({ opt, box: its[k], pg: flat[j].pg, j }); j = 1e9; break; }
            }
          }
        }
        if (optHits.length) {
          ok = true;
          for (const h of optHits) {
            last = Math.max(last, h.j);
            if (val && ticked(h.opt, val)) draw(h.pg, h.box.x + 1.5, h.box.y + 0.5, 'X', { size: 9 });
          }
          if (!val) {
            const h = optHits[optHits.length - 1]; const ln = flat[h.j].line; const m = isManual(b.text);
            mark(h.pg, Math.min(h.pg.view[2] - 160, ln.items[ln.items.length - 1].x + ln.items[ln.items.length - 1].w + 8), ln.y, b.text.replace(/[:?]$/, ''), m ? 'manual' : 'missing', 150);
            note(m ? 'manual' : 'missing', m ? b.text : b.field_key);
          }
        } else {
          // no checkbox glyphs: "Yes/ No" style text on the question line
          let ln = flat[i]; let yn = null;
          for (let j = Math.max(0, i - 1); j < Math.min(flat.length, i + 6) && !yn; j++) {
            if (flat[j].pg !== flat[i].pg) continue;
            yn = flat[j].line.items.find((it) => /^yes\s*\/\s*no$/i.test(it.str.trim()));
            if (yn) ln = flat[j];
          }
          if (yn && val) { draw(ln.pg, yn.x, yn.y, val, { white: { x: yn.x, w: yn.w }, width: yn.w + 10 }); ok = true; }
          else if (yn) { mark(ln.pg, yn.x, yn.y, b.text.replace(/[:?]$/, ''), 'missing', 150); note('missing', b.field_key); ok = true; }
        }
        if (!ok) unplaced.push({ field: b.text, reason: 'options not found' });
        cursor = last + 1; continue;
      }

      if (b.type === 'table_row') {
        const cells = b.cells || [];
        if (b.repeat === 'project' && b.project_field && !(b.fy && b.metric)) {
          const lab = cells[cells.length - 1] || b.text;
          const i = find(lab, 60);
          if (i < 0) { unplaced.push({ field: lab, reason: 'row not found' }); continue; }
          const { pg, line } = flat[i];
          // header with Project 1..N: nearest earlier line on this page with >= 3 'Project' items
          let hdr = null;
          for (let j = i; j >= 0 && flat[j].pg === pg; j--) { const ps = flat[j].line.items.filter((it) => /^project$/i.test(it.str.trim())); if (ps.length >= 3) { hdr = ps; break; } }
          if (!hdr) { unplaced.push({ field: lab, reason: 'project columns not found' }); continue; }
          const set = ctx.projectSets?.[b.project_set || 'any'] || ctx.projectSets?.any || [];
          const pitch = hdr.length > 1 ? hdr[1].x - hdr[0].x : 46;
          hdr.forEach((h, n) => {
            const v = set[n]?.[b.project_field];
            if (v) wrapDraw(pg, h.x - 2, line.y, String(v), pitch - 4, 6.5);
          });
          cursor = i + 1; continue;
        }
        if (b.fy && b.metric) {
          const fyn = norm(String(b.fy).replace('-', ''));
          let i = -1;
          for (let j = cursor; j < flat.length; j++) { if (norm(flat[j].line.text).replace(/20(\d\d)(\d\d)/, '20$1$2').includes(fyn) && flat[j].line.items.some((it) => isBlank(it.str))) { i = j; break; } }
          if (i < 0) { if (process.env.DEBUG_OV) console.log('FY miss', fyn, 'cursor', cursor, flat[cursor]?.pg.num, flat[cursor]?.line.text); unplaced.push({ field: `${b.metric} ${b.fy}`, reason: 'row not found' }); continue; }
          const { pg, line } = flat[i];
          const v = ctx.catalog[`fin.${b.fy}.${b.metric}_lakhs`]?.value;
          const sign = ctx.catalog[`fin.${b.fy}.${b.metric}_sign`]?.value;
          const bl = line.items.find((it) => isBlank(it.str));
          if (!reference) {
            if (v) draw(pg, bl.x, bl.y, v, { white: { x: bl.x, w: bl.w }, width: bl.w + 6 });
            else { mark(pg, bl.x, bl.y, `${b.metric} ${b.fy}`, 'missing', 110); note('missing', `${b.metric}_${b.fy}`); }
            const boxes = line.items.filter((it) => isBox(it.str));
            const bx = sign === 'Positive' ? boxes[0] : sign === 'Negative' ? boxes[1] : null;
            if (bx) draw(pg, bx.x + 1.5, bx.y + 0.5, 'X', { size: 9 });
          }
          cursor = i + 1; continue;
        }
        if (a.kind === 'checklist') {
          const lab = cells[1] || cells[0];
          const i = find(lab.slice(0, 50), 80);
          if (i < 0) { continue; }
          const { pg, line } = flat[i];
          let hdr = null;
          for (let j = i; j >= 0 && flat[j].pg === pg; j--) { const f = flat[j].line.items.find((it) => /^(submitted|compliance|yes\s*\/?\s*no)/i.test(it.str)); if (f) { hdr = { sub: f, page: flat[j].line.items.find((it) => /^page/i.test(it.str)) }; break; } }
          const txt = cells.join(' ');
          const refNo = txt.match(/annexure[-\s]*(\d+[a-z]?)/i)?.[1]?.toUpperCase();
          let submitted;
          if (refNo) submitted = ctx.annexureNos?.has(refNo) ? 'Yes' : 'No';
          else { const words = bare(txt).split(' ').filter((w) => w.length > 4); submitted = (ctx.docs || []).some((d) => words.some((w) => bare(`${d.doc_category} ${d.doc_name}`).includes(w))) ? 'Yes' : ''; }
          if (hdr && submitted && !reference) draw(pg, hdr.sub.x, line.y, submitted, { size: 8 });
          cursor = i + 1; continue;
        }
        // ordinary table row: tokens in cells, or plain row
        const joined = cells.join(' ');
        if (TOKEN.test(joined)) { TOKEN.lastIndex = 0; withTokens(joined, cells.filter((c) => !TOKEN.test(c) && !(TOKEN.lastIndex = 0)).sort((p, q) => q.length - p.length)[0]); } else { TOKEN.lastIndex = 0; const lab = cells.slice().sort((p, q) => q.length - p.length)[0] || ''; const i = find(lab.slice(0, 45), 40); if (i >= 0) cursor = i + 1; }
        TOKEN.lastIndex = 0;
      }
    } catch (e) {
      unplaced.push({ field: b.text || b.field_key || b.type, reason: `error: ${e.message}` });
    }
  }

  // Safety net: the AI sometimes drops simple blanks (e.g. "Date:", "Place:"). Any such line left untouched
  // gets a [MANUAL] marker so it is never silently skipped.
  if (!reference && a.kind !== 'financial_quote') {
    for (const pg of pages) {
      for (const line of pg.lines) {
        const t = norm(line.text);
        if ((t === 'date' || t === 'place' || t === 'dated') && !touched.has(`${pg.num}:${Math.round(line.y / 3)}`)) {
          const end = line.items[line.items.length - 1];
          mark(pg, end.x + end.w + 6, line.y, line.text.replace(/[:\s]+$/, ''), 'manual', 120);
          note('manual', line.text.replace(/[:\s]+$/, ''));
        }
      }
    }
  }

  if (ctx.header) {
    const first = pages[0];
    if (first && !reference) draw(first, 36, first.view[3] - 22, ctx.header, { size: 7, f: font, color: rgb(0.4, 0.4, 0.4) });
  }
  const buffer = Buffer.from(await out.save());
  return { buffer, missing: [...new Set(missing)], manual: [...new Set(manual)], unplaced, marks };
}
