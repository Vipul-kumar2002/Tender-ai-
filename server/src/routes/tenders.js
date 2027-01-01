import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncH, HttpError } from '../middleware/error.js';
import { uploadMany } from '../middleware/upload.js';
import { saveFile } from '../services/files.js';
import { env } from '../config/env.js';
import { graph, checkGraph, fillGraph } from '../agents/graph.js';
import { generateBrief } from '../services/brief.js';
import { hashFiles, getCache, saveCache } from '../services/readCache.js';
import { tenderBriefSchema } from '../agents/schemas.js';
import { eligibilitySummary, liveEligibility } from '../agents/compliance.js';
import { loadVault, buildCatalog } from '../services/vault.js';
import { writeOutputs } from '../agents/annexureFill.js';
import { streamZip } from '../services/exporter.js';
import { summarize } from '../services/progress.js';
import { cancelRun, clearCancel } from '../services/llm.js';

const STALE_MS = 3 * 60 * 1000;
export const isStale = (run, now = Date.now()) => run && ['queued', 'running'].includes(run.status) && now - new Date(run.updated_at) > STALE_MS;

const r = Router();
r.use(requireAuth);

const id = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Invalid id');
  return n;
};

const createSchema = z.object({
  title: z.string().trim().min(1).max(300),
  rfe_number: z.string().trim().max(200).optional().default(''),
  classification: z.enum(['General', 'MSE', 'Startup']).optional(),
  service_line_1_category: z.enum(['Category 1', 'Category 2', 'Category 3', 'Not Applicable']).optional(),
  service_line_2_category: z.enum(['Category 1', 'Category 2', 'Category 3', 'Not Applicable']).optional(),
  company_id: z.coerce.number().int().positive().optional(),
  brief: z.string().max(60000).optional(),
  user_notes: z.string().trim().max(3000).optional(),
});
const notesSchema = z.object({ user_notes: z.string().trim().max(3000) });

async function getTender(tid) {
  const { rows } = await query('SELECT * FROM tenders WHERE id=$1', [tid]);
  if (!rows[0]) throw new HttpError(404, 'Tender not found');
  return rows[0];
}
const latestRun = async (tid) => (await query('SELECT * FROM tender_runs WHERE tender_id=$1 ORDER BY id DESC LIMIT 1', [tid])).rows[0] || null;

r.get('/', asyncH(async (req, res) => {
  res.json((await query(`SELECT t.id,t.title,t.rfe_number,t.selected_category,t.status,t.created_at,t.company_id,
    COALESCE(NULLIF(c.legal_name,''), 'Company #' || c.id) AS company_name
    FROM tenders t LEFT JOIN company_profile c ON c.id = t.company_id ORDER BY t.id DESC`)).rows);
}));

// Read the title / tender number etc. from the PDFs so the New-tender form can pre-fill itself.
r.post('/prefill', uploadMany.array('files', 6), asyncH(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'Choose at least one PDF');
  if (req.files.some((f) => f.mimetype !== 'application/pdf')) throw new HttpError(400, 'Tender files must be PDFs');
  const { extractTenderMeta } = await import('../services/intake.js');
  const hash = hashFiles(req.files.map((f) => f.buffer));
  let meta = (await getCache(hash))?.meta || null;
  const cached = !!meta;
  if (!meta) {
    meta = await extractTenderMeta(req.files.map((f) => f.buffer));
    if (meta.source === 'ai') await saveCache(hash, { meta });
  }
  let duplicate_of = null;
  if (meta.rfe_number) {
    const d = (await query('SELECT id, title FROM tenders WHERE lower(rfe_number)=lower($1) ORDER BY id DESC LIMIT 1', [meta.rfe_number])).rows[0];
    if (d) duplicate_of = { id: d.id, title: d.title };
  }
  res.json({ ...meta, duplicate_of, cached });
}));

// The full details sheet, read from the chosen PDFs before the tender exists (one small Gemini call).
r.post('/brief-preview', uploadMany.array('files', 6), asyncH(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'Choose at least one PDF');
  if (req.files.some((f) => f.mimetype !== 'application/pdf')) throw new HttpError(400, 'Tender files must be PDFs');
  const hash = hashFiles(req.files.map((f) => f.buffer));
  if (!req.query.refresh) {
    const hit = (await getCache(hash))?.brief;
    if (hit) return res.json({ brief: hit, cached: true });
  }
  if (!env.GEMINI_API_KEY && process.env.LLM_MOCK !== '1') return res.json({ brief: null });
  try {
    const { readPagesFromBuffers } = await import('../agents/parser.js');
    const { profileDocument } = await import('../agents/profile.js');
    const { makeBrief } = await import('../agents/extractors/brief.js');
    const all = await readPagesFromBuffers(req.files.map((f) => ({ name: f.originalname, buf: f.buffer })));
    const brief = await makeBrief(profileDocument(all).keep);
    if (brief) await saveCache(hash, { brief });
    res.json({ brief, cached: false });
  } catch (e) {
    console.error('brief-preview failed', e.message);
    res.json({ brief: null });
  }
}));

r.post('/', uploadMany.array('files', 6), asyncH(async (req, res) => {
  const d = createSchema.parse(req.body);
  let brief = null;
  if (d.brief) {
    try { const raw = JSON.parse(d.brief); const { pages, ...rest } = raw || {}; brief = { ...tenderBriefSchema.omit({ pages: true }).parse(rest), ...(pages && typeof pages === 'object' && !Array.isArray(pages) ? { pages } : {}) }; } catch { throw new HttpError(400, 'The tender details sent with the upload are not valid'); }
    if (!Object.keys(brief).length) brief = null;
  }
  if (!req.files?.length) throw new HttpError(400, 'Upload at least one PDF');
  if (req.files.some((f) => f.mimetype !== 'application/pdf')) throw new HttpError(400, 'Tender files must be PDFs');
  const companies = (await query('SELECT id FROM company_profile ORDER BY id')).rows.map((x) => x.id);
  let companyId = d.company_id;
  if (companyId == null) {
    if (companies.length !== 1) throw new HttpError(400, 'Select the company that is bidding for this tender');
    companyId = companies[0];
  } else if (!companies.includes(companyId)) throw new HttpError(400, 'Selected company does not exist');
  const { rows } = await query(
    `INSERT INTO tenders(title,rfe_number,company_id,selected_category,user_notes) VALUES ($1,$2,$3,$4::jsonb,$5) RETURNING *`,
    [d.title, d.rfe_number || null, companyId, JSON.stringify({
      classification: d.classification || null,
      service_line_1_category: d.service_line_1_category || null,
      service_line_2_category: d.service_line_2_category || null,
    }), d.user_notes || null],
  );
  const t = rows[0];
  const files = [];
  for (const f of req.files) files.push({ name: f.originalname, path: await saveFile(`tenders/${t.id}`, f), size: f.size });
  const up = await query(`UPDATE tenders SET uploaded_files=$2::jsonb, brief=$3::jsonb, brief_status=$4 WHERE id=$1 RETURNING *`, [t.id, JSON.stringify(files), brief ? JSON.stringify(brief) : null, brief ? 'done' : null]);
  if (brief) await saveCache(hashFiles(req.files.map((f) => f.buffer)), { brief });
  res.status(201).json(up.rows[0]);
  if (!brief && (env.GEMINI_API_KEY || process.env.LLM_MOCK === '1')) generateBrief(t.id); // fire and forget: the page fills in a little later
}));

// Read the details sheet again (also for tenders uploaded before this feature).
r.post('/:id/brief', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  if (!env.GEMINI_API_KEY && process.env.LLM_MOCK !== '1') throw new HttpError(400, 'GEMINI_API_KEY is not set in server/.env');
  await query(`UPDATE tenders SET brief_status='pending', brief_error=NULL WHERE id=$1`, [tender.id]);
  res.status(202).json({ brief_status: 'pending' });
  generateBrief(tender.id);
}));

const companyOf = async (cidv) => (await query(`SELECT id, COALESCE(NULLIF(legal_name,''), 'Company #' || id) AS name, pan, gstin FROM company_profile WHERE id=$1`, [cidv])).rows[0] || null;

const DETAIL_KEYS = ['tender_id', 'reference_no', 'tender_type', 'participation', 'category', 'form_of_contract', 'buyer', 'location', 'authority_name', 'authority_address', 'published_date', 'pre_bid_meeting', 'prebid_mode', 'prebid_response', 'clarification_end', 'bid_deadline', 'bid_opening_date', 'estimated_value', 'tender_fee', 'fee_mode', 'emd', 'emd_mode', 'emd_exemption', 'submission_mode', 'covers', 'bid_validity', 'contract_period', 'portal_url'];
const detailsSchema = z.object(Object.fromEntries(DETAIL_KEYS.map((k) => [k, z.string().trim().max(500).nullable().optional()]))).strict();
r.patch('/:id/details', asyncH(async (req, res) => {
  const b = detailsSchema.parse(req.body);
  const tender = await getTender(id(req));
  const cur = { ...(tender.manual_details || {}) };
  for (const [k, v] of Object.entries(b)) { if (v === undefined) continue; if (v === null || v === '') delete cur[k]; else cur[k] = v; }
  const { rows } = await query('UPDATE tenders SET manual_details=$2::jsonb WHERE id=$1 RETURNING manual_details', [tender.id, JSON.stringify(cur)]);
  res.json({ manual_details: rows[0].manual_details });
}));

// The bidder's own notes about this tender (they win over the PDF in the chat).
r.put('/:id/notes', asyncH(async (req, res) => {
  const { user_notes } = notesSchema.parse(req.body);
  const tender = await getTender(id(req));
  const { rows } = await query('UPDATE tenders SET user_notes=$2 WHERE id=$1 RETURNING user_notes', [tender.id, user_notes || null]);
  res.json({ user_notes: rows[0].user_notes });
}));

r.get('/:id', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  let eligibility = null;
  const bp = run?.extracted_blueprint;
  if (['done', 'checkpoint'].includes(run?.status) && bp?.criteria) eligibility = liveEligibility(bp.criteria, bp.proofRules, await loadVault(tender.company_id), tender.selected_category || {});
  else if (run?.compliance_matrix?.rows) eligibility = eligibilitySummary(run.compliance_matrix.rows);
  res.json({ tender, company: await companyOf(tender.company_id), run: run ? { ...run, ...runView(run), eligibility } : null });
}));

// Which of our companies fits this tender best? Same code rules as the pipeline, no AI call.
r.get('/:id/fit', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  const bp = ['done', 'checkpoint'].includes(run?.status) ? run.extracted_blueprint : null;
  if (!bp?.criteria) throw new HttpError(409, 'Analyze the tender first');
  const { evaluateAll, verdict } = await import('../agents/compliance.js');
  const companies = (await query(`SELECT id, COALESCE(NULLIF(legal_name,''), 'Company #' || id) AS name FROM company_profile ORDER BY id`)).rows;
  const out = [];
  for (const c of companies) {
    const rows = evaluateAll(bp.criteria, bp.proofRules, await loadVault(c.id), tender.selected_category);
    out.push({ company_id: c.id, name: c.name, current: c.id === tender.company_id, ...verdict(rows) });
  }
  const rank = { GO: 0, CONDITIONAL: 1, UNKNOWN: 2, NO_GO: 3 };
  out.sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.score - a.score);
  res.json({ companies: out });
}));

// Which category of each service line can the bidding company qualify for? (code rules, no AI call)
r.get('/:id/categories', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  const bp = ['done', 'checkpoint'].includes(run?.status) ? run.extracted_blueprint : null;
  if (!bp?.criteria) throw new HttpError(409, 'Analyze the tender first');
  const { suggestCategories } = await import('../agents/compliance.js');
  res.json({ ...suggestCategories(bp.criteria, bp.proofRules, await loadVault(tender.company_id), tender.selected_category), selected: tender.selected_category });
}));

const CAT = z.enum(['Category 1', 'Category 2', 'Category 3', 'Not Applicable']);
r.patch('/:id/category', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const d = z.object({ classification: z.enum(['General', 'MSE', 'Startup']).optional(), service_line_1_category: CAT.nullable().optional(), service_line_2_category: CAT.nullable().optional() }).strict().parse(req.body);
  const merged = { ...(tender.selected_category || {}), ...d };
  for (const k of Object.keys(merged)) if (merged[k] === null) delete merged[k]; // null = clear the selection
  const up = await query('UPDATE tenders SET selected_category=$2::jsonb WHERE id=$1 RETURNING *', [tender.id, JSON.stringify(merged)]);
  res.json({ tender: up.rows[0] });
}));

// Change which company bids. The old results belong to the old company, so the page asks for a re-run.
r.patch('/:id/company', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const { company_id } = z.object({ company_id: z.coerce.number().int().positive() }).parse(req.body);
  const prev = await latestRun(tender.id);
  if (prev && ['queued', 'running'].includes(prev.status) && !isStale(prev)) throw new HttpError(409, 'Wait for the running analysis to finish (or stop it) before changing the company');
  if (!(await companyOf(company_id))) throw new HttpError(404, 'Company not found');
  const up = await query('UPDATE tenders SET company_id=$2 WHERE id=$1 RETURNING *', [tender.id, company_id]);
  res.json({ tender: up.rows[0], company: await companyOf(company_id) });
}));

r.post('/:id/analyze', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  if (!env.GEMINI_API_KEY) throw new HttpError(400, 'GEMINI_API_KEY is not set in server/.env');
  const prev = await latestRun(tender.id);
  if (prev && ['queued', 'running'].includes(prev.status)) {
    if (!isStale(prev)) throw new HttpError(409, 'An analysis is already running for this tender. Use Stop / reset if it looks stuck.');
    await query(`UPDATE tender_runs SET status='failed', error='Previous run stopped responding', updated_at=now() WHERE id=$1`, [prev.id]);
  }
  const { rows } = await query(`INSERT INTO tender_runs(tender_id,status,company_id) VALUES ($1,'running',$2) RETURNING id`, [tender.id, tender.company_id]);
  const runId = rows[0].id;
  await query(`UPDATE tenders SET status='analyzing' WHERE id=$1`, [tender.id]);
  clearCancel(runId);
  res.status(202).json({ run_id: runId });

  // Fire and forget; progress is persisted in tender_runs.
  (async () => {
    try {
      const out = await checkGraph.invoke({ tenderId: tender.id, runId, tender, files: tender.uploaded_files });
      await query(
        `UPDATE tender_runs SET status='checkpoint', extracted_blueprint=$2::jsonb, compliance_matrix=$3::jsonb, updated_at=now() WHERE id=$1`,
        [runId, JSON.stringify({ criteria: out.criteria, proofRules: out.proofRules }), JSON.stringify({ rows: out.compliance, outputs: [] })],
      );
      await query(`UPDATE tenders SET status='eligibility_ready' WHERE id=$1`, [tender.id]);
    } catch (e) {
      console.error('analyze failed', e);
      await query(`UPDATE tender_runs SET status='failed', error=$2, updated_at=now() WHERE id=$1`, [runId, String(e.message || e).slice(0, 1000)]);
      await query(`UPDATE tenders SET status='failed' WHERE id=$1`, [tender.id]);
    }
  })();
}));

// Step 2: the user has seen the eligibility result and wants the annexures filled.
const chatHits = new Map(); // tender id -> timestamps (in memory rate limit)
const chatSchema = z.object({
  question: z.string().trim().min(2).max(500),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).max(20).optional().default([]),
});
r.post('/:id/chat', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const { question, history } = chatSchema.parse(req.body);
  const run = await latestRun(tender.id);
  if (!run || !['checkpoint', 'done'].includes(run.status)) throw new HttpError(409, 'Run the analysis first, then ask questions');
  const now = Date.now();
  const hits = (chatHits.get(tender.id) || []).filter((t) => now - t < 3600000);
  if (hits.length >= 30) throw new HttpError(429, 'Too many questions for this tender in the last hour. Try again later.');
  chatHits.set(tender.id, [...hits, now]);
  if (!env.GEMINI_API_KEY && process.env.LLM_MOCK !== '1') throw new HttpError(400, 'GEMINI_API_KEY is not set in server/.env');
  const { askTender } = await import('../services/chat.js');
  res.json(await askTender({ tender, run, question, history }));
}));

r.post('/:id/continue', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  if (!run || run.status !== 'checkpoint') throw new HttpError(409, 'Run the eligibility check first');
  await query(`UPDATE tender_runs SET status='running', updated_at=now() WHERE id=$1`, [run.id]);
  await query(`UPDATE tenders SET status='analyzing' WHERE id=$1`, [tender.id]);
  clearCancel(run.id);
  res.status(202).json({ run_id: run.id });
  const bp = run.extracted_blueprint || {};
  (async () => {
    try {
      const out = await fillGraph.invoke({
        tenderId: tender.id, runId: run.id, tender, files: tender.uploaded_files,
        criteria: bp.criteria || [], proofRules: bp.proofRules || [], compliance: run.compliance_matrix?.rows || [],
      });
      await query(
        `UPDATE tender_runs SET status='done', extracted_blueprint=$2::jsonb, compliance_matrix=$3::jsonb, qa_issues=$4::jsonb,
           fill_plan=$5::jsonb, output_dir=$6, updated_at=now() WHERE id=$1`,
        [run.id, JSON.stringify({ criteria: bp.criteria, proofRules: bp.proofRules, annexures: out.annexures, keyFacts: out.keyFacts }),
          JSON.stringify({ rows: run.compliance_matrix?.rows || [], outputs: out.outputs }), JSON.stringify(out.qaIssues),
          JSON.stringify(out.fillPlan.map), out.fillPlan.dir],
      );
      await query(`UPDATE tenders SET status='analyzed' WHERE id=$1`, [tender.id]);
    } catch (e) {
      console.error('continue failed', e);
      await query(`UPDATE tender_runs SET status='failed', error=$2, updated_at=now() WHERE id=$1`, [run.id, String(e.message || e).slice(0, 1000)]);
      await query(`UPDATE tenders SET status='failed' WHERE id=$1`, [tender.id]);
    }
  })();
}));

const runView = (run) => ({
  run_id: run.id, status: run.status, error: run.error, updated_at: run.updated_at, stale: !!isStale(run),
  summary: summarize(run.progress, { rpm: env.GEMINI_RPM, status: run.status }),
});

r.post('/:id/cancel', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  if (!run || !['queued', 'running'].includes(run.status)) throw new HttpError(409, 'Nothing is running');
  cancelRun(run.id);
  await query(`UPDATE tender_runs SET status='failed', error='Stopped by user', updated_at=now() WHERE id=$1`, [run.id]);
  await query(`UPDATE tenders SET status='failed' WHERE id=$1`, [tender.id]);
  res.json({ ok: true });
}));

// Server-Sent Events: pushes run status/progress until it finishes.
r.get('/:id/stream', asyncH(async (req, res) => {
  const tid = id(req);
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  let closed = false;
  req.on('close', () => { closed = true; });
  let lastSent = '';
  while (!closed) {
    const run = await latestRun(tid);
    const payload = JSON.stringify(run ? runView(run) : { status: 'none' });
    if (payload !== lastSent) { res.write(`data: ${payload}\n\n`); lastSent = payload; }
    if (!run || ['done', 'failed', 'checkpoint'].includes(run.status)) break;
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  res.end();
}));

const resolveSchema = z.object({
  rfe_number: z.string().trim().max(200).optional(),
  doc_id: z.string().optional(),
  values: z.record(z.string().max(2000)).optional(),
});

r.patch('/:id/resolve', asyncH(async (req, res) => {
  const tender0 = await getTender(id(req));
  const d = resolveSchema.parse(req.body);
  const run = await latestRun(tender0.id);
  if (!run || run.status !== 'done') throw new HttpError(409, 'No completed analysis to update');
  let tender = tender0;
  if (d.rfe_number) tender = (await query('UPDATE tenders SET rfe_number=$2 WHERE id=$1 RETURNING *', [tender0.id, d.rfe_number])).rows[0];

  const overrides = run.overrides || {};
  if (d.doc_id && d.values) overrides[d.doc_id] = { ...(overrides[d.doc_id] || {}), ...d.values };

  const annexures = run.extracted_blueprint.annexures;
  const vault = await loadVault(tender.company_id);
  const catalog = buildCatalog(vault, tender);
  // A new RFE number affects every annexure; otherwise only the edited document.
  const only = d.rfe_number ? undefined : d.doc_id;
  if (!d.rfe_number && !only) throw new HttpError(400, 'doc_id is required');
  const { outputs: fresh } = await writeOutputs(tender.id, run.id, annexures, run.fill_plan, catalog, overrides, tender, vault, only);
  if (!fresh.length) throw new HttpError(400, 'Unknown document');
  const outputs = run.compliance_matrix.outputs.map((o) => fresh.find((f) => f.doc_id === o.doc_id) || o);
  const qa = (run.qa_issues || []).filter((q) => !q.annexure && !(d.rfe_number && /RFE/.test(q.message)));
  for (const o of outputs) if (o.missing.length) qa.push({ severity: 'medium', annexure: o.doc_id, message: `Annexure ${o.doc_id}: ${o.missing.length} field(s) need data: ${o.missing.join(', ')}` });
  const up = await query(
    `UPDATE tender_runs SET overrides=$2::jsonb, compliance_matrix=$3::jsonb, qa_issues=$4::jsonb, updated_at=now() WHERE id=$1 RETURNING *`,
    [run.id, JSON.stringify(overrides), JSON.stringify({ ...run.compliance_matrix, outputs }), JSON.stringify(qa)],
  );
  res.json({ tender, run: up.rows[0] });
}));

r.get('/:id/annexures/:no/download', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  const o = run?.compliance_matrix?.outputs?.find((x) => x.doc_id === req.params.no);
  if (!o) throw new HttpError(404, 'Annexure not found');
  const { resolveFile } = await import('../services/files.js');
  const f = req.query.format === 'docx' || !o.pdf_file ? o.file : o.pdf_file;
  res.download(resolveFile(`${run.output_dir}/${f}`), f);
}));

// Inline views for the compare screen: ?which=original (blank tender pages) | filled (our output)
r.get('/:id/annexures/:no/view', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  const o = run?.compliance_matrix?.outputs?.find((x) => x.doc_id === req.params.no);
  if (!o) throw new HttpError(404, 'Annexure not found');
  let buf;
  if (req.query.which === 'original') {
    const { originalPagesPdf } = await import('../agents/annexureFill.js');
    buf = await originalPagesPdf(tender, run.extracted_blueprint?.annexures || [], o.annexure_no);
    if (!buf) throw new HttpError(404, 'Original pages not found in the uploaded PDF');
  } else {
    if (!o.pdf_file) throw new HttpError(404, 'No filled PDF for this annexure');
    const { resolveFile } = await import('../services/files.js');
    const fs = await import('node:fs/promises');
    buf = await fs.readFile(resolveFile(`${run.output_dir}/${o.pdf_file}`));
    if (req.query.hl === '1' && o.marks?.length) {
      const { PDFDocument, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.load(buf);
      const pgs = doc.getPages();
      for (const m of o.marks) {
        const pg = pgs[m.n];
        if (!pg) continue;
        pg.drawRectangle({ x: m.x - 1.5, y: m.y - 2, width: m.w + 3, height: m.h + 4, color: m.miss ? rgb(1, 0.55, 0.2) : rgb(1, 0.9, 0.15), opacity: 0.38, borderColor: m.miss ? rgb(0.9, 0.35, 0) : rgb(0.85, 0.65, 0), borderWidth: 0.6, borderOpacity: 0.7 });
      }
      buf = Buffer.from(await doc.save());
    }
  }
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline', 'Cache-Control': 'no-store' }).send(buf);
}));

r.get('/:id/export', asyncH(async (req, res) => {
  const tender = await getTender(id(req));
  const run = await latestRun(tender.id);
  if (!run || run.status !== 'done') throw new HttpError(409, 'No completed analysis to export');
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="BidPack_${tender.id}.zip"` });
  await streamZip(res, run, tender);
}));

export default r;
