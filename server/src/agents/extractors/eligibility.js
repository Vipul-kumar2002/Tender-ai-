import { structured } from '../../services/llm.js';
import { getPrompt } from '../../services/agents.js';
import { eligibilitySchema } from '../schemas.js';
import { toChunks } from '../parser.js';
import { report } from '../../services/progress.js';

export async function eligibilityNode(state) {
  const SYSTEM = await getPrompt('eligibility');
  const criteria = [];
  const chunks = toChunks(state.parsedPages);
  for (const [i, chunk] of chunks.entries()) {
    await report(state.runId, 'eligibility', { message: `Reading part ${i + 1} of ${chunks.length}`, current: i, total: chunks.length });
    const out = await structured(eligibilitySchema, 'eligibility', SYSTEM, `Extract all PQ/TQ criteria from this text. If there are none, return an empty list.\n\n<tender_text>${chunk}</tender_text>`, 5, { runId: state.runId, node: 'eligibility', toolCtx: { pages: state.parsedPages } });
    criteria.push(...out.criteria);
  }
  await report(state.runId, 'eligibility', { message: `Found ${criteria.length} criteria`, current: chunks.length, total: chunks.length });
  const seen = new Set();
  return { criteria: criteria.filter((c) => { const k = `${c.kind}|${c.text.slice(0, 80)}`; if (seen.has(k)) return false; seen.add(k); return true; }) };
}
