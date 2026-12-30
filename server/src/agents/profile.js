// Rule-based document profile: finds the parts of an upload that are NOT the binding tender text
// (pre-bid Q&A replies, corrigendum cover notes, table of contents) so extractors are not confused by them.

export function classifyPage(text) {
  const t = String(text || '');
  const head = t.slice(0, 600);
  if ((t.match(/(\.{5,}|…{3,})\s*\d+\s*$/gm) || []).length >= 6) return 'toc'; // dot leader + page number
  if (/summary of queries/i.test(t) && /response/i.test(t)) return 'prebid_qa';
  if (/^\s*annexure[-\s]*a\b/i.test(head) && /supersede|revised|corrigendum|pre[-\s]?bid/i.test(head)) return 'prebid_qa';
  if (/corrigendum/i.test(head) && /supersede|amend|revis/i.test(t)) return 'corrigendum';
  return 'body';
}

// pages: [{file,page,text}]. Returns { sections:[{kind,file,from,to}], dropped:[page keys], note }.
export function profileDocument(pages) {
  const kinds = pages.map((p) => ({ ...p, kind: classifyPage(p.text) }));
  const body = kinds.filter((p) => p.kind === 'body').length;
  const sections = [];
  for (const p of kinds) {
    const s = sections[sections.length - 1];
    if (s && s.kind === p.kind && s.file === p.file && p.page - s.to <= 2) s.to = p.page;
    else sections.push({ kind: p.kind, file: p.file, from: p.page, to: p.page });
  }
  // Only drop pages when a substantial binding body remains (a corrigendum on its own must still be read).
  const dropKinds = body >= 15 ? new Set(['prebid_qa', 'toc']) : new Set();
  const keep = kinds.filter((p) => !dropKinds.has(p.kind));
  const dropped = kinds.filter((p) => dropKinds.has(p.kind)).map((p) => ({ file: p.file, page: p.page, kind: p.kind }));
  const hasCorr = sections.some((s) => s.kind === 'corrigendum');
  const note = hasCorr
    ? 'Note: this upload contains a corrigendum / revised RFE. If a corrigendum page conflicts with the main tender text, the revised (latest) text governs.'
    : '';
  return { sections, dropped, keep: keep.map(({ kind, ...p }) => p), note };
}
