import { structured } from '../../services/llm.js';
import { getPrompt } from '../../services/agents.js';
import { annexuresSchema } from '../schemas.js';
import { toChunks } from '../parser.js';
import { report } from '../../services/progress.js';

export async function annexuresNode(state) {
  const SYSTEM = await getPrompt('annexures');
  const raw = [];
  let lastNo = null;
  const chunks = toChunks(state.parsedPages, 26000);
  for (const [ci, chunk] of chunks.entries()) {
    await report(state.runId, 'annexures', { message: `Reading part ${ci + 1} of ${chunks.length} (${raw.length} annexure pieces so far)`, current: ci, total: chunks.length });
    const hint = lastNo ? `\nThe previous chunk ended inside Annexure ${lastNo}; if this chunk begins without a heading it continues Annexure ${lastNo} (use that annexure_no).` : '';
    const out = await structured(annexuresSchema, 'annexures', SYSTEM, `Extract the annexures in this text. If a page has no annexure content, return nothing for it.${hint}\n\n<tender_text>${chunk}</tender_text>`, 5, { runId: state.runId, node: 'annexures', toolCtx: { pages: state.parsedPages } });
    raw.push(...out.annexures);
    if (out.annexures.length) lastNo = out.annexures[out.annexures.length - 1].annexure_no;
  }
  // Merge duplicates (same annexure split across chunks).
  const map = new Map();
  for (const a of raw) {
    const k = String(a.annexure_no).trim().toLowerCase().replace(/^annexure[-\s]*/, '');
    if (!map.has(k)) map.set(k, { ...a, annexure_no: k.toUpperCase(), blocks: [...a.blocks] });
    else map.get(k).blocks.push(...a.blocks);
  }
  const annexures = [...map.values()].map((a) => {
    const used = new Map();
    let auto = 0;
    a.blocks = a.blocks.map((b) => {
      if (!['field', 'choice'].includes(b.type)) return { ...b, field_key: undefined };
      let key = String(b.field_key || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      if (!key || key === 'null') key = `field_${++auto}`;
      const n = (used.get(key) || 0) + 1;
      used.set(key, n);
      return { ...b, field_key: n > 1 ? `${key}_${n}` : key };
    });
    if (a.kind === 'financial_quote') a.packet = 'financial';
    return a;
  });
  await report(state.runId, 'annexures', { message: `Found ${annexures.length} annexures`, current: chunks.length, total: chunks.length });
  return { annexures };
}
