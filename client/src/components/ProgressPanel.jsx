import { useEffect, useState } from 'react';
import AgentRobot from './AgentRobot';

// The agent team, in pipeline order. `lane` groups agents that run in parallel.
const AGENTS = [
  { key: 'parser', name: 'Tender Analyzer', llm: false, doing: 'Reading every page', color: 'from-sky-500 to-cyan-500', icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4' },
  { key: 'eligibility', name: 'Eligibility Checker', llm: true, doing: 'Finding PQ / TQ criteria', color: 'from-indigo-500 to-violet-500', icon: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
  { key: 'proofs', name: 'Proof Finder', llm: true, doing: 'Finding document rules', color: 'from-indigo-500 to-violet-500', icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4' },
  { key: 'annexures', name: 'Annexure Reader', llm: true, doing: 'Reading forms & annexures', color: 'from-indigo-500 to-violet-500', icon: 'M4 4h16v16H4zM4 9h16M9 9v11' },
  { key: 'keyFacts', name: 'Tender Extractor', llm: true, doing: 'Collecting dates, EMD & key terms', color: 'from-indigo-500 to-violet-500', icon: 'M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z' },
  { key: 'compliance', name: 'Compliance Checker', llm: false, doing: 'Checking against Vault', color: 'from-amber-500 to-orange-500', icon: 'M3 12h4l3-9 4 18 3-9h4' },
  { key: 'annexureFill', name: 'Annexure Filler', llm: true, doing: 'Filling the forms', color: 'from-emerald-500 to-teal-500', icon: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z' },
  { key: 'qa', name: 'QA Auditor', llm: false, doing: 'Auditing the result', color: 'from-rose-500 to-pink-500', icon: 'M21 21l-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z' },
];
const BY = Object.fromEntries(AGENTS.map((a) => [a.key, a]));

const fmt = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function Dots() { return <span className="ml-1 inline-flex gap-0.5 align-middle">{[0, 1, 2].map((i) => <span key={i} className="h-1 w-1 animate-bounce rounded-full bg-current" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>; }

const ROBOT_STATE = { running: 'working', done: 'done', failed: 'stopped', waiting: 'sleeping' };
const durOf = (s, now, running, runEnd) => (s?.started_at ? (Date.parse(s.finished_at || (running ? new Date(now).toISOString() : runEnd)) - Date.parse(s.started_at)) / 1000 : null);
const pctOf = (s) => (s?.total > 0 ? Math.round((s.current / s.total) * 100) : null);

// One agent: the robot, its name, and a single status line. No heavy box: only the active agent gets a soft highlight.
function Tile({ a, n, s, now, running, runEnd }) {
  const st = s?.status || 'waiting';
  const dur = durOf(s, now, running, runEnd);
  const pct = pctOf(s);
  const msg = st === 'running' ? (s.message || a.doing) : st === 'done' ? (s.message || 'Finished') : st === 'failed' ? 'Failed' : 'Waiting for its turn';
  return (
    <div className={`relative flex flex-col items-center rounded-2xl px-2 pb-3 pt-9 text-center transition-all duration-500 ${st === 'running' ? 'bg-gradient-to-b from-indigo-50 to-white shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-200' : st === 'failed' ? 'bg-rose-50/70 ring-1 ring-rose-200' : ''}`}>
      <span className={`absolute left-3 top-3 grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold ${st === 'done' ? 'bg-emerald-500 text-white' : st === 'running' ? 'bg-indigo-600 text-white' : st === 'failed' ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-400'}`}>{st === 'done' ? '✓' : n}</span>
      {dur != null && <span className={`absolute right-3 top-3 text-[11px] tabular-nums ${st === 'running' ? 'font-bold text-indigo-600' : 'text-slate-400'}`}>{fmt(dur)}</span>}
      <AgentRobot state={ROBOT_STATE[st]} size={124} />
      <div className={`mt-1 text-sm font-bold ${st === 'waiting' ? 'text-slate-400' : 'text-slate-900'}`}>{a.name}</div>
      <div className={`mt-1 line-clamp-2 min-h-[2rem] max-w-[11rem] text-xs ${st === 'running' ? 'font-medium text-indigo-700' : st === 'failed' ? 'text-rose-600' : 'text-slate-400'}`}>{msg}{st === 'running' && <Dots />}</div>
      {st === 'running' && pct != null && <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-indigo-100"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-700" style={{ width: `${Math.max(8, pct)}%` }} /></div>}
    </div>
  );
}

function Feed({ events, start }) {
  const [show, setShow] = useState(false);
  const rows = [...events].reverse().slice(0, 14);
  const label = (e) => {
    const nm = e.node ? BY[e.node]?.name || e.node : 'System';
    if (e.type === 'running') return [`${nm} started working`, 'text-cyan-300'];
    if (e.type === 'done') return [`${nm} finished`, 'text-emerald-300'];
    if (e.type === 'failed') return [`${nm} failed`, 'text-rose-300'];
    if (e.type === 'tool') return [`${nm} used tool ${e.text}`, 'text-violet-300'];
    if (e.type === 'notice') return [e.text, e.level === 'warn' ? 'text-amber-300' : 'text-sky-300'];
    return [`${nm}: ${e.text}`, 'text-slate-300'];
  };
  const last = rows[0] ? label(rows[0])[0] : null;
  return (
    <div>
      <button onClick={() => setShow((v) => !v)} className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 py-2.5 text-left text-sm font-semibold text-slate-600 transition hover:bg-white">
        <span className="text-base">{show ? '▾' : '▸'}</span>{show ? 'Hide activity log' : 'Show activity log'}
        {!show && last && <span className="ml-2 min-w-0 flex-1 truncate text-xs font-normal text-slate-400">Latest: {last}</span>}
        <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{events.length} events</span>
      </button>
      {show && (
        <div className="mt-2 overflow-hidden rounded-xl bg-slate-950 p-4 font-mono text-xs shadow-inner">
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {rows.map((e, i) => { const [t, c] = label(e); return (
              <li key={`${e.at}-${i}`} className={`flex gap-3 ${c}`}><span className="shrink-0 text-slate-600">{fmt((Date.parse(e.at) - start) / 1000)}</span><span>{t}</span></li>); })}
            {!rows.length && <li className="text-slate-600">Nothing yet.</li>}
          </ul>
        </div>)}
    </div>
  );
}

export default function ProgressPanel({ run, onStop, onRetry, busy }) {
  const s = run.summary;
  const running = run.status === 'running';
  const [, setTick] = useState(0);
  const [skew] = useState(() => ({ v: 0 }));
  useEffect(() => { if (s?.server_time) skew.v = Date.parse(s.server_time) - Date.now(); }, [s?.server_time, skew]);
  useEffect(() => { if (!running) return undefined; const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, [running]);
  if (!s) return null;

  const now = Date.now() + skew.v;
  const start = s.started_at ? Date.parse(s.started_at) : now;
  const runEnd = run.updated_at || s.server_time;
  const end = running ? now : Date.parse(runEnd);
  const elapsed = (end - start) / 1000;
  const sinceUpdate = running && run.updated_at ? (now - Date.parse(run.updated_at)) / 1000 : 0;
  const eta = running && s.eta_seconds != null ? Math.max(0, Math.round(s.eta_seconds - (now - Date.parse(s.server_time)) / 1000)) : null;
  const stuck = running && (run.stale || sinceUpdate > 210);
  const active = AGENTS.filter((a) => s.steps[a.key]?.status === 'running');
  const doneN = AGENTS.filter((a) => s.steps[a.key]?.status === 'done').length;

  return (
    <section className="card space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative grid h-11 w-11 place-items-center">
            {running && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-400/40" />}
            <span className={`relative grid h-11 w-11 place-items-center rounded-full text-lg text-white ${run.status === 'failed' ? 'bg-rose-500' : run.status === 'done' ? 'bg-emerald-500' : 'bg-gradient-to-br from-indigo-500 to-violet-500'}`}>{run.status === 'failed' ? '!' : run.status === 'done' ? '✓' : '⚡'}</span>
          </span>
          <div>
            <h3 className="text-lg font-bold tracking-tight">
              {running ? (active.length ? `${active.map((a) => a.name).join(' + ')} ${active.length > 1 ? 'are' : 'is'} working` : 'Agents are getting ready') : run.status === 'done' ? 'All agents finished' : 'Analysis stopped'}
            </h3>
            <p className="text-xs text-slate-500">{doneN} of {AGENTS.length} agents done{s.meta.pages ? ` · ${s.meta.pages} PDF pages` : ''}{s.meta.total_calls > 0 ? ` · AI call ${Math.min(s.meta.done_calls, s.meta.total_calls)}/${s.meta.total_calls}` : ''}</p>
          </div>
        </div>
        <div className="text-right text-sm tabular-nums text-slate-600">
          <div><span className="text-2xl font-extrabold text-slate-900">{fmt(elapsed)}</span> elapsed</div>
          {running && <div className="text-xs">{eta != null ? <>about <b>{eta >= 60 ? `${Math.ceil(eta / 60)} min` : `${eta}s`}</b> left</> : 'estimating time…'}</div>}
        </div>
      </div>

      <div>
        <div className="bar-track"><div className={`bar-fill ${running ? 'bar-live' : ''} ${run.status === 'failed' ? '!bg-none bg-rose-400' : ''}`} style={{ width: `${Math.max(2, s.percent)}%` }} /></div>
        <p className="mt-1 text-xs text-slate-500">{s.percent}% complete</p>
      </div>

      {s.notice && running && <p className={`rounded-lg border px-3 py-2 text-sm ${s.notice.level === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-sky-200 bg-sky-50 text-sky-800'}`}>{s.notice.message}</p>}
      {stuck && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">Nothing heard from the server for {fmt(sinceUpdate)}. It may be stuck - use "Stop / reset" and run again.</p>}
      {run.status === 'failed' && run.error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{run.error}</p>}

      <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
        {AGENTS.map((a, i) => <Tile key={a.key} a={a} n={i + 1} s={s.steps[a.key]} now={now} running={running} runEnd={runEnd} />)}
      </div>

      <Feed events={s.events || []} start={start} />

      <div className="flex gap-2">
        {running && <button className="btn-ghost" disabled={busy} onClick={onStop}>Stop / reset analysis</button>}
        {run.status === 'failed' && <button className="btn" disabled={busy} onClick={onRetry}>Analyze again</button>}
      </div>
    </section>
  );
}
