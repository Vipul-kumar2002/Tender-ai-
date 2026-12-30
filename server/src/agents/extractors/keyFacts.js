import { structured } from '../../services/llm.js';
import { getPrompt } from '../../services/agents.js';
import { keyFactsSchema } from '../schemas.js';
import { toChunks } from '../parser.js';
import { report } from '../../services/progress.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Same fact found in two chunks: keep the first, but prefer the one with a note / on an earlier page.
export function dedupeFacts(facts) {
  const map = new Map();
  for (const f of facts) {
    const k = `${f.group}|${norm(f.label)}|${norm(f.value)}`;
    const old = map.get(k);
    if (!old) map.set(k, f);
    else if (!old.note && f.note) map.set(k, { ...old, note: f.note });
  }
  return [...map.values()];
}

export async function keyFactsNode(state) {
  const SYSTEM = await getPrompt('keyFacts');
  const facts = [];
  const chunks = toChunks(state.parsedPages, 60000);
  for (const [i, chunk] of chunks.entries()) {
    await report(state.runId, 'keyFacts', { message: `Reading part ${i + 1} of ${chunks.length}`, current: i, total: chunks.length });
    const out = await structured(keyFactsSchema, 'keyfacts', SYSTEM, `List the key facts a bid manager must know.\n\n<tender_text>${chunk}</tender_text>`, 5, { runId: state.runId, node: 'keyFacts', toolCtx: { pages: state.parsedPages } });
    facts.push(...out.facts);
  }
  const keyFacts = dedupeFacts(facts).filter((f) => f.label && f.value);
  await report(state.runId, 'keyFacts', { message: `Found ${keyFacts.length} key facts`, current: chunks.length, total: chunks.length });
  return { keyFacts };
}
