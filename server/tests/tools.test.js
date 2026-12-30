import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://x:x@127.0.0.1:1/none';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

let t, app;
beforeAll(async () => { t = await import('../src/services/tools.js'); ({ app } = await import('../src/app.js')); });
const auth = (role) => ({ Authorization: `Bearer ${jwt.sign({ sub: 1, email: 'a@b.c', role }, process.env.JWT_SECRET)}` });

describe('tools', () => {
  it('converts rupee amounts to lakhs', () => {
    expect(t.toLakhs('Rs. 5 Crore')).toBe(500);
    expect(t.toLakhs('₹ 2.5 cr')).toBe(250);
    expect(t.toLakhs('75 lakh')).toBe(75);
    expect(t.toLakhs('50,00,000')).toBe(50);
    expect(t.toLakhs('no money here')).toBeNull();
  });
  it('searches tender pages with page numbers', () => {
    const pages = [{ file: 'a.pdf', page: 1, text: 'Intro text' }, { file: 'a.pdf', page: 7, text: 'The bidder must have average annual turnover of Rs 5 crore in the last three years' }];
    const r = t.searchPages(pages, 'annual turnover');
    expect(r[0].page).toBe(7);
    expect(r[0].snippet).toContain('turnover');
    expect(t.searchPages(pages, 'zzzz')).toEqual([]);
  });
  it('vault lookup returns keys but never values', () => {
    const cat = { 'company.pan': { description: 'PAN number of the company', value: 'ABCDE1234F' }, 'project.1.client_name': { description: 'client', value: 'x' } };
    const r = t.lookupCatalog(cat, 'pan number');
    expect(r).toEqual([{ key: 'company.pan', description: 'PAN number of the company', has_value: true }]);
    expect(JSON.stringify(r)).not.toContain('ABCDE1234F');
  });
  it('lakhs_converter works as a LangChain tool', async () => {
    const tool = t.TOOL_BY_KEY.get('lakhs_converter').build({});
    expect(await tool.invoke({ amount_text: 'Rs 3 crore' })).toContain('300 lakhs');
  });
});

describe('tools API', () => {
  it('bid_manager cannot switch tools', async () => {
    expect((await request(app).put('/api/agents/eligibility/tools').set(auth('bid_manager')).send({ tools: { lakhs_converter: false } })).status).toBe(403);
  });
  it('rejects a tool the agent does not have, and agents without tools', async () => {
    expect((await request(app).put('/api/agents/eligibility/tools').set(auth('admin')).send({ tools: { vault_lookup: true } })).status).toBe(400);
    expect((await request(app).put('/api/agents/qa/tools').set(auth('admin')).send({ tools: { x: true } })).status).toBe(400);
  });
  it('lists tools per agent with defaults', async () => {
    const r = await request(app).get('/api/agents').set(auth('admin'));
    const el = r.body.agents.find((a) => a.key === 'eligibility');
    expect(el.tools.map((x) => [x.key, x.enabled])).toEqual([['lakhs_converter', true], ['search_tender_pdf', false]]);
    expect(r.body.agents.find((a) => a.key === 'parser').builtin.length).toBeGreaterThan(0);
  });
});
