import { useEffect, useState } from 'react';

// The agent team, in pipeline order. `lane` groups agents that run in parallel.
const AGENTS = [
  { key: 'parser', name: 'PDF Parser', llm: false, doing: 'Reading every page', color: 'from-sky-500 to-cyan-500', icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4' },
  { key: 'eligibility', name: 'Eligibility Extractor', llm: true, doing: 'Finding PQ / TQ criteria', color: 'from-indigo-500 to-violet-500', icon: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
  { key: 'proofs', name: 'Proof Rules Extractor', llm: true, doing: 'Finding document rules', color: 'from-indigo-500 to-violet-500', icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4' },
  { key: 'summary', name: 'Tender Summary', llm: true, doing: 'Writing scope & headline numbers', color: 'from-indigo-500 to-violet-500', icon: 'M4 6h16M4 12h16M4 18h10' },
  { key: 'annexures', name: 'Annexure Reader', llm: true, doing: 'Reading forms & annexures', color: 'from-indigo-500 to-violet-500', icon: 'M4 4h16v16H4zM4 9h16M9 9v11' },
  { key: 'keyFacts', name: 'Key Facts Extractor', llm: true, doing: 'Collecting dates, EMD & key terms', color: 'from-indigo-500 to-violet-500', icon: 'M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z' },
  { key: 'compliance', name: 'Compliance Checker', llm: false, doing: 'Checking against Vault', color: 'from-amber-500 to-orange-500', icon: 'M3 12h4l3-9 4 18 3-9h4' },
  { key: 'annexureFill', name: 'Annexure Filler', llm: true, doing: 'Filling the forms', color: 'from-emerald-500 to-teal-500', icon: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z' },
  { key: 'qa', name: 'QA Auditor', llm: false, doing: 'Auditing the result', color: 'from-rose-500 to-pink-500', icon: 'M21 21l-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z' },
];
const BY = Object.fromEntries(AGENTS.map((a) => [a.key, a]));

const fmt = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function Dots() { return <span className="ml-1 inline-flex gap-0.5 align-middle">{[0, 1, 2].map((i) => <span key={i} className="h-1 w-1 animate-bounce rounded-full bg-current" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>; }

const HEX = { 'from-sky-500': ['#0ea5e9', '#06b6d4'], 'from-indigo-500': ['#6366f1', '#8b5cf6'], 'from-amber-500': ['#f59e0b', '#f97316'], 'from-emerald-500': ['#10b981', '#14b8a6'], 'from-rose-500': ['#f43f5e', '#ec4899'] };

// A cuboid made of 6 CSS-3D faces. Position = centre (x,y,z) inside the rig.
function Box({ w, h, d, x = 0, y = 0, z = 0, className = '', style, front, dark }) {
  const f = (cls, st, kids) => <div className={`r3-f ${cls}`} style={st}>{kids}</div>;
  return (
    <div className={`r3-box ${dark ? 'r3-dark' : ''} ${className}`} style={{ width: w, height: h, left: `calc(50% + ${x - w / 2}px)`, top: `calc(50% + ${y - h / 2}px)`, transform: `translateZ(${z}px)`, ...style }}>
      {f('', { width: w, height: h, transform: `translateZ(${d / 2}px)` }, front)}
      {f('k', { width: w, height: h, transform: `rotateY(180deg) translateZ(${d / 2}px)` })}
      {f('s', { width: d, height: h, left: (w - d) / 2, transform: `rotateY(90deg) translateZ(${w / 2}px)` })}
      {f('s', { width: d, height: h, left: (w - d) / 2, transform: `rotateY(-90deg) translateZ(${w / 2}px)` })}
      {f('t', { width: w, height: d, top: (h - d) / 2, transform: `rotateX(90deg) translateZ(${h / 2}px)` })}
      {f('b', { width: w, height: d, top: (h - d) / 2, transform: `rotateX(-90deg) translateZ(${h / 2}px)` })}
    </div>
  );
}

const CODE = ['w-10/12', 'w-7/12', 'w-11/12', 'w-5/12', 'w-9/12', 'w-6/12', 'w-10/12', 'w-4/12'];

// 3D robot (pure CSS 3D, no library): sways + hammers + shows a scrolling holo screen while working,
// naps while waiting, waves when done, shakes and smokes when it fails.
function Robot({ a, st }) {
  const [c1, c2] = HEX[a.color.split(' ')[0]] || HEX['from-indigo-500'];
  const working = st === 'running', done = st === 'done', failed = st === 'failed', idle = !working && !done && !failed;
  const mode = working ? 'work' : done ? 'ok' : failed ? 'bad' : 'idle';
  const col = failed ? ['#fb7185', '#e11d48'] : done ? ['#34d399', '#059669'] : idle ? ['#cbd5e1', '#94a3b8'] : [c1, c2];
  const eyes = (
    <div className="r3-visor">
      {working && <><span className="r3-eye blink" style={{ left: 5, top: 5 }} /><span className="r3-eye blink" style={{ right: 5, top: 5 }} /></>}
      {idle && <><span className="absolute left-[5px] top-[9px] h-[2px] w-[7px] rounded bg-slate-500" /><span className="absolute right-[5px] top-[9px] h-[2px] w-[7px] rounded bg-slate-500" /></>}
      {done && <><span className="absolute left-[4px] top-[4px] h-[7px] w-[8px] rounded-t-full border-2 border-b-0 border-emerald-300" /><span className="absolute right-[4px] top-[4px] h-[7px] w-[8px] rounded-t-full border-2 border-b-0 border-emerald-300" /></>}
      {failed && <><span className="absolute left-[5px] top-[2px] text-[11px] font-black leading-none text-rose-300">×</span><span className="absolute right-[5px] top-[2px] text-[11px] font-black leading-none text-rose-300">×</span></>}
    </div>
  );
  return (
    <div className="r3 relative h-[92px] w-[92px] shrink-0" style={{ '--c1': col[0], '--c2': col[1] }}>
      <div className={`r3-rig ${mode === 'work' ? 'work' : mode === 'ok' ? 'ok' : ''}`}>
        {/* floor plate + effects */}
        <Box w={64} h={5} d={64} y={42} dark />
        {working && <div className="r3-ringfx" style={{ left: 'calc(50% - 34px)', top: 'calc(50% + 40px)', width: 68, height: 68 }} />}
        {/* gear on the floor */}
        <div style={{ position: 'absolute', left: 'calc(50% + 14px)', top: 'calc(50% + 38px)', width: 20, height: 20, transform: 'rotateX(90deg) translateZ(-2px)' }}>
          <div className={working ? 'r3-gear' : ''} style={{ width: 20, height: 20, borderRadius: '50%', background: `repeating-conic-gradient(${col[1]} 0 18deg, transparent 18deg 36deg)`, WebkitMask: 'radial-gradient(circle, transparent 3px, #000 4px)', mask: 'radial-gradient(circle, transparent 3px, #000 4px)', opacity: idle ? 0.4 : 1 }} />
        </div>
        {/* legs */}
        <Box w={8} h={10} d={8} x={-8} y={34} dark /><Box w={8} h={10} d={8} x={8} y={34} dark />
        {/* torso */}
        <Box w={32} h={24} d={20} y={16} front={<><span className="absolute left-1/2 top-[7px] h-[7px] w-[7px] -translate-x-1/2 rounded-full bg-white/90" style={{ boxShadow: working ? '0 0 8px #fff' : 'none' }} /><span className="absolute bottom-[4px] left-[6px] right-[6px] h-[3px] rounded bg-black/20" /></>} />
        {/* arms: shoulder pivot groups */}
        <div className={`r3-armL ${mode}`} style={{ position: 'absolute', left: 'calc(50% - 24px)', top: 'calc(50% + 6px)', width: 0, height: 0, transformOrigin: '0 0' }}>
          <Box w={7} h={20} d={7} y={10} /><Box w={9} h={7} d={9} y={22} dark />
        </div>
        <div className={`r3-armR ${mode}`} style={{ position: 'absolute', left: 'calc(50% + 24px)', top: 'calc(50% + 6px)', width: 0, height: 0, transformOrigin: '0 0' }}>
          <Box w={7} h={20} d={7} y={10} /><Box w={9} h={7} d={9} y={22} dark />
        </div>
        {/* neck + head group (swivels) */}
        <Box w={8} h={4} d={8} y={2} dark />
        <div className={`r3-head ${mode}`} style={{ position: 'absolute', inset: 0 }}>
          <Box w={36} h={26} d={26} y={-12} front={eyes} />
          <Box w={3} h={9} d={3} y={-30} dark />
          <Box w={9} h={5} d={9} y={-12} x={-21} dark /><Box w={9} h={5} d={9} y={-12} x={21} dark />
          <span className={working ? 'rb-ant' : failed ? 'rb-spark' : ''} style={{ position: 'absolute', left: 'calc(50% - 4px)', top: 'calc(50% - 44px)', width: 8, height: 8, borderRadius: '50%', background: failed ? '#fb7185' : done ? '#34d399' : working ? '#fde047' : '#94a3b8', boxShadow: working ? '0 0 10px #facc15' : 'none', transform: 'translateZ(0)' }} />
        </div>
        {/* holographic screen while working */}
        {working && (
          <div className="r3-holo" style={{ position: 'absolute', left: 'calc(50% + 22px)', top: 'calc(50% - 38px)', width: 42, height: 30, transform: 'translateZ(26px) rotateY(-32deg)', borderRadius: 5, background: 'rgba(8,47,73,.78)', border: '1px solid #22d3ee', boxShadow: '0 0 12px rgba(34,211,238,.7)', overflow: 'hidden' }}>
            <div className="r3-lines space-y-1 p-1.5">{[...CODE, ...CODE].map((w, i) => <div key={i} className={`h-[3px] rounded ${w} ${i % 3 === 0 ? 'bg-cyan-300' : i % 3 === 1 ? 'bg-emerald-300' : 'bg-sky-400'}`} />)}</div>
          </div>)}
        {/* sparks while hammering */}
        {working && [0, 1, 2, 3].map((i) => <span key={i} className="r3-spark" style={{ left: `calc(50% + ${i % 2 ? 22 : -22}px)`, top: 'calc(50% + 30px)', '--dx': `${(i % 2 ? 1 : -1) * (8 + i * 4)}px`, '--dz': `${(i - 1.5) * 8}px`, animationDelay: `${i * 0.17}s` }} />)}
        {failed && [0, 1, 2].map((i) => <span key={i} className="r3-smoke" style={{ left: `calc(50% - 4px + ${(i - 1) * 6}px)`, top: 'calc(50% - 40px)', animationDelay: `${i * 0.5}s` }} />)}
      </div>
      {idle && <span className="rb-zzz absolute right-1 top-0 text-sm font-bold text-slate-400">z</span>}
      {idle && <span className="rb-zzz absolute right-4 -top-1 text-[10px] font-bold text-slate-300" style={{ animationDelay: '1.2s' }}>z</span>}
      {done && <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 animate-pop place-items-center rounded-full bg-emerald-500 text-white ring-2 ring-white"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg></span>}
    </div>
  );
}

function AgentCard({ a, s, now, running, runEnd }) {
  const st = s?.status || 'waiting';
  const dur = s?.started_at ? (Date.parse(s.finished_at || (running ? new Date(now).toISOString() : runEnd)) - Date.parse(s.started_at)) / 1000 : null;
  const pct = s?.total > 0 ? Math.round((s.current / s.total) * 100) : null;
  return (
    <div className={`relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl p-3 ring-1 transition-all duration-500 ${st === 'running' ? 'bg-white shadow-xl shadow-indigo-500/10 ring-indigo-300' : st === 'done' ? 'bg-emerald-50/60 ring-emerald-200' : st === 'failed' ? 'bg-rose-50 ring-rose-300' : 'bg-slate-50/70 ring-slate-200'}`}>
      {st === 'running' && <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"><span className="rb-sweep absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-indigo-200/40 to-transparent" /></span>}
      <Robot a={a} st={st} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-sm font-bold ${st === 'waiting' ? 'text-slate-400' : 'text-slate-900'}`}>{a.name}</span>
          <span className={`pill ${a.llm ? 'pill-blue' : 'pill-slate'}`}>{a.llm ? 'Gemini' : 'Rules'}</span>
          {s?.tool_calls > 0 && <span className="pill pill-green">🔧 {s.tool_calls}</span>}
        </div>
        <div className={`text-xs ${st === 'running' ? 'mt-1 w-fit max-w-full rounded-xl rounded-tl-sm bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 ring-1 ring-indigo-100' : 'truncate text-slate-500'}`}>
          {st === 'waiting' && 'Sleeping - waits for its turn'}
          {st === 'running' && <>{s.message || a.doing}<Dots /></>}
          {st === 'done' && (s.message || 'Finished')}
          {st === 'failed' && 'Short-circuited - failed'}
        </div>
        {st === 'running' && pct != null && <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-700" style={{ width: `${Math.max(8, pct)}%` }} /></div>}
      </div>
      {dur != null && <span className={`text-xs tabular-nums ${st === 'running' ? 'font-bold text-indigo-600' : 'text-slate-400'}`}>{fmt(dur)}</span>}
    </div>
  );
}

const Flow = ({ on }) => (
  <div className="relative mx-auto h-6 w-0.5 overflow-hidden rounded bg-slate-200 md:h-0.5 md:w-8">
    {on && <span className="absolute inset-0 animate-pulse bg-gradient-to-b from-indigo-400 to-cyan-400 md:bg-gradient-to-r" />}
  </div>
);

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
  const g = (k) => <AgentCard a={BY[k]} s={s.steps[k]} now={now} running={running} runEnd={runEnd} />;
  const on = (k) => s.steps[k]?.status === 'running';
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

      <div className="grid items-center gap-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)_auto_minmax(0,1fr)]">
        <div className="space-y-2">{g('parser')}</div>
        <Flow on={on('parser') || on('eligibility') || on('proofs') || on('summary') || on('annexures') || on('keyFacts')} />
        <div className="space-y-2 rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/30 p-2">
          <div className="text-center text-[10px] font-semibold uppercase tracking-wide text-indigo-500">working in parallel</div>
          {g('eligibility')}{g('proofs')}{g('summary')}{g('annexures')}{g('keyFacts')}
        </div>
        <Flow on={on('compliance') || on('annexureFill')} />
        <div className="space-y-2">{g('compliance')}{g('annexureFill')}{g('qa')}</div>
      </div>

      <Feed events={s.events || []} start={start} />

      <div className="flex gap-2">
        {running && <button className="btn-ghost" disabled={busy} onClick={onStop}>Stop / reset analysis</button>}
        {run.status === 'failed' && <button className="btn" disabled={busy} onClick={onRetry}>Analyze again</button>}
      </div>
    </section>
  );
}
