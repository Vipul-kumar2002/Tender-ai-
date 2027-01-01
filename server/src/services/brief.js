import { query } from '../db/pool.js';
import { parserNode } from '../agents/parser.js';
import { makeBrief } from '../agents/extractors/brief.js';

const running = new Set();

// Reads the uploaded PDFs and stores the details sheet on the tender (one small Gemini call). Never throws.
export async function generateBrief(tenderId) {
  if (running.has(tenderId)) return;
  running.add(tenderId);
  try {
    const t = (await query('SELECT * FROM tenders WHERE id=$1', [tenderId])).rows[0];
    if (!t?.uploaded_files?.length) return;
    await query(`UPDATE tenders SET brief_status='pending', brief_error=NULL WHERE id=$1`, [tenderId]);
    const { parsedPages } = await parserNode({ runId: null, tender: t, files: t.uploaded_files });
    const brief = await makeBrief(parsedPages, null);
    if (!brief) throw new Error('Nothing could be read from the tender text');
    await query(`UPDATE tenders SET brief=$2::jsonb, brief_status='done', brief_error=NULL WHERE id=$1`, [tenderId, JSON.stringify(brief)]);
  } catch (e) {
    console.error('brief failed', e.message);
    await query(`UPDATE tenders SET brief_status='failed', brief_error=$2 WHERE id=$1`, [tenderId, String(e.message || e).slice(0, 300)]).catch(() => {});
  } finally {
    running.delete(tenderId);
  }
}
