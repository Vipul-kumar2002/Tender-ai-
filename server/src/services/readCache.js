import { createHash } from 'node:crypto';
import { query } from '../db/pool.js';

// Hash of the PDFs' content (file names and order do not matter).
export const hashFiles = (buffers) => {
  const parts = buffers.map((b) => createHash('sha256').update(b).digest('hex')).sort();
  return createHash('sha256').update(parts.join('|')).digest('hex');
};

// The cache is an optimisation only: any DB problem just means "not cached".
export async function getCache(hash) {
  try { return (await query('SELECT meta, brief FROM tender_read_cache WHERE files_hash=$1', [hash])).rows[0] || null; } catch { return null; }
}

export async function saveCache(hash, { meta, brief }) {
  try {
    await query(
      `INSERT INTO tender_read_cache(files_hash, meta, brief) VALUES ($1, $2::jsonb, $3::jsonb)
       ON CONFLICT (files_hash) DO UPDATE SET meta = COALESCE(EXCLUDED.meta, tender_read_cache.meta),
         brief = COALESCE(EXCLUDED.brief, tender_read_cache.brief), updated_at = now()`,
      [hash, meta ? JSON.stringify(meta) : null, brief ? JSON.stringify(brief) : null],
    );
  } catch { /* ignore */ }
}
