import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://x:x@localhost:5432/none';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

let app, S;
beforeAll(async () => {
  ({ app } = await import('../src/app.js'));
  S = await import('../src/schemas/vault.js');
});
const tok = (role) => jwt.sign({ sub: 1, email: 'a@b.c', role }, process.env.JWT_SECRET);

describe('document category master', () => {
  it('makes a safe code from the label', () => {
    expect(S.slugCode('GST certificate')).toBe('gst_certificate');
    expect(S.slugCode('  AoA / MoA!! ')).toBe('aoa_moa');
    expect(S.slugCode('../../etc')).toBe('etc');
    expect(S.slugCode('###')).toBe('');
  });
  it('validates create and update bodies', () => {
    expect(S.categoryCreateSchema.safeParse({ label: 'PAN card' }).success).toBe(true);
    expect(S.categoryCreateSchema.safeParse({ label: 'x' }).success).toBe(false);
    expect(S.categoryCreateSchema.safeParse({ label: 'PAN', code: 'hack' }).success).toBe(false);
    expect(S.categoryUpdateSchema.safeParse({}).success).toBe(false);
    expect(S.categoryUpdateSchema.safeParse({ active: false }).success).toBe(true);
  });
  it('needs a token, and only admin can change the master', async () => {
    expect((await request(app).get('/api/vault/document-categories')).status).toBe(401);
    const bm = { Authorization: `Bearer ${tok('bid_manager')}` };
    expect((await request(app).post('/api/vault/document-categories').set(bm).send({ label: 'PAN card' })).status).toBe(403);
    expect((await request(app).put('/api/vault/document-categories/1').set(bm).send({ active: false })).status).toBe(403);
    expect((await request(app).delete('/api/vault/document-categories/1').set(bm)).status).toBe(403);
  });
  it('admin body is validated before the database is touched', async () => {
    const ad = { Authorization: `Bearer ${tok('admin')}` };
    expect((await request(app).post('/api/vault/document-categories').set(ad).send({ label: '' })).status).toBe(400);
  });
});
