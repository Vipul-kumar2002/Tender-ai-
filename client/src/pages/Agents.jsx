import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import CountUp from '../components/CountUp';
import GraphView, { useLive } from '../components/GraphView';
import NodeDrawer from '../components/NodeDrawer';
import ToolsTab from '../components/ToolsTab';

const STAGE = { read: 'from-sky-500 to-cyan-500', extract: 'from-indigo-500 to-violet-500', decide: 'from-amber-500 to-orange-500', fill: 'from-emerald-500 to-teal-500', check: 'from-rose-500 to-pink-500' };

function PipelineNode({ a, onClick }) {
  return (
    <button onClick={() => onClick(a.key)} className="group relative w-full min-w-[9rem] rounded-xl bg-white p-3 text-left ring-1 ring-slate-900/5 transition hover:-translate-y-1 hover:shadow-lg">
      <span className={`absolute inset-x-0 top-0 h-1 rounded-t-xl bg-gradient-to-r ${STAGE[a.stage]}`} />
      <div className="flex items-center gap-2">
        <span className={`grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br text-xs font-bold text-white ${STAGE[a.stage]}`}>{a.step}</span>
        <span className="text-sm font-semibold leading-tight">{a.name}</span>
      </div>
      <span className={`pill mt-2 ${a.uses_llm ? 'pill-blue' : 'pill-slate'}`}>{a.uses_llm ? 'Gemini' : 'Rule based'}</span>
      {a.tools.filter((t) => t.enabled).length > 0 && <span className="ml-1.5 text-[11px] font-medium text-emerald-600">🔧 {a.tools.filter((t) => t.enabled).length}</span>}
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
    <div className="card overflow-x-auto p-5">
      <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Pipeline</div>
      <div className="flex items-center gap-3">
        <PipelineNode a={g('parser')} onClick={go} /><Arrow />
        <div className="flex w-full min-w-[9rem] flex-col gap-2 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-2">
          <div className="text-center text-[10px] font-semibold uppercase tracking-wide text-indigo-500">run in parallel</div>
          <PipelineNode a={g('eligibility')} onClick={go} /><PipelineNode a={g('proofs')} onClick={go} /><PipelineNode a={g('summary')} onClick={go} /><PipelineNode a={g('annexures')} onClick={go} /><PipelineNode a={g('keyFacts')} onClick={go} />
        </div>
        <Arrow /><PipelineNode a={g('compliance')} onClick={go} /><Arrow /><PipelineNode a={g('annexureFill')} onClick={go} /><Arrow /><PipelineNode a={g('qa')} onClick={go} />
      </div>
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

  return (
    <section id={`agent-${a.key}`} className="card scroll-mt-24 overflow-hidden" style={{ animationDelay: `${a.step * 0.05}s` }}>
      <div className={`h-1 bg-gradient-to-r ${STAGE[a.stage]}`} />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-base font-extrabold text-white shadow ${STAGE[a.stage]}`}>{a.step}</span>
            <div>
              <h3 className="text-lg font-bold tracking-tight">{a.name}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className={`pill ${a.uses_llm ? 'pill-blue' : 'pill-slate'}`}>{a.uses_llm ? 'Uses Gemini' : 'Rule based'}</span>
                {a.model && <span className="font-mono text-xs text-slate-500">{a.model}</span>}
                {a.customised && <span className="pill pill-amber">Customised</span>}
                {a.last_run && <span className="text-xs text-slate-500">Last run: {a.last_run.status}{a.last_run.seconds != null ? ` in ${a.last_run.seconds}s` : ''}</span>}
              </div>
            </div>
          </div>
          {a.uses_llm && <button className="btn-ghost" onClick={() => setOpen(open ? null : a.key)}>{open ? 'Hide prompt' : canEdit ? 'Edit prompt' : 'View prompt'}</button>}
        </div>

        <p className="text-sm leading-relaxed text-slate-600">{a.role}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><div className="label">Takes in</div><Chips items={a.inputs} tone="bg-slate-50 text-slate-700 ring-slate-200" /></div>
          <div><div className="label">Produces</div><Chips items={a.outputs} tone="bg-indigo-50 text-indigo-700 ring-indigo-200" /></div>
        </div>
        <ToolsPanel a={a} canEdit={canEdit} onChanged={onChanged} />
        {a.notes && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">{a.notes}</p>}

        {a.uses_llm && open && (
          <div className="animate-fade-up space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between"><label className="label !mb-0">System prompt</label>
              <span className={`text-xs tabular-nums ${text.length > 8000 ? 'text-rose-600' : 'text-slate-400'}`}>{text.length} / 8000</span></div>
            <textarea className="input min-h-64 font-mono text-xs leading-relaxed" spellCheck={false} value={text} readOnly={!canEdit} onChange={(e) => setText(e.target.value)} />
            {a.required_placeholders.length > 0 && <p className="text-xs text-slate-500">Keep {a.required_placeholders.map((p) => <code key={p} className="rounded bg-slate-100 px-1">{p}</code>)} in the text. It is replaced with the allowed field list when the agent runs.</p>}
            <details className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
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
          </div>
        )}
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
  const llm = useMemo(() => agents.filter((a) => a.uses_llm).length, [agents]);
  const toolsOn = useMemo(() => agents.reduce((n, a) => n + a.tools.filter((t) => t.enabled).length, 0), [agents]);
  const custom = useMemo(() => agents.filter((a) => a.customised).length, [agents]);

  const openAgent = (key) => { setTab('agents'); setTimeout(() => go(key), 60); };
  const go = (key) => { setOpen(null); document.getElementById(`agent-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const changed = (row) => setData((d) => ({ ...d, agents: d.agents.map((a) => (a.key === row.key ? row : a)) }));

  return (
    <div className="app-bg min-h-screen">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">AI Agents</h2>
          <p className="text-sm text-slate-500">The team of agents that reads a tender, checks compliance and fills the forms. Customise how the AI agents think by editing their prompts.</p>
        </div>
        {err && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
        {!data && !err && <div className="skeleton h-40" />}
        {data && (<>
          <div className="grid gap-4 sm:grid-cols-5">
            {[['Total agents', agents.length, 'from-indigo-500 to-violet-500'], ['Use Gemini', llm, 'from-sky-500 to-cyan-500'], ['Rule based', agents.length - llm, 'from-slate-500 to-slate-400'], ['Tools enabled', toolsOn, 'from-emerald-500 to-teal-500'], ['Customised', custom, 'from-amber-500 to-orange-500']].map(([l, n, g]) => (
              <div key={l} className="card relative overflow-hidden p-5">
                <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${g} opacity-20 blur-xl`} />
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div>
                <div className="mt-1 text-4xl font-extrabold tracking-tight"><CountUp to={n} /></div>
              </div>
            ))}
          </div>
          <div className="inline-flex gap-1 rounded-xl bg-white/70 p-1 ring-1 ring-slate-900/5 backdrop-blur">
            {[['agents', 'Agents & prompts'], ['graph', 'LangGraph'], ['tools', 'Tools']].map(([k, l]) => (
              <button key={k} className={`tab ${tab === k ? 'tab-active' : ''}`} onClick={() => setTab(k)}>{l}</button>))}
          </div>
          {tab === 'agents' && (<>
            <Pipeline agents={agents} go={go} />
            <div className="space-y-5">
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
