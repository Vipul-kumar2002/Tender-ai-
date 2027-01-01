import { structured } from '../../services/llm.js';
import { getPrompt } from '../../services/agents.js';
import { briefSchema } from '../schemas.js';
import { searchPages } from '../../services/tools.js';

export const clean = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o || {})) {
    if (k === 'deliverables') { const d = (v || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 6); if (d.length) out[k] = d; }
    else if (k === 'msme_benefits') {
      const b = (Array.isArray(v) ? v : []).map((x) => ({ benefit: String(x?.benefit || '').trim(), how: String(x?.how || '').trim() })).filter((x) => x.benefit && !/^(not stated|none|n\/a)\.?$/i.test(x.benefit)).slice(0, 6).map((x) => (x.how ? x : { benefit: x.benefit }));
      if (b.length) out[k] = b;
    }
    else if (k === 'pages') {
      const m = Array.isArray(v) ? Object.fromEntries(v.filter((x) => x?.field && Number.isFinite(x.page)).map((x) => [x.field, x.page])) : (v && typeof v === 'object' ? v : {});
      if (Object.keys(m).length) out[k] = m;
    }
    else if (typeof v === 'string' && v.trim() && !/^(not stated|n\/a|none|-)\.?$/i.test(v.trim())) out[k] = v.trim();
  }
  return Object.keys(out).length ? out : null;
};

// One small call on the first part of the tender (scope + details sheet). Throws on failure.
export async function makeBrief(parsedPages, runId = null) {
  const SYSTEM = await getPrompt('summary');
  let text = '';
  for (const p of parsedPages) {
    const t = `\n[${p.file} p.${p.page}]\n${p.text || ''}`;
    if (text.length + t.length > 11000) break;
    text += t;
  }
  // Long tenders keep dates / fee / EMD deep inside: add up to 3 more pages that talk about them.
  const seen = new Set();
  for (const p of parsedPages) { if (text.includes(`[${p.file} p.${p.page}]`)) seen.add(`${p.file}|${p.page}`); }
  const rest = parsedPages.filter((p) => !seen.has(`${p.file}|${p.page}`));
  for (const h of searchPages(rest, 'pre-bid emd earnest tender fee opening submission validity', 2).concat(searchPages(rest, 'MSE/Startup category relaxation eligibility', 1))) {
    const p = rest.find((x) => x.file === h.file && x.page === h.page);
    text += `\n[${p.file} p.${p.page}]\n${(p.text || '').slice(0, 3000)}`;
  }
  const out = await structured(briefSchema, 'brief', SYSTEM, `Summarise this tender for a bid manager.\n\n<tender_text>${text}</tender_text>`, 2, { runId, node: 'summary', timeoutS: 60 });
  return clean(out.summary);
}
