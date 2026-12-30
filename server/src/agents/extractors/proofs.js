import { structured } from '../../services/llm.js';
import { getPrompt } from '../../services/agents.js';
import { proofsSchema } from '../schemas.js';
import { toChunks } from '../parser.js';
import { report } from '../../services/progress.js';

export async function proofsNode(state) {
  const SYSTEM = await getPrompt('proofs');
  const rules = [];
  const chunks = toChunks(state.parsedPages);
  for (const [i, chunk] of chunks.entries()) {
    await report(state.runId, 'proofs', { message: `Reading part ${i + 1} of ${chunks.length}`, current: i, total: chunks.length });
    const out = await structured(proofsSchema, 'proofs', SYSTEM, `Extract all proof / document rules.\n\n<tender_text>${chunk}</tender_text>`, 5, { runId: state.runId, node: 'proofs', toolCtx: { pages: state.parsedPages } });
    rules.push(...out.rules);
  }
  await report(state.runId, 'proofs', { message: `Found ${rules.length} proof rules`, current: chunks.length, total: chunks.length });
  return { proofRules: rules };
}
