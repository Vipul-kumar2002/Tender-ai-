import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://x:x@127.0.0.1:1/none';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

let app, svc;
beforeAll(async () => {
  ({ app } = await import('../src/app.js'));
  svc = await import('../src/services/agents.js');
});
const tok = (role) => jwt.sign({ sub: 1, email: 'a@b.c', role }, process.env.JWT_SECRET);
const auth = (role) => ({ Authorization: `Bearer ${tok(role)}` });

describe('agents registry', () => {
  it('has 9 agents, 6 of them use the LLM', () => {
    expect(svc.AGENTS).toHaveLength(9);
    expect(svc.AGENTS.filter((a) => a.uses_llm).map((a) => a.key)).toEqual(['eligibility', 'proofs', 'summary', 'annexures', 'keyFacts', 'annexureFill']);
  });
  it('getPrompt falls back to the default and always ends with the locked safety text', async () => {
    const p = await svc.getPrompt('eligibility');
    expect(p).toContain('Pre-Qualification');
    expect(p.endsWith(svc.SAFETY_TEXT)).toBe(true);
  });
  it('substitutes {{project_fields}} in the annexure prompt', async () => {
    const p = await svc.getPrompt('annexures');
    expect(p).not.toContain('{{project_fields}}');
    expect(p).toContain('client_name');
  });
  it('rule-based agents have no prompt', async () => {
    await expect(svc.getPrompt('parser')).rejects.toThrow();
  });
});

describe('agents API', () => {
  it('requires a token', async () => { expect((await request(app).get('/api/agents')).status).toBe(401); });
  it('lists agents for any signed-in role', async () => {
    const r = await request(app).get('/api/agents').set(auth('bid_manager'));
    expect(r.status).toBe(200);
    expect(r.body.agents).toHaveLength(9);
    expect(r.body.can_edit).toBe(false);
  });
  it('bid_manager cannot edit', async () => {
    expect((await request(app).put('/api/agents/eligibility').set(auth('bid_manager')).send({ prompt: 'x'.repeat(50) })).status).toBe(403);
  });
  it('validates the prompt', async () => {
    expect((await request(app).put('/api/agents/eligibility').set(auth('admin')).send({ prompt: 'short' })).status).toBe(400);
    const noPh = await request(app).put('/api/agents/annexures').set(auth('admin')).send({ prompt: 'a prompt that forgot the project field placeholder entirely' });
    expect(noPh.status).toBe(400);
    expect(noPh.body.error).toMatch(/placeholder/);
  });
  it('rejects editing a rule-based agent or an unknown agent', async () => {
    expect((await request(app).put('/api/agents/parser').set(auth('admin')).send({ prompt: 'x'.repeat(50) })).status).toBe(400);
    expect((await request(app).put('/api/agents/nope').set(auth('admin')).send({ prompt: 'x'.repeat(50) })).status).toBe(404);
  });
});

describe('graph and tools API', () => {
  it('GET /graph returns the 9 LangGraph nodes with the parallel fan-out', async () => {
    const r = await request(app).get('/api/agents/graph').set(auth('bid_manager'));
    expect(r.status).toBe(200);
    expect(r.body.nodes).toHaveLength(9);
    expect(r.body.nodes.filter((n) => n.parallel).map((n) => n.id)).toEqual(['extractEligibility', 'extractProofs', 'extractSummary', 'extractAnnexures', 'extractKeyFacts']);
    expect(r.body.nodes.find((n) => n.id === 'complianceCheck').in).toHaveLength(5);
  });
  it('trying a tool is admin only and validates input', async () => {
    expect((await request(app).post('/api/agents/tools/lakhs_converter/try').set(auth('bid_manager')).send({ input: 'Rs. 5 crore' })).status).toBe(403);
    expect((await request(app).post('/api/agents/tools/lakhs_converter/try').set(auth('admin')).send({ input: '' })).status).toBe(400);
    expect((await request(app).post('/api/agents/tools/nope/try').set(auth('admin')).send({ input: 'x' })).status).toBe(404);
  });
  it('lakhs_converter runs in the playground', async () => {
    const r = await request(app).post('/api/agents/tools/lakhs_converter/try').set(auth('admin')).send({ input: 'Rs. 5 crore' });
    expect(r.status).toBe(200);
    expect(r.body.output).toContain('500');
  });
  it('lists tools with JSON schema', async () => {
    const r = await request(app).get('/api/agents/tools').set(auth('bid_manager'));
    expect(r.status).toBe(200);
    expect(r.body.tools.map((t) => t.key)).toEqual(['lakhs_converter', 'search_tender_pdf', 'vault_lookup']);
    expect(r.body.tools[0].schema.properties.amount_text).toBeTruthy();
    expect(r.body.can_try).toBe(false);
  });
});

describe('usage tracking', () => {
  it('reads tokens from a LangChain result and includes thinking tokens in output', async () => {
    const { tokensOf, costOf } = await import('../src/services/usage.js');
    const out = { generations: [[{ message: { usage_metadata: { input_tokens: 1000, output_tokens: 200, total_tokens: 1700 } } }]] };
    expect(tokensOf(out)).toEqual({ input: 1000, output: 700, total: 1700 });
    expect(tokensOf({})).toEqual({ input: 0, output: 0, total: 0 });
    expect(costOf(0, 0)).toBe(0);
  });
  it('usage endpoints need a token', async () => {
    expect((await request(app).get('/api/usage/summary')).status).toBe(401);
  });
});
