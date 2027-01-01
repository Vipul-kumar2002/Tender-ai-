import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import CountUp from '../components/CountUp';
import GraphView, { useLive } from '../components/GraphView';
import NodeDrawer from '../components/NodeDrawer';
import ToolsTab from '../components/ToolsTab';

const STAGE = { read: 'from-sky-500 to-cyan-500', extract: 'from-indigo-500 to-violet-500', decide: 'from-amber-500 to-orange-500', fill: 'from-emerald-500 to-teal-500', check: 'from-rose-500 to-pink-500', intake: 'from-fuchsia-500 to-pink-500' };

function PipelineNode({ a, onClick }) {
  return (
    <button onClick={() => onClick(a.key)} className="group relative w-full min-w-[9rem] rounded-xl bg-white p-3 text-left ring-1 ring-slate-900/5 transition hover:-translate-y-1 hover:shadow-lg">
      <span className={`absolute inset-x-0 top-0 h-1 rounded-t-xl bg-gradient-to-r ${STAGE[a.stage]}`} />
      <div className="flex items-center gap-2">
        <span className={`grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br text-xs font-bold text-white ${STAGE[a.stage]}`}>{a.step}</span>
        <span className="text-sm font-semibold leading-tight">{a.name}</span>
      </div>
    </button>
  );
}

const Arrow = () => (
  <svg className="hidden shrink-0 text-indigo-300 md:block" width="28" height="14" viewBox="0 0 28 14" fill="none"><path d="M0 7h24m0 0-5-5m5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 4"><animate attributeName="stroke-dashoffset" from="16" to="0" dur="1s" repeatCount="indefinite" /></path></svg>
);

function Pipeline({ agents, go }) {
  const g = (k) => agents.find((a) => a.key === k);
  if (agents.length < 9) return null;
  return (
    <div className="card overflow-x-auto p-6">
      <div className="mb-4 flex items-center gap-2"><h2 className="text-base font-bold text-slate-900">How a run flows</h2><span className="text-xs text-slate-400">click a step to jump to it</span></div>
      <div className="flex items-center gap-3">
        <PipelineNode a={g('parser')} onClick={go} /><Arrow />
        <div className="flex w-full min-w-[9rem] flex-col gap-2 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-2">
          <div className="text-center text-[10px] font-semibold uppercase tracking-wide text-indigo-500">run in parallel</div>
          <PipelineNode a={g('eligibility')} onClick={go} /><PipelineNode a={g('proofs')} onClick={go} /><PipelineNode a={g('annexures')} onClick={go} /><PipelineNode a={g('keyFacts')} onClick={go} />
        </div>
        <Arrow /><PipelineNode a={g('compliance')} onClick={go} /><Arrow /><PipelineNode a={g('annexureFill')} onClick={go} /><Arrow /><PipelineNode a={g('qa')} onClick={go} />
      </div>
      <p className="mt-3 text-xs text-slate-500">Not in this run: <b>Tender Details Reader</b> reads the overview when the PDF is chosen on the New tender form (see its card below).</p>
    </div>
  );
}

function Chips({ items, tone }) {
  return <div className="flex flex-wrap gap-1.5">{items.map((x) => <span key={x} className={`rounded-md px-2 py-0.5 text-xs ring-1 ring-inset ${tone}`}>{x}</span>)}</div>;
}

function Toggle({ on, disabled, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-gradient-to-r from-indigo-500 to-violet-500' : 'bg-slate-300'}`}>
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

function ToolsPanel({ a, canEdit, onChanged }) {
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');
  const flip = async (t, on) => {
    setBusy(t.key); setErr('');
    try { const { data } = await api.put(`/agents/${a.key}/tools`, { tools: { [t.key]: on } }); onChanged(data); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(null); }
  };
  if (!a.tools.length && !a.builtin.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2"><span className="label !mb-0">Tools</span>
        {a.tool_calls > 0 && <span className="pill pill-blue">{a.tool_calls} call(s) in last run</span>}</div>
      {a.tools.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
          {a.tools.map((t) => (
            <li key={t.key} className="flex items-center gap-4 px-4 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600" aria-hidden>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.6-.6-2.1z" /></svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">{t.name}</span><code className="rounded bg-slate-100 px-1.5 text-[11px] text-slate-500">{t.key}</code>
                  <span className="pill pill-slate">LangChain tool</span></div>
                <p className="text-xs leading-relaxed text-slate-500">{t.description}</p>
              </div>
              <Toggle on={t.enabled} disabled={!canEdit || busy === t.key} onChange={(v) => flip(t, v)} />
            </li>
          ))}
        </ul>
      )}
      {a.tools.some((t) => t.enabled) && <p className="text-xs text-amber-700">When a tool is on, Gemini may call it before answering. This can add one AI call per step.</p>}
      {a.builtin.length > 0 && <div><div className="label">Built in (code, always on)</div><Chips items={a.builtin} tone="bg-emerald-50 text-emerald-700 ring-emerald-200" /></div>}
      {err && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      {!canEdit && a.tools.length > 0 && <p className="text-xs text-slate-500">Only administrators can switch tools.</p>}
    </div>
  );
}

function AgentCard({ a, canEdit, safety, onChanged, open, setOpen }) {
  const [text, setText] = useState(a.prompt || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { setText(a.prompt || ''); }, [a.prompt]);
  const dirty = a.uses_llm && text !== a.prompt;

  const act = async (fn, okMsg) => {
    setBusy(true); setMsg(null);
    try { const { data } = await fn(); onChanged(data); setMsg({ ok: true, t: okMsg }); setTimeout(() => setMsg(null), 3000); }
    catch (x) { setMsg({ ok: false, t: errMsg(x) }); } finally { setBusy(false); }
  };
  const save = () => act(() => api.put(`/agents/${a.key}`, { prompt: text }), 'Saved. The next analysis will use this prompt.');
  const reset = () => { if (window.confirm('Reset this agent to its default prompt?')) act(() => api.post(`/agents/${a.key}/reset`), 'Restored the default prompt.'); };

  const expanded = open; // "Tools & prompt" section
  const hasMore = a.uses_llm || a.tools.length > 0 || a.builtin.length > 0 || !!a.notes;
  return (
    <section id={`agent-${a.key}`} className="group/card relative scroll-mt-24 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-900/5 transition duration-300 hover:shadow-xl hover:shadow-orange-900/10" style={{ boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 10px 28px -18px rgba(15,23,42,.2)' }}>
      <div className={`h-1.5 bg-gradient-to-r ${STAGE[a.stage]}`} />
      <div className="p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-xl font-extrabold text-white shadow-lg transition duration-300 group-hover/card:-rotate-3 group-hover/card:scale-105 ${STAGE[a.stage]}`}>{a.step}</span>
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-extrabold tracking-tight text-slate-900">{a.name}</h3>
              {a.customised && <span className="pill pill-amber">Customised</span>}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{a.role}</p>
            {a.last_run && <p className="mt-1.5 text-xs text-slate-400">Last run: {a.last_run.status}{a.last_run.seconds != null ? ` in ${a.last_run.seconds}s` : ''}</p>}
          </div>
          {hasMore && (
            <button type="button" aria-expanded={!!expanded} className={`btn-ghost shrink-0 ${expanded ? '!border-orange-300 !bg-orange-50 !text-orange-700' : ''}`} onClick={() => setOpen(expanded ? null : a.key)}>
              {a.uses_llm ? (canEdit ? 'Tools & prompt' : 'View prompt') : 'Details'}
              <svg className={`h-4 w-4 transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19 9l-7 7-7-7" /></svg>
            </button>)}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-3.5"><div className="label">Takes in</div><Chips items={a.inputs} tone="bg-white text-slate-700 ring-slate-200" /></div>
          <div className="rounded-2xl bg-orange-50/60 p-3.5"><div className="label">Produces</div><Chips items={a.outputs} tone="bg-white text-orange-700 ring-orange-200" /></div>
        </div>

        {expanded && (
          <div className="animate-fade-up mt-5 space-y-5 border-t border-slate-100 pt-5">
            <ToolsPanel a={a} canEdit={canEdit} onChanged={onChanged} />
            {a.notes && <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">{a.notes}</p>}
            {a.uses_llm && (
              <div className="space-y-3">
                <div className="flex items-center justify-between"><label className="label !mb-0">System prompt</label>
                  <span className={`text-xs tabular-nums ${text.length > 8000 ? 'text-rose-600' : 'text-slate-400'}`}>{text.length} / 8000</span></div>
                <textarea className="input min-h-64 font-mono text-xs leading-relaxed" spellCheck={false} value={text} readOnly={!canEdit} onChange={(e) => setText(e.target.value)} />
                {a.required_placeholders.length > 0 && <p className="text-xs text-slate-500">Keep {a.required_placeholders.map((p) => <code key={p} className="rounded bg-slate-100 px-1">{p}</code>)} in the text. It is replaced with the allowed field list when the agent runs.</p>}
                <details className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  <summary className="cursor-pointer font-medium text-slate-600">Locked safety rules (always added, cannot be edited)</summary>
                  <p className="mt-2 leading-relaxed">{safety}</p>
                </details>
                <p className="text-xs text-amber-700">The answer format is enforced by the system, so a prompt change cannot break the output structure. It can only change the quality of what is extracted. Changes apply to the next analysis.</p>
                {msg && <p className={`animate-pop rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{msg.t}</p>}
                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button className="btn" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save prompt'}</button>
                    <button className="btn-ghost" disabled={busy || !a.customised} onClick={reset}>Reset to default</button>
                    {dirty && <button className="btn-ghost" onClick={() => setText(a.prompt)}>Discard changes</button>}
                    {dirty && <span className="text-xs font-medium text-amber-600">Unsaved changes</span>}
                  </div>
                ) : <p className="text-xs text-slate-500">Only administrators can edit prompts.</p>}
              </div>)}
          </div>)}
      </div>
    </section>
  );
}

export default function Agents() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState(() => { const t = new URLSearchParams(window.location.search).get('tab'); return ['agents', 'graph', 'tools'].includes(t) ? t : 'agents'; });
  const [picked, setPicked] = useState(null);
  const [graph, setGraph] = useState(null);
  const live = useLive(tab === 'graph');
  useEffect(() => { if (tab === 'graph' && !graph) api.get('/agents/graph').then((r) => setGraph(r.data)).catch(() => {}); }, [tab, graph]);

  const load = useCallback(() => api.get('/agents').then((r) => setData(r.data)).catch((x) => setErr(errMsg(x))), []);
  useEffect(() => { load(); }, [load]);

  const agents = data?.agents || [];
  const toolsOn = useMemo(() => agents.reduce((n, a) => n + a.tools.filter((t) => t.enabled).length, 0), [agents]);
  const custom = useMemo(() => agents.filter((a) => a.customised).length, [agents]);

  const openAgent = (key) => { setTab('agents'); setTimeout(() => go(key), 60); };
  const go = (key) => { setOpen(null); document.getElementById(`agent-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const changed = (row) => setData((d) => ({ ...d, agents: d.agents.map((a) => (a.key === row.key ? row : a)) }));

  return (
    <div className="app-bg min-h-screen sb-pad">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#1c1512] px-7 py-7 text-white shadow-xl shadow-orange-900/10">
          <div aria-hidden className="animate-float pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-orange-500/35 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
          <div className="relative flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-xl">
              <h1 className="text-3xl font-extrabold tracking-tight">AI Agents</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">The team that reads a tender, checks compliance and fills the forms. See what each agent does, switch its tools and tune how it thinks.</p>
            </div>
            {data && (
              <div className="flex flex-wrap gap-3">
                {[['Agents', agents.length], ['Tools on', toolsOn], ['Customised', custom]].map(([l, n]) => (
                  <div key={l} className="min-w-[5.5rem] rounded-2xl bg-white/10 px-4 py-2.5 text-center ring-1 ring-white/15 backdrop-blur"><div className="text-2xl font-extrabold"><CountUp to={n} /></div><div className="text-[11px] font-semibold uppercase tracking-wider text-orange-200">{l}</div></div>))}
              </div>)}
          </div>
        </div>
        {err && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
        {!data && !err && <div className="skeleton h-40" />}
        {data && (<>
          <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 ring-1 ring-slate-900/5" style={{ boxShadow: '0 1px 2px rgba(15,23,42,.04)' }}>
            {[['agents', 'Agents & prompts'], ['graph', 'LangGraph'], ['tools', 'Tools']].map(([k, l]) => (
              <button key={k} type="button" className={`whitespace-nowrap rounded-xl px-5 py-2 text-sm font-semibold transition ${tab === k ? 'text-white shadow-md shadow-orange-500/30' : 'text-slate-600 hover:bg-slate-100'}`} style={tab === k ? { backgroundImage: 'linear-gradient(135deg,#ea580c,#f59e0b)' } : undefined} onClick={() => setTab(k)}>{l}</button>))}
          </div>
          {tab === 'agents' && (<>
            <Pipeline agents={agents} go={go} />
            <div className="space-y-5">
              <h2 className="text-base font-bold text-slate-900">All agents <span className="font-normal text-slate-400">· {agents.length}</span></h2>
              {agents.map((a) => (
                <AgentCard key={a.key} a={a} canEdit={data.can_edit} safety={data.safety_text} onChanged={changed} open={open === a.key} setOpen={setOpen} />
              ))}
            </div>
          </>)}
          {tab === 'graph' && (<>
            <GraphView onPick={setPicked} picked={picked} />
            <NodeDrawer node={graph?.nodes.find((n) => n.id === picked)} state={live?.summary?.steps?.[graph?.nodes.find((n) => n.id === picked)?.agent]} onClose={() => setPicked(null)} onOpenAgent={openAgent} />
            {graph && <div className="card p-5"><div className="label">Shared graph state (channels)</div><div className="flex flex-wrap gap-1.5">{graph.state.map((k) => <code key={k} className="rounded-md bg-slate-50 px-2 py-0.5 text-xs text-slate-700 ring-1 ring-inset ring-slate-200">{k}</code>)}</div></div>}
          </>)}
          {tab === 'tools' && <ToolsTab />}
        </>)}
      </main>
    </div>
  );
}
