import { Router } from 'express';
import fs from 'node:fs';
import { query } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncH, HttpError } from '../middleware/error.js';
import { upload } from '../middleware/upload.js';
import { saveFile, resolveFile, removeFile } from '../services/files.js';
import * as S from '../schemas/vault.js';
import { defaultCompanyId } from '../services/vault.js';

const r = Router();
r.use(requireAuth);
const admin = requireRole('admin');

const JSONB_COLS = new Set(['metadata', 'technical_specs', 'resource_profiles']);
const id = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Invalid id');
  return n;
};
const val = (k, v) => (JSONB_COLS.has(k) ? JSON.stringify(v) : v);

// ---- Companies (company master) ----
const cid = async (req) => {
  const raw = req.query.company_id ?? req.body?.company_id;
  if (raw == null || raw === '') return defaultCompanyId();
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Invalid company_id');
  if (!(await query('SELECT 1 FROM company_profile WHERE id=$1', [n])).rowCount) throw new HttpError(404, 'Company not found');
  return n;
};

r.get('/companies', asyncH(async (req, res) => {
  const { rows } = await query(`SELECT id, legal_name, pan, gstin, created_at,
    (SELECT count(*)::int FROM tenders t WHERE t.company_id = c.id) AS tenders
    FROM company_profile c ORDER BY id`);
  res.json(rows);
}));

r.post('/companies', admin, asyncH(async (req, res) => {
  const d = S.companyCreateSchema.parse(req.body);
  let base = {};
  if (d.copy_from) {
    base = (await query('SELECT legal_name, cin, registered_address, metadata FROM company_profile WHERE id=$1', [d.copy_from])).rows[0];
    if (!base) throw new HttpError(404, 'Company to copy from not found');
  }
  const { rows } = await query(
    `INSERT INTO company_profile(legal_name, cin, registered_address, metadata) VALUES ($1,$2,$3,$4::jsonb) RETURNING *`,
    [d.legal_name, base.cin ?? null, base.registered_address ?? null, JSON.stringify(base.metadata || {})],
  );
  res.status(201).json(rows[0]);
}));

r.delete('/companies/:id', admin, asyncH(async (req, res) => {
  const n = id(req);
  if ((await query('SELECT count(*)::int AS n FROM company_profile')).rows[0].n <= 1) throw new HttpError(409, 'At least one company must remain');
  if ((await query('SELECT 1 FROM tenders WHERE company_id=$1 LIMIT 1', [n])).rowCount) throw new HttpError(409, 'This company is used by a tender; change the tender first');
  const { rowCount } = await query('DELETE FROM company_profile WHERE id=$1', [n]);
  if (!rowCount) throw new HttpError(404, 'Not found');
  res.status(204).end();
}));

// ---- Profile of one company ----
r.get('/profile', asyncH(async (req, res) => {
  const { rows } = await query('SELECT * FROM company_profile WHERE id=$1', [await cid(req)]);
  res.json(rows[0] || null);
}));

r.put('/profile', admin, asyncH(async (req, res) => {
  const d = S.profileSchema.parse(req.body);
  const { metadata, ...cols } = d;
  const keys = Object.keys(cols);
  const sets = keys.map((k, i) => `${k}=$${i + 1}`);
  const params = keys.map((k) => cols[k]);
  if (metadata) { params.push(JSON.stringify(metadata)); sets.push(`metadata=$${params.length}::jsonb`); }
  sets.push('updated_at=now()');
  params.push(await cid(req));
  const { rows } = await query(`UPDATE company_profile SET ${sets.join(',')} WHERE id=$${params.length} RETURNING *`, params);
  if (!rows[0]) throw new HttpError(404, 'Company not found');
  res.json(rows[0]);
}));

// ---- Generic CRUD for list tables ----
function crud(path, table, schema, order) {
  r.get(`/${path}`, asyncH(async (req, res) => {
    const { rows } = await query(`SELECT * FROM ${table} WHERE company_id=$1 ORDER BY ${order}`, [await cid(req)]);
    res.json(rows);
  }));
  r.post(`/${path}`, admin, asyncH(async (req, res) => {
    const d = schema.parse(req.body);
    const keys = Object.keys(d);
    if (!keys.length) throw new HttpError(400, 'Empty body');
    const ph = keys.map((k, i) => (JSONB_COLS.has(k) ? `$${i + 1}::jsonb` : `$${i + 1}`));
    const company = await cid(req);
    const { rows } = await query(
      `INSERT INTO ${table}(${keys.join(',')},company_id) VALUES (${ph.join(',')},$${keys.length + 1}) RETURNING *`,
      [...keys.map((k) => val(k, d[k])), company],
    );
    res.status(201).json(rows[0]);
  }));
  r.put(`/${path}/:id`, admin, asyncH(async (req, res) => {
    const d = schema.partial().parse(req.body);
    const keys = Object.keys(d);
    if (!keys.length) throw new HttpError(400, 'Empty body');
    const sets = keys.map((k, i) => `${k}=${JSONB_COLS.has(k) ? `$${i + 1}::jsonb` : `$${i + 1}`}`);
    const { rows } = await query(
      `UPDATE ${table} SET ${sets.join(',')}, updated_at=now() WHERE id=$${keys.length + 1} RETURNING *`,
      [...keys.map((k) => val(k, d[k])), id(req)],
    );
    if (!rows[0]) throw new HttpError(404, 'Not found');
    res.json(rows[0]);
  }));
  r.delete(`/${path}/:id`, admin, asyncH(async (req, res) => {
    const { rowCount } = await query(`DELETE FROM ${table} WHERE id=$1`, [id(req)]);
    if (!rowCount) throw new HttpError(404, 'Not found');
    res.status(204).end();
  }));
}

crud('financials', 'company_financials', S.financialSchema, 'fy_year DESC');
crud('certifications', 'company_certifications', S.certificationSchema, 'cert_type, id');
crud('workforce', 'company_workforce', S.workforceSchema, 'id');
crud('projects', 'company_projects', S.projectSchema, 'id DESC');

// ---- Documents (file uploads) ----
r.get('/documents', asyncH(async (req, res) => {
  const { rows } = await query('SELECT * FROM company_document_vault WHERE company_id=$1 ORDER BY created_at DESC', [await cid(req)]);
  res.json(rows);
}));

r.post('/documents', admin, upload.single('file'), asyncH(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'file is required');
  const meta = S.documentMetaSchema.parse(req.body);
  const rel = await saveFile(meta.doc_category, req.file);
  const { rows } = await query(
    `INSERT INTO company_document_vault(doc_category,doc_name,file_path,original_name,mime_type,size_bytes,metadata,company_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *`,
    [meta.doc_category, meta.doc_name, rel, req.file.originalname, req.file.mimetype, req.file.size, JSON.stringify(meta.metadata), await cid(req)],
  );
  res.status(201).json(rows[0]);
}));

r.get('/documents/:id/download', asyncH(async (req, res) => {
  const { rows } = await query('SELECT * FROM company_document_vault WHERE id=$1', [id(req)]);
  const d = rows[0];
  if (!d) throw new HttpError(404, 'Not found');
  const abs = resolveFile(d.file_path);
  if (!fs.existsSync(abs)) throw new HttpError(404, 'File missing on disk');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(abs, d.original_name || d.doc_name);
}));

r.delete('/documents/:id', admin, asyncH(async (req, res) => {
  const { rows } = await query('DELETE FROM company_document_vault WHERE id=$1 RETURNING file_path', [id(req)]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  await removeFile(rows[0].file_path);
  res.status(204).end();
}));

export default r;
