import { useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';

const EXAMPLE = { lakhs_converter: 'Rs. 5 crore', search_tender_pdf: 'turnover', vault_lookup: 'GST number' };
const ago = (iso) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : `${Math.round(s / 3600)}h ago`; };

function Tool({ t, canTry }) {
  const [input, setInput] = useState(EXAMPLE[t.key] || '');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setRes(null);
    try { const { data } = await api.post(`/agents/tools/${t.key}/try`, { input }); setRes({ ok: true, ...data }); }
    catch (x) { setRes({ ok: false, output: errMsg(x) }); } finally { setBusy(false); }
  };
  const props = Object.entries(t.schema?.properties || {});
  return (
    <section className="card space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white">🔧</span>
        <h3 className="text-base font-bold">{t.name}</h3><code className="rounded bg-slate-100 px-1.5 text-[11px] text-slate-500">{t.key}</code>
        <span className="pill pill-slate">LangChain tool</span>
        {t.last_run_calls > 0 && <span className="pill pill-blue">{t.last_run_calls} call(s) in last run</span>}
      </div>
      <p className="text-sm text-slate-600">{t.description}</p>
      <div className="grid gap-3 md:grid-cols-2">
        <div><div className="label">Input schema</div>
          <ul className="rounded-lg bg-slate-50 p-3 text-xs">{props.map(([k, v]) => <li key={k}><code className="font-semibold text-indigo-700">{k}</code>: {v.type} <span className="text-slate-500">— {v.description}</span></li>)}</ul></div>
        <div><div className="label">Used by</div>
          <div className="flex flex-wrap gap-1.5">{t.used_by.map((a) => <span key={a.key} className={`pill ${a.enabled ? 'pill-green' : 'pill-slate'}`}>{a.name}{a.enabled ? ' · on' : ' · off'}</span>)}</div></div>
      </div>
      {canTry && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <div className="label !mb-0">Try it (no AI call)</div>
          <div className="flex gap-2"><input className="input" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && input && run()} /><button className="btn" disabled={busy || !input} onClick={run}>{busy ? 'Running…' : 'Run'}</button></div>
          {res && <pre className={`animate-pop overflow-x-auto whitespace-pre-wrap rounded-lg p-3 text-xs ${res.ok ? 'bg-slate-900 text-emerald-300' : 'bg-rose-50 text-rose-700'}`}>{res.output}{res.ok ? `\n— ${res.ms} ms` : ''}</pre>}
        </div>)}
    </section>
  );
}

export default function ToolsTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/agents/tools').then((r) => setD(r.data)).catch((x) => setErr(errMsg(x))); }, []);
  if (err) return <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>;
  if (!d) return <div className="skeleton h-40" />;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">{d.tools.map((t) => <Tool key={t.key} t={t} canTry={d.can_try} />)}</div>
      <section className="card p-5">
        <h3 className="mb-3 text-base font-bold">Recent tool calls <span className="text-xs font-normal text-slate-500">(latest run)</span></h3>
        {d.recent_calls.length ? (
          <ul className="divide-y divide-slate-100 text-sm">{d.recent_calls.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 py-2"><span className="pill pill-slate">{c.agent}</span><code className="font-semibold text-indigo-700">{c.tool}</code>
              <code className="min-w-0 flex-1 truncate text-xs text-slate-500">{c.args}</code><span className="text-xs text-slate-400">{ago(c.at)}</span></li>))}</ul>
        ) : <p className="text-sm text-slate-400">No tool calls yet. Switch a tool on for an agent and run an analysis.</p>}
      </section>
    </div>
  );
}
