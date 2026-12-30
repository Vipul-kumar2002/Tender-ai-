import { app } from './app.js';
import { env } from './config/env.js';
import { query } from './db/pool.js';

// Runs that were in flight when the server stopped can never finish.
try {
  await query(`UPDATE tender_runs SET status='failed', error='Server restarted during analysis', updated_at=now() WHERE status IN ('queued','running')`);
  await query(`UPDATE tenders SET status='failed' WHERE status='analyzing'`);
} catch (e) {
  console.error('startup cleanup failed', e.message);
}

app.listen(env.PORT, () => console.log(`TenderAuto API on http://localhost:${env.PORT}`));
