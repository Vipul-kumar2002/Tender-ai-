const words = (s) => new Set(String(s || '').toLowerCase().match(/[a-z]{4,}/g) || []);

// Fraction of the source pages' words that survive in the reconstructed annexure (detects truncated legal text).
export function coverage(annexure, nextStartPage, pages) {
  const start = annexure.source_page;
  if (!start) return null;
  const src = words(pages.filter((p) => p.page >= start && (nextStartPage ? p.page < nextStartPage : true)).map((p) => p.text).join(' '));
  if (src.size < 30) return null;
  const got = words(annexure.blocks.flatMap((b) => [b.text, ...(b.cells || []), ...(b.options || [])]).join(' '));
  let hit = 0;
  for (const w of src) if (got.has(w)) hit++;
  return hit / src.size;
}

export async function qaNode(state) {
  const issues = [];
  const t = state.tender || {};
  if (!t.rfe_number) issues.push({ severity: 'high', message: 'RFE / tender number not set on the tender record; it appears as [MISSING] in every annexure.' });
  if (!t.selected_category?.classification) issues.push({ severity: 'medium', message: 'No bidder classification (General / MSE / Startup) selected; classification ticks will show [MISSING].' });
  if (!state.annexures.length) issues.push({ severity: 'high', message: 'No annexures were detected in the uploaded PDFs. Upload the annexures PDF.' });
  if (!state.criteria.length) issues.push({ severity: 'medium', message: 'No eligibility criteria were detected. Upload the eligibility PDF if you want the compliance matrix.' });

  const sorted = [...state.annexures].filter((a) => a.source_page).sort((a, b) => a.source_page - b.source_page);
  sorted.forEach((a, i) => {
    if (a.kind === 'checklist') return;
    const next = sorted.slice(i + 1).find((x) => x.source_page > a.source_page)?.source_page;
    const cov = coverage(a, next, state.parsedPages);
    if (cov != null && cov < 0.8) issues.push({ severity: 'high', annexure: a.annexure_no, message: `Annexure ${a.annexure_no}: only ${Math.round(cov * 100)}% of the original text was captured — compare with the source PDF before use (text may be truncated).` });
  });
  for (const o of state.outputs) {
    if (o.missing.length) issues.push({ severity: 'medium', annexure: o.doc_id, message: `Annexure ${o.doc_id}: ${o.missing.length} field(s) need data: ${o.missing.join(', ')}` });
  }
  for (const o of state.outputs) {
    if (o.unplaced?.some((u) => u.field === '(whole form)')) issues.push({ severity: 'high', annexure: o.doc_id, message: `Annexure ${o.doc_id}: could not be placed on the original PDF (${o.unplaced.find((u) => u.field === '(whole form)').reason}). Needs review — use the Word copy or fix the page range.` });
  }
  const names = new Set(state.outputs.map((o) => o.file));
  if (names.size !== state.outputs.length) issues.push({ severity: 'high', message: 'Duplicate annexure numbers detected; some files may overwrite each other.' });
  return { qaIssues: issues };
}
