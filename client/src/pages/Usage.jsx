import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import CountUp from '../components/CountUp';

const nf = new Intl.NumberFormat('en-IN');
const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));
const when = (iso) => new Date(iso).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const NAMES = { eligibility: 'Eligibility Checker', proofs: 'Proof Finder', summary: 'Tender Details Reader', annexures: 'Annexure Reader', keyFacts: 'Tender Extractor', intake: 'Tender intake (form pre-fill)', chat: 'Tender chat', annexureFill: 'Annexure Filler' };

function Money({ usd, p }) {
  if (!p.configured) return <span className="text-slate-400">—</span>;
  return <>{`$${usd.toFixed(usd < 1 ? 4 : 2)}`}{p.usd_inr > 0 && <span className="ml-1 text-xs text-slate-500">(₹{(usd * p.usd_inr).toFixed(2)})</span>}</>;
}

function Bars({ rows, metric }) {
  const max = Math.max(1, ...rows.map((r) => r[metric]));
  if (!rows.length) return <p className="py-10 text-center text-sm text-slate-400">No model calls recorded yet. Run an analysis and the usage will appear here.</p>;
  return (
    <div className="flex h-48 items-end gap-1.5 overflow-x-auto pt-4">
      {rows.map((r, i) => (
        <div key={r.day} className="group relative flex h-full min-w-[26px] flex-1 flex-col justify-end">
          <div className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block">
            {r.day}: {nf.format(r.calls)} calls · {tok(r.total)} tokens
          </div>
          <div className="w-full origin-bottom animate-fade-up rounded-t-md bg-gradient-to-t from-indigo-500 to-violet-400 transition group-hover:brightness-110" style={{ height: `${Math.max(3, (r[metric] / max) * 100)}%`, animationDelay: `${i * 25}ms` }} />
          <div className="mt-1 text-center text-[10px] text-slate-400">{r.day.slice(8)}</div>
        </div>))}
    </div>
  );
}

function Split({ r }) {
  const t = Math.max(1, r.input + r.output);
  return <div className="flex h-2 w-28 overflow-hidden rounded-full bg-slate-100" title={`input ${nf.format(r.input)} · output ${nf.format(r.output)}`}><span className="bg-sky-400" style={{ width: `${(r.input / t) * 100}%` }} /><span className="bg-violet-500" style={{ width: `${(r.output / t) * 100}%` }} /></div>;
}

export default function Usage() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [recent, setRecent] = useState([]);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    api.get('/usage/summary', { params: { days } }).then((r) => setD(r.data)).catch((x) => setErr(errMsg(x)));
    api.get('/usage/recent', { params: { limit: 40 } }).then((r) => setRecent(r.data.calls)).catch(() => {});
  }, [days]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);

  const p = d?.pricing;
  const cards = d && [
    ['Model calls', d.total.calls, `${d.today.calls} today`, 'from-indigo-500 to-violet-500'],
    ['Tokens used', d.total.total, `in ${tok(d.total.input)} · out ${tok(d.total.output)}`, 'from-sky-500 to-cyan-500', true],
    ['Estimated cost', null, p.configured ? `today ${p.configured ? '$' + d.today.cost.toFixed(4) : ''}` : 'set price in .env', 'from-emerald-500 to-teal-500'],
    ['Avg response time', d.total.avg_ms == null ? null : Math.round(d.total.avg_ms / 100) / 10, `${d.total.failed} failed call(s)`, 'from-amber-500 to-orange-500'],
  ];

  return (
    <div className="app-bg min-h-screen lg:pl-64">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-2xl font-extrabold tracking-tight">AI Usage &amp; Cost</h2>
            <p className="text-sm text-slate-500">Every Gemini call is recorded: tokens, time and cost. Model: <code className="rounded bg-slate-100 px-1.5">{d?.model || '…'}</code></p></div>
          <div className="inline-flex gap-1 rounded-xl bg-white/70 p-1 ring-1 ring-slate-900/5">
            {[7, 30, 90].map((n) => <button key={n} className={`tab ${days === n ? 'tab-active' : ''}`} onClick={() => setDays(n)}>{n} days</button>)}
          </div>
        </div>
        {err && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
        {!d && !err && <div className="skeleton h-40" />}
        {d && (<>
          {!p.configured && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Cost is not shown because the price is not set. Tokens are recorded already. Add <code>GEMINI_PRICE_INPUT_PER_M</code> and <code>GEMINI_PRICE_OUTPUT_PER_M</code> (USD per 1M tokens, from your Gemini plan) to <code>server/.env</code> and restart the server. Old calls are re-priced automatically. Optional: <code>USD_INR</code> to also show rupees.</p>}
          <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {cards.map(([l, n, sub, g, isTok], i) => (
              <div key={l} className="card relative animate-fade-up overflow-hidden p-5" style={{ animationDelay: `${i * 60}ms` }}>
                <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${g} opacity-20 blur-xl`} />
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div>
                <div className="mt-1 text-3xl font-extrabold tracking-tight">
                  {l === 'Estimated cost' ? <Money usd={d.total.cost} p={p} /> : l === 'Avg response time' ? (n == null ? '—' : `${n}s`) : isTok ? tok(n) : <CountUp to={n} />}
                </div>
                <div className="text-xs text-slate-500">{sub}</div>
              </div>))}
          </section>

          <section className="card p-6">
            <div className="flex items-center justify-between"><h3 className="text-lg font-bold">Tokens per day</h3><span className="text-xs text-slate-400">hover a bar for details</span></div>
            <Bars rows={d.by_day} metric="total" />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-6">
              <h3 className="mb-3 text-lg font-bold">By agent</h3>
              <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Agent</th><th>Calls</th><th>Tokens</th><th>In / out</th><th>Cost</th></tr></thead>
                <tbody>{d.by_agent.map((r) => <tr key={r.agent}><td className="font-medium">{NAMES[r.agent] || r.agent}</td><td>{nf.format(r.calls)}</td><td>{tok(r.total)}</td><td><Split r={r} /></td><td><Money usd={r.cost} p={p} /></td></tr>)}
                  {!d.by_agent.length && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No data yet</td></tr>}</tbody></table></div>
              <div className="mt-3 flex gap-4 text-xs text-slate-500"><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400" />input tokens</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-violet-500" />output + thinking tokens</span></div>
            </section>
            <section className="card p-6">
              <h3 className="mb-3 text-lg font-bold">By tender run</h3>
              <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Run</th><th>Tender</th><th>Calls</th><th>Tokens</th><th>Cost</th></tr></thead>
                <tbody>{d.by_run.map((r) => <tr key={r.run_id}><td className="text-slate-500">#{r.run_id}</td><td>{r.title || '—'}<div className="text-xs text-slate-400">{when(r.last_at)}</div></td><td>{r.calls}</td><td>{tok(r.total)}</td><td><Money usd={r.cost} p={p} /></td></tr>)}
                  {!d.by_run.length && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No runs yet</td></tr>}</tbody></table></div>
            </section>
          </div>

          <section className="card p-6">
            <h3 className="mb-3 text-lg font-bold">Recent calls <span className="text-xs font-normal text-slate-400">(live log)</span></h3>
            <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Time</th><th>Agent</th><th>Type</th><th>Input</th><th>Output</th><th>Time taken</th><th>Cost</th><th>Status</th></tr></thead>
              <tbody>{recent.map((c) => (
                <tr key={c.id}><td className="whitespace-nowrap text-slate-500">{when(c.at)}</td><td>{NAMES[c.agent] || c.agent || '—'}</td>
                  <td><span className={`pill ${c.kind === 'tools' ? 'pill-amber' : 'pill-blue'}`}>{c.kind === 'tools' ? 'tool step' : 'answer'}</span></td>
                  <td>{nf.format(c.input_tokens)}</td><td>{nf.format(c.output_tokens)}</td><td>{c.ms != null ? `${(c.ms / 1000).toFixed(1)}s` : '—'}</td>
                  <td><Money usd={c.cost} p={p} /></td>
                  <td>{c.ok ? <span className="pill pill-green">ok</span> : <span className="pill pill-red" title={c.error}>failed</span>}</td></tr>))}
                {!recent.length && <tr><td colSpan={8} className="py-6 text-center text-slate-400">No calls recorded yet</td></tr>}</tbody></table></div>
          </section>
        </>)}
      </main>
    </div>
  );
}
