import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://x:x@localhost:5432/none';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

let app, schemas;
beforeAll(async () => {
  ({ app } = await import('../src/app.js'));
  schemas = await import('../src/schemas/vault.js');
});

const tok = (role) => jwt.sign({ sub: 1, email: 'a@b.c', role }, process.env.JWT_SECRET);

describe('auth guard', () => {
  it('health is public', async () => { expect((await request(app).get('/api/health')).status).toBe(200); });
  it('vault requires token', async () => { expect((await request(app).get('/api/vault/profile')).status).toBe(401); });
  it('rejects bad token', async () => {
    expect((await request(app).get('/api/vault/profile').set('Authorization', 'Bearer nope')).status).toBe(401);
  });
  it('bid_manager cannot write', async () => {
    const r = await request(app).post('/api/vault/projects').set('Authorization', `Bearer ${tok('bid_manager')}`).send({ client_name: 'X' });
    expect(r.status).toBe(403);
  });
  it('login validates body', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'bad' })).status).toBe(400);
  });
  it('upload rejects disallowed file type', async () => {
    const r = await request(app).post('/api/vault/documents').set('Authorization', `Bearer ${tok('admin')}`)
      .field('doc_category', 'x').field('doc_name', 'x').attach('file', Buffer.from('MZ'), { filename: 'a.exe', contentType: 'application/octet-stream' });
    expect(r.status).toBe(400);
  });
});

describe('zod schemas', () => {
  it('accepts valid financial year and rejects bad', () => {
    expect(schemas.financialSchema.safeParse({ fy_year: '2023-24', turnover_lakhs: '120.5' }).success).toBe(true);
    expect(schemas.financialSchema.safeParse({ fy_year: '2023' }).success).toBe(false);
  });
  it('validates PAN/GSTIN', () => {
    expect(schemas.profileSchema.safeParse({ pan: 'ABCDE1234F' }).success).toBe(true);
    expect(schemas.profileSchema.safeParse({ pan: 'bad' }).success).toBe(false);
    expect(schemas.profileSchema.safeParse({ gstin: '22AAAAA0000A1Z5' }).success).toBe(true);
  });
  it('rejects unknown project fields', () => {
    expect(schemas.projectSchema.safeParse({ client_name: 'A', evil: 1 }).success).toBe(false);
  });
});

describe('company master', () => {
  const h = (role) => ({ Authorization: `Bearer ${tok(role)}` });
  it('only admin can add or delete companies', async () => {
    expect((await request(app).post('/api/vault/companies').set(h('bid_manager')).send({ legal_name: 'Acme Pvt Ltd' })).status).toBe(403);
    expect((await request(app).delete('/api/vault/companies/2').set(h('bid_manager'))).status).toBe(403);
  });
  it('company create validates the body', async () => {
    expect((await request(app).post('/api/vault/companies').set(h('admin')).send({})).status).toBe(400);
    expect((await request(app).post('/api/vault/companies').set(h('admin')).send({ legal_name: 'A' })).status).toBe(400);
    expect(schemas.companyCreateSchema.safeParse({ legal_name: 'Acme Pvt Ltd', copy_from: '2' }).success).toBe(true);
    expect(schemas.companyCreateSchema.safeParse({ legal_name: 'Acme Pvt Ltd', extra: 1 }).success).toBe(false);
  });
  it('company list requires a token', async () => { expect((await request(app).get('/api/vault/companies')).status).toBe(401); });
});
