import { structured } from '../../services/llm.js';
import { getPrompt } from '../../services/agents.js';
import { briefSchema } from '../schemas.js';
import { report } from '../../services/progress.js';

const clean = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o || {})) {
    if (k === 'deliverables') { const d = (v || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 6); if (d.length) out[k] = d; }
    else if (k === 'pages') { if (v && Object.keys(v).length) out[k] = v; }
    else if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return Object.keys(out).length ? out : null;
};

// One small call on the first part of the tender (scope + headline dates / EMD). It runs next to the eligibility
// extractor and must never block it, so any failure just means "no summary".
export async function briefNode(state) {
  try {
    const SYSTEM = await getPrompt('summary');
    let text = '';
    for (const p of state.parsedPages) {
      const t = `\n[${p.file} p.${p.page}]\n${p.text || ''}`;
      if (text.length + t.length > 30000) break;
      text += t;
    }
    await report(state.runId, 'summary', { message: 'Writing the tender summary', current: 0, total: 1 });
    const out = await structured(briefSchema, 'brief', SYSTEM, `Summarise this tender for a bid manager.\n\n<tender_text>${text}</tender_text>`, 3, { runId: state.runId, node: 'summary' });
    await report(state.runId, 'summary', { message: 'Summary ready', current: 1, total: 1 });
    return { summary: clean(out.summary) };
  } catch (e) {
    await report(state.runId, 'summary', { message: 'Summary skipped: ' + String(e.message || e).slice(0, 80) });
    return { summary: null };
  }
}
