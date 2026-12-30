import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

// Reads text geometry of a PDF so values can be written onto the original pages.
// Coordinates are PDF user space (origin bottom-left), same as pdf-lib.
export async function loadLayout(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n);
    const tc = await pg.getTextContent();
    const items = tc.items
      .filter((i) => i.str && i.str.trim())
      .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10 }));
    pages.push({ num: n, view: pg.view, items, lines: groupLines(items) });
  }
  return pages;
}

// Items that share a baseline (±2.5pt) form a line, ordered left to right.
export function groupLines(items) {
  const lines = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const ln = lines.find((l) => Math.abs(l.y - it.y) <= 2.5);
    if (ln) ln.items.push(it); else lines.push({ y: it.y, items: [it] });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.text = l.items.map((i) => i.str).join(' ');
    l.norm = norm(l.text);
  }
  return lines.sort((a, b) => b.y - a.y);
}

export const norm = (s) => String(s || '')
  .replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-')
  .toLowerCase().replace(/[^a-z0-9]+/g, '');

export const isBlank = (s) => /^[\s._…\-–]{3,}$/.test(s) && /[._…]{3,}/.test(s);
export const isBox = (s) => /^[☐□❑]$/.test(s.trim());

// Every blank run (dots / underscores) on a line: {x, w, y}
export function blanksOf(line) {
  return line.items.filter((i) => isBlank(i.str)).map((i) => ({ x: i.x, w: i.w, y: i.y }));
}

// Find the line (on given pages) whose text best matches the label.
export function findLine(pages, label, { from = 0, minLen = 3 } = {}) {
  const n = norm(label);
  if (n.length < minLen) return null;
  for (const pg of pages) {
    for (let i = 0; i < pg.lines.length; i++) {
      const l = pg.lines[i];
      if (l.norm.startsWith(n) || l.norm.includes(n)) return { page: pg, line: l, index: i };
    }
  }
  // label may wrap over 2 lines
  for (const pg of pages) {
    for (let i = 0; i < pg.lines.length - 1; i++) {
      const j = pg.lines[i].norm + pg.lines[i + 1].norm;
      if (j.includes(n) && !pg.lines[i].norm.includes(n.slice(n.length >> 1))) return { page: pg, line: pg.lines[i], index: i };
    }
  }
  return null;
}

// "A NNEXURE 17: U NDERTAKING" (small-caps PDFs) -> "ANNEXURE 17: UNDERTAKING"
export const fixSmallCaps = (t) => String(t || '').replace(/\b([A-Z]) (?=[A-Z]{2,})/g, '$1');

// Tenders call their fill-in parts different things; all are treated as bidder-fillable forms.
export const FORM_WORDS = 'annexure|appendix|form|format|proforma|schedule|attachment|exhibit|enclosure';

// Does this line look like the printed heading of form `no`? (not a TOC row, not a sentence/table cell)
export function isAnnexureHeading(text, no) {
  const n = String(no).trim().replace(/[^a-z0-9]/gi, '');
  if (!n) return false;
  let t = fixSmallCaps(text).replace(/\s+/g, ' ').replace(/^page \d+ of \d+\s*/i, '').trim();
  if (/\.{4,}|…{2,}/.test(t)) return false; // table of contents row with dot leaders
  const m = t.match(new RegExp(`^(?:${FORM_WORDS})[\\s\\-–—:.]*${n}(?![0-9])\\s*([\\s\\S]*)$`, 'i'));
  if (!m) return false;
  const rest = m[1].replace(/^[\s:\-–—.]+/, '');
  return rest === '' || /^[A-Z(<"“]/.test(rest); // "Annexure-2 per profile?" (lowercase continuation) is body text
}

// Locate the annexure page ranges by their printed headings.
// `override` (optional) = Map(no -> {start,end}) from the Document Profiler; it wins over detection.
export function annexureRanges(pages, annexures, override) {
  const starts = [];
  for (const a of annexures) {
    const no = String(a.annexure_no).trim();
    const ov = override?.get(no);
    let found = ov?.start ?? null;
    if (!found) {
      for (const pg of pages) {
        const first = pg.lines.filter((l) => l.y > pg.view[3] * 0.6).slice(0, 3).map((l) => l.text);
        if (first.some((t) => isAnnexureHeading(t, no))) { found = pg.num; break; }
      }
    }
    starts.push({ a, start: found ?? (a.source_page || null) });
  }
  const sorted = starts.filter((s) => s.start).sort((x, y) => x.start - y.start);
  const out = new Map();
  for (let i = 0; i < sorted.length; i++) {
    const end = i + 1 < sorted.length ? Math.max(sorted[i].start, sorted[i + 1].start - (sorted[i + 1].start === sorted[i].start ? 0 : 1)) : pages.length;
    out.set(String(sorted[i].a.annexure_no), { start: sorted[i].start, end });
  }
  return out;
}
