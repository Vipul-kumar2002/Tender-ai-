import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, HeadingLevel, WidthType, AlignmentType } from 'docx';

const TOKEN = /\{\{([A-Za-z0-9_.:-]+)\}\}/g;

export const bare = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Things a human must do/decide: signatures, seals, stamp paper, CA/CTO sign-off, signing date/place, price quotes.
const MANUAL_RE = /(signature|seal|stamp|membership|firm registration|\bfrn\b|\budin\b|chartered accountant|name of ca\b|name of cto|name of the cto|witness|om percentage|percentage quoted|\bquoted\b|bank guarantee|\bbg\b number)/;
export function isManual(labelOrKey) {
  const b = bare(labelOrKey);
  return /^(date|place|dated|dated on|signed)$/.test(b) || MANUAL_RE.test(b);
}

export const ticked = (opt, value) => {
  if (!value) return false;
  const o = bare(opt);
  if (/\bboth\b/i.test(String(value)) && /service line [12]\b/.test(o)) return true;
  return String(value).split(/[,;]| and /i).map(bare).filter(Boolean).some((t) => o === t || o.includes(t) || (t.includes(o) && o.length > 3));
};

const missingRun = (label) => new TextRun({ text: `[MISSING: ${label}]`, bold: true, color: 'C00000', highlight: 'yellow' });
const manualRun = (label) => new TextRun({ text: `[MANUAL: ${label}]`, bold: true, color: '1F4E9E', highlight: 'cyan' });
const valueRun = (v) => new TextRun({ text: v, bold: true });

export function resolveValue(key, plan, catalog, overrides, projectIndex) {
  if (overrides?.[key]) return overrides[key];
  let vk = plan?.[key];
  if (vk && projectIndex) vk = vk.replace(/^project\.N\./, `project.${projectIndex}.`);
  return vk && catalog[vk] ? catalog[vk].value : null;
}

export async function renderAnnexure(a, ctx) {
  const { plan, catalog, overrides, tender } = ctx;
  const missing = [];
  const manual = [];
  const reference = a.kind === 'reference';
  const resolve = (k) => resolveValue(k, plan, catalog, overrides, ctx.projectIndex);

  // text containing {{key}} tokens -> runs
  const runsFor = (text, rowCtx) => {
    const runs = []; let i = 0; let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
      if (m.index > i) runs.push(new TextRun(text.slice(i, m.index)));
      const key = m[1];
      if (rowCtx && key in rowCtx) { runs.push(rowCtx[key] ? valueRun(rowCtx[key]) : new TextRun('')); }
      else if (reference) runs.push(new TextRun('____________'));
      else if (isManual(key)) { runs.push(manualRun(key)); manual.push(key); }
      else {
        const val = resolve(key);
        if (val) runs.push(valueRun(val)); else { runs.push(missingRun(key)); missing.push(key); }
      }
      i = m.index + m[0].length;
    }
    if (i < text.length) runs.push(new TextRun(text.slice(i)));
    return runs;
  };

  const children = [];
  const suffix = ctx.projectIndex ? ` (Project ${ctx.projectIndex})` : '';
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Annexure ${a.annexure_no}: ${a.title}${suffix}`, bold: true })] }));
  if (!reference) {
    const hdr = [tender?.rfe_number && `RFE No: ${tender.rfe_number}`, catalog['company.legal_name']?.value && `Bidder: ${catalog['company.legal_name'].value}`].filter(Boolean).join('   |   ');
    if (hdr) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: hdr, italics: true, size: 18 })] }));
    if (!tender?.rfe_number) { children.push(new Paragraph({ children: [missingRun('RFE number')] })); missing.push('rfe_number'); }
  }

  let rows = [];
  const flush = () => {
    if (!rows.length) return;
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
    children.push(new Paragraph(''));
    rows = [];
  };
  const cell = (runs) => new TableCell({ children: [new Paragraph({ children: runs })] });
  const plain = (t) => [new TextRun(t)];

  for (const b of a.blocks) {
    if (b.type === 'table_row') {
      const cells = b.cells || [b.text];
      if (b.repeat === 'project' && b.project_field) {
        const set = (ctx.projectSets?.[b.project_set || 'any'] || ctx.projectSets?.any || []);
        const vals = Array.from({ length: ctx.projectColumns || 5 }, (_, i) => set[i]?.[b.project_field] || '');
        rows.push(new TableRow({ children: [...cells.map((c) => cell(runsFor(c))), ...vals.map((v) => cell(v ? [valueRun(v)] : plain('')))] }));
      } else if (b.fy && b.metric) {
        const fy = String(b.fy).replace(/[–—]/g, '-');
        const v = catalog[`fin.${fy}.${b.metric}_lakhs`]?.value;
        const sign = catalog[`fin.${fy}.${b.metric}_sign`]?.value;
        let rc;
        if (reference) rc = { value: '', sign: '☐ Positive ☐ Negative' };
        else {
          if (!v) { missing.push(`${b.metric}_${fy}`); }
          rc = { value: v || '', sign: v ? `${sign === 'Positive' ? '☒' : '☐'} Positive ${sign === 'Negative' ? '☒' : '☐'} Negative` : '☐ Positive ☐ Negative' };
        }
        rows.push(new TableRow({ children: cells.map((c) => {
          if (/\{\{value\}\}/.test(c) && !rc.value && !reference) return cell([missingRun(`${b.metric}_${fy}`)]);
          return cell(runsFor(c, rc));
        }) }));
      } else if (a.kind === 'checklist') {
        const txt = cells.join(' ');
        const refNo = txt.match(/annexure[-\s]*(\d+[a-z]?)/i)?.[1]?.toUpperCase();
        let submitted;
        if (refNo) submitted = ctx.annexureNos?.has(refNo) ? 'Yes' : 'No';
        else {
          const words = bare(txt).split(' ').filter((w) => w.length > 4);
          submitted = (ctx.docs || []).some((d) => words.some((w) => bare(`${d.doc_category} ${d.doc_name}`).includes(w))) ? 'Yes (Vault document)' : 'Verify';
        }
        // Gemini sometimes numbers the blanks per row ({{compliance_3}}, {{page_3}}): answer every token of the row
        const rowVals = { submitted, page: '' };
        for (const m of txt.matchAll(/\{\{([a-z0-9_]+)\}\}/gi)) if (!(m[1] in rowVals)) rowVals[m[1]] = /page|pg/i.test(m[1]) ? '' : submitted;
        rows.push(new TableRow({ children: cells.map((c) => cell(runsFor(c, rowVals))) }));
      } else {
        rows.push(new TableRow({ children: cells.map((c) => cell(runsFor(c))) }));
      }
      continue;
    }
    flush();
    if (b.type === 'heading') children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: b.text, bold: true })] }));
    else if (b.type === 'field') {
      if (reference) children.push(new Paragraph({ children: [new TextRun(`${b.text}: ____________`)] }));
      else if (isManual(b.text) || isManual(b.field_key)) { children.push(new Paragraph({ children: [new TextRun({ text: `${b.text}: ` }), manualRun(b.text.replace(/:$/, ''))] })); manual.push(b.text); }
      else {
        const val = resolve(b.field_key);
        children.push(new Paragraph({ children: [new TextRun({ text: `${b.text}: ` }), val ? valueRun(val) : missingRun(b.text.replace(/:$/, ''))] }));
        if (!val) missing.push(b.field_key);
      }
    } else if (b.type === 'choice') {
      const val = reference ? null : resolve(b.field_key);
      const opts = (b.options || []).map((o) => `${ticked(o, val) ? '☒' : '☐'} ${o}`).join('    ');
      const tail = !reference && !val ? [new TextRun('  '), isManual(b.text) ? manualRun(b.text) : missingRun(b.text)] : [];
      if (!reference && !val) (isManual(b.text) ? manual : missing).push(isManual(b.text) ? b.text : b.field_key);
      children.push(new Paragraph({ children: [new TextRun({ text: `${b.text} `, bold: true }), new TextRun(opts), ...tail] }));
    } else children.push(new Paragraph({ children: runsFor(b.text) }));
  }
  flush();
  if (a.requires_manual_signature) children.push(new Paragraph({ children: [new TextRun({ text: 'Signature / seal / stamp paper: to be executed manually by the authorised signatory.', italics: true })] }));
  const buffer = await Packer.toBuffer(new Document({ sections: [{ children }] }));
  if (a.kind === 'checklist' && !reference) manual.push('page numbers: write them after you assemble the final bid');
  return { buffer, missing: [...new Set(missing)], manual: [...new Set(manual)] };
}
