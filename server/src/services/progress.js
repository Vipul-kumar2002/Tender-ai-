import { query } from '../db/pool.js';

// Progress is an append-only JSON array on tender_runs.progress (atomic appends,
// safe with the parallel graph nodes). summarize() folds it into one view.
export async function append(runId, entry) {
  if (!runId) return;
  try {
    await query(
      `UPDATE tender_runs SET progress = progress || $2::jsonb, updated_at=now() WHERE id=$1`,
      [runId, JSON.stringify([{ ...entry, at: new Date().toISOString() }])],
    );
  } catch (e) {
    console.error('progress append failed', e.message);
  }
}

// node: step name; message/current/total optional detail.
export const report = (runId, node, detail = {}) => append(runId, { node, status: 'update', ...detail });
export const callDone = (runId, node, ms) => append(runId, { node, status: 'call_done', ms });
export const notice = (runId, message, level = 'info') => append(runId, { node: '_notice', status: 'notice', message: message || '', level });
export const toolUsed = (runId, node, tool, detail) => append(runId, { node, status: 'tool_call', tool, detail });
export const setMeta = (runId, meta) => append(runId, { node: '_meta', status: 'meta', ...meta });

// Seconds left, given Gemini calls remaining and the per-minute limit.
// avgMs = observed average duration of a call; parallel = calls that overlap.
export function estimate(totalCalls, doneCalls, rpm, avgMs = 0, parallel = 1) {
  const left = Math.max(0, (totalCalls || 0) - (doneCalls || 0));
  const gap = 60 / Math.max(1, rpm) + 0.5;
  const per = Math.max(gap, avgMs / 1000 / Math.max(1, parallel));
  return Math.round(left * per);
}

export const STEP_ORDER = ['parser', 'eligibility', 'proofs', 'summary', 'annexures', 'keyFacts', 'compliance', 'annexureFill', 'qa'];

export function summarize(progress = [], { rpm = 5, now = Date.now(), status = 'running' } = {}) {
  const steps = {};
  let meta = { total_calls: 0, pages: 0 };
  let done_calls = 0;
  let sumMs = 0;
  let timed = 0;
  let noticeEntry = null;
  let first = null;
  const events = [];
  for (const e of progress) {
    const t = Date.parse(e.at);
    if (!first || t < first) first = t;
    if (e.node === '_meta') { meta = { ...meta, ...e }; continue; }
    if (e.node === '_notice') { noticeEntry = e.message ? { message: e.message, level: e.level } : null; if (e.message) events.push({ at: e.at, node: null, type: 'notice', text: e.message, level: e.level }); continue; }
    if (e.status === 'running' || e.status === 'done' || e.status === 'failed') events.push({ at: e.at, node: e.node, type: e.status });
    else if (e.status === 'tool_call') events.push({ at: e.at, node: e.node, type: 'tool', text: `${e.tool}(${e.detail || ''})` });
    else if (e.status === 'update' && e.message) events.push({ at: e.at, node: e.node, type: 'info', text: e.message });
    const s = (steps[e.node] ||= { status: 'waiting' });
    if (e.status === 'running') { s.status = 'running'; s.started_at ??= e.at; }
    else if (e.status === 'done') { s.status = 'done'; s.finished_at = e.at; s.started_at ??= e.at; }
    else if (e.status === 'failed') { s.status = 'failed'; s.finished_at = e.at; }
    else if (e.status === 'tool_call') { s.tool_calls = (s.tool_calls || 0) + 1; }
    else if (e.status === 'call_done') { done_calls++; if (e.ms) { sumMs += e.ms; timed++; } s.calls = (s.calls || 0) + 1; }
    else if (e.status === 'update') {
      if (e.message !== undefined) s.message = e.message;
      if (e.current !== undefined) { s.current = e.current; s.total = e.total; }
    }
  }
  const total = Math.max(meta.total_calls || 0, done_calls);
  let percent = total ? Math.min(98, Math.round((done_calls / (total + 1)) * 100)) : 0;
  const finishedSteps = STEP_ORDER.filter((n) => steps[n]?.status === 'done').length;
  if (!total) percent = Math.round((finishedSteps / STEP_ORDER.length) * 100);
  if (status === 'done') percent = 100;
  return {
    steps,
    events: events.slice(-40),
    meta: { total_calls: total, done_calls, pages: meta.pages || 0, rpm },
    notice: status === 'running' ? noticeEntry : null,
    percent,
    started_at: first ? new Date(first).toISOString() : null,
    eta_seconds: status === 'running' && total && timed >= 2 ? estimate(total + 1, done_calls, rpm, sumMs / timed, 3) : null,
    server_time: new Date(now).toISOString(),
  };
}
