import { query } from '../db/pool.js';
import { env } from '../config/env.js';

// Records every Gemini call (tokens, time, success) so the Usage page can show how much the model is used and what it costs.
// Recording never breaks an analysis.
export async function recordUsage(r) {
  if (process.env.NODE_ENV === 'test' || process.env.LLM_MOCK === '1') return;
  try {
    await query(
      `INSERT INTO llm_usage(run_id, agent, model, kind, input_tokens, output_tokens, total_tokens, ms, ok, error) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [r.runId ?? null, r.agent ?? null, r.model || env.GEMINI_MODEL, r.kind || 'structured', r.input || 0, r.output || 0, r.total || 0, r.ms ?? null, r.ok !== false, r.error ? String(r.error).slice(0, 300) : null],
    );
  } catch (e) { if (process.env.DEBUG_LLM) console.log('[usage] not recorded:', e.message); }
}

// Tokens from a LangChain LLMResult (works for structured output and tool calls alike).
export function tokensOf(output) {
  const m = output?.generations?.[0]?.[0]?.message;
  const u = m?.usage_metadata || m?.response_metadata?.tokenUsage || {};
  const input = u.input_tokens ?? u.promptTokens ?? 0;
  const total = u.total_tokens ?? u.totalTokens ?? 0;
  // Gemini bills thinking tokens as output; derive output from the total so they are always included.
  const out = Math.max(u.output_tokens ?? u.completionTokens ?? 0, total ? total - input : 0);
  return { input, output: out, total: total || input + out };
}

// LangChain callbacks that log each model call. `state` is shared by all calls of one structured() invocation.
export function usageCallbacks({ runId, node }, kind = 'structured') {
  const started = new Map();
  return [{
    handleLLMStart(_l, _p, id) { started.set(id, Date.now()); },
    handleLLMEnd(output, id) {
      const t = tokensOf(output);
      return recordUsage({ runId, agent: node, kind, input: t.input, output: t.output, total: t.total, ms: started.has(id) ? Date.now() - started.get(id) : null });
    },
    handleLLMError(err, id) {
      return recordUsage({ runId, agent: node, kind, ok: false, error: err?.message, ms: started.has(id) ? Date.now() - started.get(id) : null });
    },
  }];
}

export const costOf = (input, output) => ((input || 0) * env.GEMINI_PRICE_INPUT_PER_M + (output || 0) * env.GEMINI_PRICE_OUTPUT_PER_M) / 1e6;
export const pricing = () => ({ input_per_m: env.GEMINI_PRICE_INPUT_PER_M, output_per_m: env.GEMINI_PRICE_OUTPUT_PER_M, usd_inr: env.USD_INR, configured: env.GEMINI_PRICE_INPUT_PER_M > 0 || env.GEMINI_PRICE_OUTPUT_PER_M > 0 });

const num = (r) => ({ ...r, calls: Number(r.calls), input: Number(r.input), output: Number(r.output), failed: Number(r.failed ?? 0), avg_ms: r.avg_ms == null ? null : Math.round(Number(r.avg_ms)) });
const withCost = (r) => ({ ...num(r), total: r.input != null ? Number(r.input) + Number(r.output) : 0, cost: costOf(Number(r.input), Number(r.output)) });
const AGG = `count(*) AS calls, coalesce(sum(input_tokens),0) AS input, coalesce(sum(output_tokens),0) AS output, count(*) FILTER (WHERE NOT ok) AS failed, avg(ms) FILTER (WHERE ok) AS avg_ms`;

export async function usageSummary(days = 30) {
  const since = `now() - ($1::int * interval '1 day')`;
  const [tot, day, agent, model, runs, today, linked, unlinked] = await Promise.all([
    query(`SELECT ${AGG} FROM llm_usage WHERE at >= ${since}`, [days]),
    query(`SELECT to_char(date_trunc('day', at), 'YYYY-MM-DD') AS day, ${AGG} FROM llm_usage WHERE at >= ${since} GROUP BY 1 ORDER BY 1`, [days]),
    query(`SELECT coalesce(agent,'(other)') AS agent, ${AGG} FROM llm_usage WHERE at >= ${since} GROUP BY 1 ORDER BY sum(input_tokens+output_tokens) DESC`, [days]),
    query(`SELECT model, ${AGG} FROM llm_usage WHERE at >= ${since} GROUP BY 1 ORDER BY 2 DESC`, [days]),
    query(`SELECT run_id, max(at) AS last_at, ${AGG} FROM llm_usage WHERE at >= ${since} AND run_id IS NOT NULL GROUP BY run_id ORDER BY run_id DESC LIMIT 20`, [days]),
    query(`SELECT ${AGG} FROM llm_usage WHERE at >= date_trunc('day', now())`),
    query(`SELECT count(DISTINCT run_id) AS runs, ${AGG} FROM llm_usage WHERE at >= ${since} AND run_id IS NOT NULL`, [days]),
    query(`SELECT ${AGG} FROM llm_usage WHERE at >= ${since} AND run_id IS NULL`, [days]),
  ]);
  const ids = runs.rows.map((r) => r.run_id);
  const titles = new Map((ids.length ? (await query('SELECT r.id, t.id tender_id, t.title FROM tender_runs r JOIN tenders t ON t.id=r.tender_id WHERE r.id = ANY($1::int[])', [ids])).rows : []).map((r) => [r.id, r]));
  return {
    days, pricing: pricing(), model: env.GEMINI_MODEL,
    total: withCost(tot.rows[0]), today: withCost(today.rows[0]),
    by_day: day.rows.map((r) => ({ ...withCost(r), day: r.day })),
    by_agent: agent.rows.map((r) => ({ ...withCost(r), agent: r.agent })),
    by_model: model.rows.map((r) => ({ ...withCost(r), model: r.model })),
    // calls tied to a tender run vs. the rest (form pre-fill, details reading at upload, vault import), so the totals add up
    linked: { ...withCost(linked.rows[0]), runs: Number(linked.rows[0].runs) },
    unlinked: withCost(unlinked.rows[0]),
    by_run: runs.rows.map((r) => ({ ...withCost(r), run_id: r.run_id, tender_id: titles.get(r.run_id)?.tender_id, title: titles.get(r.run_id)?.title, last_at: r.last_at })),
  };
}

export async function recentCalls(limit = 50) {
  const { rows } = await query('SELECT id, at, run_id, agent, model, kind, input_tokens, output_tokens, total_tokens, ms, ok, error FROM llm_usage ORDER BY id DESC LIMIT $1', [limit]);
  return rows.map((r) => ({ ...r, cost: costOf(r.input_tokens, r.output_tokens) }));
}
