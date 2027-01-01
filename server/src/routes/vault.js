import { Router } from 'express';
import fs from 'node:fs';
import { z } from 'zod';
import { query, pool } from '../db/pool.js';
import { extractFromPdf, clean as cleanImport, diffImport, applyImport, snapshot, restoreSnapshot } from '../services/vaultImport.js';
import { env } from '../config/env.js';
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

// ---- Import from a company details PDF, with saved versions ----
const tx = async (fn) => {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const out = await fn(c); await c.query('COMMIT'); return out; }
  catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); }
};
const summary = (items) => ({ new: items.filter((i) => i.status === 'new').length, changed: items.filter((i) => i.status === 'changed').length, fill: items.filter((i) => i.status === 'fill').length, same: items.filter((i) => i.status === 'same').length });
const needPdf = (req) => {
  if (!req.file) throw new HttpError(400, 'Choose the company details PDF');
  if (req.file.mimetype !== 'application/pdf') throw new HttpError(400, 'The company details file must be a PDF');
};

// Read the PDF and show what would change. Nothing is saved.
r.post('/import/preview', admin, upload.single('file'), asyncH(async (req, res) => {
  needPdf(req);
  if (!env.GEMINI_API_KEY && process.env.LLM_MOCK !== '1') throw new HttpError(400, 'GEMINI_API_KEY is not set in server/.env');
  const company = await cid(req);
  let extracted;
  try { extracted = await extractFromPdf(req.file.buffer, req.file.originalname); }
  catch (e) { throw e.status ? new HttpError(e.status, e.message) : new HttpError(502, `Could not read the PDF: ${String(e.message).slice(0, 200)}`); }
  const items = diffImport(await snapshot(pool, company), extracted);
  res.json({ extracted, items, summary: summary(items) });
}));

const applySchema = z.object({ extracted: z.any(), ids: z.array(z.string().max(300)).max(500) });
// Save the ticked items. The values are cleaned again here, and a version is stored afterwards.
r.post('/import/apply', admin, upload.single('file'), asyncH(async (req, res) => {
  needPdf(req);
  const body = applySchema.parse({ extracted: JSON.parse(req.body.extracted || '{}'), ids: JSON.parse(req.body.ids || '[]') });
  const inc = cleanImport(body.extracted);
  const company = await cid(req);
  const rel = await saveFile('vault_imports', req.file);
  const out = await tx(async (db) => {
    const before = await snapshot(db, company);
    const hasVersion = (await db.query('SELECT 1 FROM vault_versions WHERE company_id=$1 LIMIT 1', [company])).rowCount > 0;
    if (!hasVersion) await db.query('INSERT INTO vault_versions(company_id,label,snapshot,created_by) VALUES ($1,$2,$3::jsonb,$4)', [company, 'Before the first import', JSON.stringify(before), req.user?.id ?? null]);
    const applied = await applyImport(db, company, inc, body.ids);
    const after = await snapshot(db, company);
    const v = (await db.query('INSERT INTO vault_versions(company_id,label,source_file,source_path,snapshot,created_by) VALUES ($1,$2,$3,$4,$5::jsonb,$6) RETURNING id,label,created_at', [company, `Imported ${req.file.originalname}`, req.file.originalname, rel, JSON.stringify(after), req.user?.id ?? null])).rows[0];
    return { applied, version: v };
  });
  res.json(out);
}));

r.get('/versions', asyncH(async (req, res) => {
  const { rows } = await query('SELECT id, label, source_file, created_at FROM vault_versions WHERE company_id=$1 ORDER BY id DESC LIMIT 100', [await cid(req)]);
  res.json(rows);
}));

r.get('/versions/:id/download', asyncH(async (req, res) => {
  const v = (await query('SELECT source_path, source_file FROM vault_versions WHERE id=$1 AND company_id=$2', [id(req), await cid(req)])).rows[0];
  if (!v?.source_path) throw new HttpError(404, 'No file saved for this version');
  const abs = resolveFile(v.source_path);
  if (!fs.existsSync(abs)) throw new HttpError(404, 'File missing on disk');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(abs, v.source_file || 'company-details.pdf');
}));

// Go back to an older version. The current state is saved as a version first, so this can be undone too.
r.post('/versions/:id/restore', admin, asyncH(async (req, res) => {
  const company = await cid(req);
  const v = (await query('SELECT * FROM vault_versions WHERE id=$1 AND company_id=$2', [id(req), company])).rows[0];
  if (!v) throw new HttpError(404, 'Version not found');
  const out = await tx(async (db) => {
    const cur = await snapshot(db, company);
    const saved = (await db.query('INSERT INTO vault_versions(company_id,label,snapshot,created_by) VALUES ($1,$2,$3::jsonb,$4) RETURNING id', [company, `Before going back to "${v.label}"`, JSON.stringify(cur), req.user?.id ?? null])).rows[0];
    await restoreSnapshot(db, company, v.snapshot);
    return { restored: v.id, saved_current_as: saved.id };
  });
  res.json(out);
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

// ---- Document categories (master) ----
r.get('/document-categories', asyncH(async (req, res) => {
  const all = req.query.all === '1';
  const { rows } = await query(
    `SELECT c.*, (SELECT count(*)::int FROM company_document_vault d WHERE d.doc_category = c.code) AS used
       FROM document_categories c ${all ? '' : 'WHERE c.active'} ORDER BY c.sort_order, c.label`);
  res.json(rows);
}));

r.post('/document-categories', admin, asyncH(async (req, res) => {
  const b = S.categoryCreateSchema.parse(req.body);
  const base = S.slugCode(b.label);
  if (!base) throw new HttpError(400, 'Label must contain letters or numbers');
  if ((await query('SELECT 1 FROM document_categories WHERE lower(label)=lower($1)', [b.label])).rowCount) throw new HttpError(409, 'A category with this name already exists');
  let code = base;
  for (let i = 2; (await query('SELECT 1 FROM document_categories WHERE code=$1', [code])).rowCount; i++) code = `${base}_${i}`;
  const { rows } = await query(
    `INSERT INTO document_categories(code,label,description,sort_order) VALUES ($1,$2,$3,$4) RETURNING *`,
    [code, b.label, b.description ?? null, b.sort_order ?? 200]);
  res.status(201).json({ ...rows[0], used: 0 });
}));

r.put('/document-categories/:id', admin, asyncH(async (req, res) => {
  const b = S.categoryUpdateSchema.parse(req.body);
  const cur = (await query('SELECT * FROM document_categories WHERE id=$1', [id(req)])).rows[0];
  if (!cur) throw new HttpError(404, 'Not found');
  if (cur.code === 'other' && b.active === false) throw new HttpError(400, '"Other" is the fallback category and cannot be hidden');
  if (b.label && (await query('SELECT 1 FROM document_categories WHERE lower(label)=lower($1) AND id<>$2', [b.label, cur.id])).rowCount) throw new HttpError(409, 'A category with this name already exists');
  const keys = Object.keys(b);
  const { rows } = await query(
    `UPDATE document_categories SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')} WHERE id=$1 RETURNING *`,
    [cur.id, ...keys.map((k) => b[k])]);
  res.json(rows[0]);
}));

r.delete('/document-categories/:id', admin, asyncH(async (req, res) => {
  const cur = (await query('SELECT * FROM document_categories WHERE id=$1', [id(req)])).rows[0];
  if (!cur) throw new HttpError(404, 'Not found');
  if (cur.code === 'other') throw new HttpError(400, '"Other" is the fallback category and cannot be removed');
  const used = (await query('SELECT count(*)::int AS n FROM company_document_vault WHERE doc_category=$1', [cur.code])).rows[0].n;
  if (used) throw new HttpError(409, `${used} document(s) use this category. Hide it instead of removing it.`);
  await query('DELETE FROM document_categories WHERE id=$1', [cur.id]);
  res.status(204).end();
}));

// ---- Documents (file uploads) ----
r.get('/documents', asyncH(async (req, res) => {
  const { rows } = await query(
    `SELECT d.*, COALESCE(c.label, initcap(replace(d.doc_category, '_', ' '))) AS category_label
       FROM company_document_vault d LEFT JOIN document_categories c ON c.code = d.doc_category
      WHERE d.company_id=$1 ORDER BY d.created_at DESC`, [await cid(req)]);
  res.json(rows);
}));

r.post('/documents', admin, upload.single('file'), asyncH(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'file is required');
  const meta = S.documentMetaSchema.parse(req.body);
  if (!(await query('SELECT 1 FROM document_categories WHERE code=$1 AND active', [meta.doc_category])).rowCount) throw new HttpError(400, 'Unknown or hidden document category. Pick one from the list.');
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
