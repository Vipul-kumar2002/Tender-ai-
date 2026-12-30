import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncH, HttpError } from '../middleware/error.js';
import { GRAPH_DEF } from '../agents/graphDef.js';
import { summarize } from '../services/progress.js';
import { env } from '../config/env.js';
import { TOOLS, TOOL_BY_KEY } from '../services/tools.js';
import { AGENTS, getAgent, listAgents, clearPromptCache, clearToolCache, SAFETY_TEXT } from '../services/agents.js';

const r = Router();
r.use(requireAuth);

r.get('/', asyncH(async (req, res) => {
  res.json({ agents: await listAgents(), safety_text: SAFETY_TEXT, can_edit: req.user.role === 'admin' });
}));

r.get('/graph', asyncH(async (req, res) => {
  const agents = await listAgents();
  const by = Object.fromEntries(agents.map((a) => [a.key, a]));
  const nodes = GRAPH_DEF.nodes.map((n) => ({
    ...n, name: by[n.agent]?.name, step: by[n.agent]?.step, stage: by[n.agent]?.stage, uses_llm: by[n.agent]?.uses_llm,
    model: by[n.agent]?.model, thinking: by[n.agent]?.uses_llm ? env.GEMINI_THINKING : null,
    tools: (by[n.agent]?.tools || []).filter((t) => t.enabled).map((t) => t.key),
    parallel: GRAPH_DEF.edges.filter(([f]) => f === 'parser').some(([, t]) => t === n.id),
    in: GRAPH_DEF.edges.filter(([, t]) => t === n.id).map(([f]) => f),
    out: GRAPH_DEF.edges.filter(([f]) => f === n.id).map(([, t]) => t),
  }));
  res.json({ nodes, edges: GRAPH_DEF.edges, state: GRAPH_DEF.state });
}));

// Latest run, for the live highlight on the Graph tab.
r.get('/live', asyncH(async (req, res) => {
  const run = (await query('SELECT id, tender_id, status, progress, updated_at FROM tender_runs ORDER BY id DESC LIMIT 1')).rows[0];
  if (!run) return res.json({ run: null });
  res.json({ run: { id: run.id, tender_id: run.tender_id, status: run.status, updated_at: run.updated_at, summary: summarize(run.progress, { rpm: env.GEMINI_RPM, status: run.status }) } });
}));

async function toolSchema(t) {
  const { z: zz } = await import('zod');
  try { return zz.toJSONSchema(t.build({}).schema); } catch { return null; }
}

r.get('/tools', asyncH(async (req, res) => {
  const agents = await listAgents();
  const run = (await query('SELECT progress FROM tender_runs ORDER BY id DESC LIMIT 1').catch(() => ({ rows: [] }))).rows[0];
  const calls = (run?.progress || []).filter((e) => e.status === 'tool_call');
  const out = [];
  for (const t of TOOLS) {
    out.push({
      key: t.key, name: t.name, description: t.description, schema: await toolSchema(t),
      used_by: agents.filter((a) => a.tools.some((x) => x.key === t.key)).map((a) => ({ key: a.key, name: a.name, enabled: a.tools.find((x) => x.key === t.key).enabled })),
      last_run_calls: calls.filter((e) => e.tool === t.key).length,
    });
  }
  res.json({ tools: out, recent_calls: calls.slice(-30).reverse().map((e) => ({ at: e.at, agent: e.node, tool: e.tool, args: e.detail })), can_try: req.user.role === 'admin' });
}));

const trySchema = z.object({ input: z.string().trim().min(1).max(500) });
r.post('/tools/:key/try', requireRole('admin'), asyncH(async (req, res) => {
  const t = TOOL_BY_KEY.get(req.params.key);
  if (!t) throw new HttpError(404, 'Unknown tool');
  const { input } = trySchema.parse(req.body);
  let ctx = {};
  if (t.key === 'search_tender_pdf') {
    const { rows } = await query("SELECT uploaded_files FROM tenders ORDER BY id DESC LIMIT 1");
    const files = rows[0]?.uploaded_files || [];
    const { readPages } = await import('../agents/parser.js');
    ctx = { pages: files.length ? await readPages(files) : [] };
    if (!ctx.pages.length) return res.json({ output: 'No uploaded tender to search yet. Upload a tender first.', ms: 0 });
  } else if (t.key === 'vault_lookup') {
    const { loadVault, buildCatalog } = await import('../services/vault.js');
    ctx = { catalog: buildCatalog(await loadVault(), null) };
  }
  const key = t.key === 'lakhs_converter' ? 'amount_text' : 'query';
  const t0 = Date.now();
  const output = await Promise.race([t.build(ctx).invoke({ [key]: input }), new Promise((_, rej) => setTimeout(() => rej(new HttpError(504, 'Tool timed out')), 8000))]);
  res.json({ output: String(output), ms: Date.now() - t0 });
}));

const bodySchema = z.object({ prompt: z.string().trim().min(20, 'Prompt is too short').max(8000, 'Prompt is too long (max 8000 characters)') });

function editable(key) {
  const a = getAgent(key);
  if (!a) throw new HttpError(404, 'Unknown agent');
  if (!a.uses_llm) throw new HttpError(400, `${a.name} is rule based and has no prompt to edit`);
  return a;
}

r.put('/:key', requireRole('admin'), asyncH(async (req, res) => {
  const a = editable(req.params.key);
  const { prompt } = bodySchema.parse(req.body);
  for (const ph of a.required_placeholders || []) {
    if (!prompt.includes(ph)) throw new HttpError(400, `The prompt must keep the placeholder ${ph} (it is replaced at run time)`);
  }
  await query(
    `INSERT INTO agent_prompts(agent_key, prompt, updated_by) VALUES ($1,$2,$3)
     ON CONFLICT (agent_key) DO UPDATE SET prompt=EXCLUDED.prompt, updated_by=EXCLUDED.updated_by, updated_at=now()`,
    [a.key, prompt, req.user.id],
  );
  clearPromptCache();
  res.json((await listAgents()).find((x) => x.key === a.key));
}));

r.post('/:key/reset', requireRole('admin'), asyncH(async (req, res) => {
  const a = editable(req.params.key);
  await query('DELETE FROM agent_prompts WHERE agent_key=$1', [a.key]);
  clearPromptCache();
  res.json((await listAgents()).find((x) => x.key === a.key));
}));

const toolsSchema = z.object({ tools: z.record(z.string(), z.boolean()) });
r.put('/:key/tools', requireRole('admin'), asyncH(async (req, res) => {
  const a = getAgent(req.params.key);
  if (!a) throw new HttpError(404, 'Unknown agent');
  if (!a.tools?.length) throw new HttpError(400, `${a.name} has no switchable tools`);
  const { tools } = toolsSchema.parse(req.body);
  for (const [tk, on] of Object.entries(tools)) {
    if (!a.tools.includes(tk)) throw new HttpError(400, `Tool ${tk} is not available for ${a.name}`);
    await query(
      `INSERT INTO agent_tools(agent_key, tool_key, enabled, updated_by) VALUES ($1,$2,$3,$4)
       ON CONFLICT (agent_key, tool_key) DO UPDATE SET enabled=EXCLUDED.enabled, updated_by=EXCLUDED.updated_by, updated_at=now()`,
      [a.key, tk, on, req.user.id],
    );
  }
  clearToolCache();
  res.json((await listAgents()).find((x) => x.key === a.key));
}));

export default r;
export const AGENT_COUNT = AGENTS.length;
