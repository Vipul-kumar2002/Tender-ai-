import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';

const COLORS = { read: '#0ea5e9', extract: '#6366f1', decide: '#f59e0b', fill: '#10b981', check: '#f43f5e' };
const W = 168; const H = 66; const GX = 52; const GY = 24;

// column / row of each node in the layout
const POS = { __start__: [0, 1], parser: [1, 1], extractEligibility: [2, 0], extractProofs: [2, 1], extractAnnexures: [2, 2], extractKeyFacts: [2, 3], complianceCheck: [3, 1], fillAnnexures: [4, 1], qaAudit: [5, 1], __end__: [6, 1] };
const xy = (id) => { const [c, r] = POS[id]; return { x: 20 + c * (W + GX), y: 20 + r * (H + GY) }; };

export function useLive(active) {
  const [live, setLive] = useState(null);
  useEffect(() => {
    if (!active) return undefined;
    let dead = false;
    const tick = () => api.get('/agents/live').then((r) => { if (!dead) setLive(r.data.run); }).catch(() => {});
    tick();
    const t = setInterval(tick, 2500);
    return () => { dead = true; clearInterval(t); };
  }, [active]);
  return live;
}

const fmt = (s) => (s == null ? '' : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

export default function GraphView({ onPick, picked }) {
  const [g, setG] = useState(null);
  const live = useLive(true);
  useEffect(() => { api.get('/agents/graph').then((r) => setG(r.data)); }, []);
  const steps = live?.summary?.steps || {};
  const running = live?.status === 'running';
  const byId = useMemo(() => Object.fromEntries((g?.nodes || []).map((n) => [n.id, n])), [g]);
  if (!g) return <div className="skeleton h-72" />;
  const width = 20 * 2 + 6 * (W + GX) + 36;
  const height = 20 * 2 + 3 * (H + GY) + H;

  const state = (id) => steps[byId[id]?.agent]?.status || 'waiting';
  const secs = (id) => {
    const s = steps[byId[id]?.agent];
    if (!s?.started_at) return null;
    return Math.round(((s.finished_at ? Date.parse(s.finished_at) : Date.now()) - Date.parse(s.started_at)) / 1000);
  };
  const edgePath = ([a, b]) => {
    const A = xy(a); const B = xy(b);
    const ax = A.x + (a === '__start__' ? 36 : W); const ay = A.y + (a === '__start__' ? 18 : H / 2) + (a === '__start__' ? 15 : 0);
    const bx = B.x; const by = B.y + (b === '__end__' ? 33 : H / 2);
    const m = (ax + bx) / 2;
    return `M${ax},${ay} C${m},${ay} ${m},${by} ${bx},${by}`;
  };
  const edgeActive = ([a, b]) => (state(b) === 'running' || (a === '__start__' && running && state('parser') === 'running')) || (state(a) === 'done' && state(b) === 'running');

  return (
    <div className="card overflow-x-auto p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">LangGraph · StateGraph with {g.nodes.length} nodes</div>
        <div className="flex items-center gap-2 text-xs">
          {live ? <span className={`pill ${running ? 'pill-blue pill-live' : live.status === 'done' ? 'pill-green' : 'pill-slate'}`}>Latest run #{live.id}: {live.status}</span> : <span className="pill pill-slate">No runs yet</span>}
          {live && <span className="text-slate-400">Click a node for details</span>}
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="min-w-[1000px] w-full" role="img" aria-label="LangGraph pipeline">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a5b4fc" /></marker>
          <marker id="arrOn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#6366f1" /></marker>
        </defs>
        {g.edges.map((e) => {
          const on = edgeActive(e);
          return <path key={e.join('>')} d={edgePath(e)} fill="none" stroke={on ? '#6366f1' : '#c7d2fe'} strokeWidth={on ? 2.5 : 2} strokeDasharray="6 6" markerEnd={`url(#${on ? 'arrOn' : 'arr'})`}>
            <animate attributeName="stroke-dashoffset" from="24" to="0" dur={on ? '0.6s' : '1.6s'} repeatCount="indefinite" /></path>;
        })}
        {['__start__', '__end__'].map((id) => { const p = xy(id); return (
          <g key={id}><circle cx={p.x + 18} cy={p.y + 33} r="19" fill={id === '__start__' ? '#e0e7ff' : '#d1fae5'} stroke={id === '__start__' ? '#818cf8' : '#34d399'} strokeWidth="2" />
            <text x={p.x + 18} y={p.y + 37} textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">{id === '__start__' ? 'START' : 'END'}</text></g>); })}
        {g.nodes.map((n) => {
          const p = xy(n.id); const st = state(n.id); const c = COLORS[n.stage] || '#6366f1'; const t = secs(n.id);
          const sel = picked === n.id;
          return (
            <g key={n.id} transform={`translate(${p.x},${p.y})`} className="cursor-pointer" onClick={() => onPick(n.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onPick(n.id)}>
              {st === 'running' && <rect x="-5" y="-5" width={W + 10} height={H + 10} rx="18" fill="none" stroke={c} strokeWidth="2" opacity=".5"><animate attributeName="opacity" values=".15;.7;.15" dur="1.4s" repeatCount="indefinite" /></rect>}
              <rect width={W} height={H} rx="14" fill="#fff" stroke={sel ? '#4f46e5' : st === 'done' ? '#34d399' : st === 'running' ? c : '#e2e8f0'} strokeWidth={sel || st !== 'waiting' ? 2.5 : 1.5} />
              <rect width="6" height={H} rx="3" fill={c} />
              <text x="18" y="24" fontSize="12" fontWeight="700" fill="#0f172a">{n.name}</text>
              <text x="18" y="41" fontSize="10.5" fontFamily="ui-monospace,monospace" fill="#64748b">{n.id}</text>
              <text x="18" y="57" fontSize="10" fontWeight="600" fill={n.uses_llm ? '#2563eb' : '#64748b'}>{n.uses_llm ? '● Gemini' : '● Rules'}{n.tools.length ? `  🔧 ${n.tools.length}` : ''}</text>
              <g transform={`translate(${W - 26},${H / 2 - 13})`}>
                {st === 'done' && <><circle cx="13" cy="13" r="12" fill="#10b981" /><path d="M7 13l4 4 8-8" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>}
                {st === 'running' && <circle cx="13" cy="13" r="10" fill="none" stroke={c} strokeWidth="3" strokeDasharray="30 40"><animateTransform attributeName="transform" type="rotate" from="0 13 13" to="360 13 13" dur="0.9s" repeatCount="indefinite" /></circle>}
                {st === 'failed' && <><circle cx="13" cy="13" r="12" fill="#f43f5e" /><path d="M13 7v8m0 3v1" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" /></>}
              </g>
              {t != null && st !== 'waiting' && <text x={W - 14} y={H - 6} textAnchor="end" fontSize="10" fill="#64748b">{fmt(t)}</text>}
            </g>);
        })}
        <text x={xy('extractEligibility').x} y={xy('extractEligibility').y - 6} fontSize="10" fontWeight="700" fill="#6366f1" letterSpacing=".08em">RUN IN PARALLEL (fan-out → join)</text>
      </svg>
    </div>
  );
}
