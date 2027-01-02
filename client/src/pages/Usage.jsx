import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import CountUp from '../components/CountUp';

const nf = new Intl.NumberFormat('en-IN');
const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));
const when = (iso) => new Date(iso).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const NAMES = { eligibility: 'Eligibility Checker', proofs: 'Proof Finder', summary: 'Tender Details Reader', annexures: 'Annexure Reader', keyFacts: 'Tender Extractor', intake: 'Tender intake (form pre-fill)', chat: 'Tender chat', annexureFill: 'Annexure Filler', vaultimport: 'Vault import' };
const DOTS = ['#f97316', '#f59e0b', '#fb7185', '#38bdf8', '#34d399', '#a78bfa', '#94a3b8'];

const inr = (v) => `₹${v >= 100 ? nf.format(Math.round(v)) : v.toFixed(2)}`;
const usdf = (v) => `$${v.toFixed(v < 1 ? 4 : 2)}`;
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
// Rupees are the main figure (when the dollar rate is set), dollars small beside it.
function Money({ usd, p, big = false, plain = false }) {
  if (!p.configured) return <span className="text-slate-400">—</span>;
  if (p.usd_inr > 0) return <>{inr(usd * p.usd_inr)}{!plain && <span className={`ml-1.5 font-medium text-slate-400 ${big ? 'text-sm' : 'text-xs'}`}>{usdf(usd)}</span>}</>;
  return <>{usdf(usd)}</>;
}
const moneyShort = (usd, p) => (p.usd_inr > 0 ? inr(usd * p.usd_inr) : usdf(usd));

const Icon = ({ d }) => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const ICONS = {
  calls: 'M13 2 4 14h7l-1 8 9-12h-7l1-8z',
  tokens: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12 4 7.5',
  time: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
};

function SplitBar({ input, output, className = 'h-2' }) {
  const t = Math.max(1, input + output);
  return (
    <div className={`flex overflow-hidden rounded-full bg-slate-100 ${className}`} title={`input ${nf.format(input)} · output ${nf.format(output)}`}>
      <span className="bg-sky-400" style={{ width: `${(input / t) * 100}%` }} /><span className="bg-orange-500" style={{ width: `${(output / t) * 100}%` }} />
    </div>
  );
}

const dayLabel = (day, compact) => {
  const dt = new Date(`${day}T00:00:00`);
  return compact ? String(dt.getDate()) : `${dt.toLocaleDateString([], { weekday: 'short' })} ${dt.getDate()}`;
};

function DayChart({ rows, metric, p }) {
  if (!rows.length) return <p className="py-10 text-center text-sm text-slate-400">No model calls recorded yet. Run an analysis and the usage will appear here.</p>;
  const max = Math.max(1e-9, ...rows.map((r) => r[metric]));
  const top = rows.reduce((a, r) => (r[metric] > a[metric] ? r : a), rows[0]);
  const many = rows.length > 14;
  const val = (r) => (metric === 'cost' ? moneyShort(r.cost, p) : tok(r.total));
  return (
    <div className="mt-2 overflow-x-auto px-1 pb-1 pt-28">
      <div className="flex h-44 min-w-full items-end gap-1.5 border-b border-slate-200" style={{ minWidth: rows.length * 34 }}>
        {rows.map((r, i) => (
          <div key={r.day} className="group relative flex h-full min-w-[26px] flex-1 flex-col items-center justify-end">
            {/* the tooltip sits just above the bar (not above the whole column), so it always has room */}
            <div className="relative flex w-full flex-col justify-end" style={{ height: `${Math.max(3, (r[metric] / max) * 82)}%` }}>
              <div className={`pointer-events-none absolute bottom-full z-20 mb-6 hidden w-56 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2.5 text-xs text-white shadow-xl group-hover:block ${i === 0 && rows.length > 2 ? 'left-0' : i === rows.length - 1 && rows.length > 2 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>
                <div className="mb-1.5 font-semibold text-orange-200">{new Date(`${r.day}T00:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                <div className="flex justify-between gap-4"><span className="text-slate-400">Calls</span><span>{nf.format(r.calls)}</span></div>
                <div className="flex justify-between gap-4"><span className="text-slate-400">Tokens</span><span>{tok(r.total)}</span></div>
                <div className="flex justify-between gap-4"><span className="text-slate-400">Input / output</span><span>{tok(r.input)} / {tok(r.output)}</span></div>
                {p.configured && <div className="mt-1 flex justify-between gap-4 border-t border-white/15 pt-1 font-semibold"><span className="text-slate-300">Cost</span><span>{moneyShort(r.cost, p)}</span></div>}
              </div>
              {!many && <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-slate-500">{val(r)}</span>}
              <div className={`h-full w-full rounded-t-md transition group-hover:brightness-110 ${r === top ? 'bg-gradient-to-t from-orange-600 to-orange-400' : 'bg-gradient-to-t from-orange-300 to-amber-200'}`} />
            </div>
          </div>))}
      </div>
      <div className="flex gap-1.5" style={{ minWidth: rows.length * 34 }}>
        {rows.map((r) => <div key={r.day} className="min-w-[26px] flex-1 pt-1.5 text-center text-[10px] text-slate-400">{dayLabel(r.day, many)}</div>)}
      </div>
    </div>
  );
}

const AgentName = (a) => NAMES[a] || a || '—';

export default function Usage() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [recent, setRecent] = useState([]);
  const [err, setErr] = useState('');
  const [metric, setMetric] = useState('total');
  const [allRuns, setAllRuns] = useState(false);
  const [allCalls, setAllCalls] = useState(false);
  const load = useCallback(() => {
    api.get('/usage/summary', { params: { days } }).then((r) => setD(r.data)).catch((x) => setErr(errMsg(x)));
    api.get('/usage/recent', { params: { limit: 40 } }).then((r) => setRecent(r.data.calls)).catch(() => {});
  }, [days]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);

  const p = d?.pricing;
  const cards = d && [
    ['Model calls', <CountUp to={d.total.calls} />, `${d.today.calls} today`, 'calls'],
    ['Tokens used', tok(d.total.total), `in ${tok(d.total.input)} · out ${tok(d.total.output)}`, 'tokens'],
    ['Avg response time', d.total.avg_ms == null ? '—' : `${Math.round(d.total.avg_ms / 100) / 10}s`, `${d.total.failed} failed call(s)`, 'time'],
  ];
  const perRun = d && p.configured && d.linked.runs > 0 ? d.linked.cost / d.linked.runs : null;
  const shareOf = (r, total) => (p?.configured ? r.cost / Math.max(1e-9, total.cost) : r.total / Math.max(1, total.total));
  const runs = d ? (allRuns ? d.by_run : d.by_run.slice(0, 8)) : [];
  const calls = allCalls ? recent : recent.slice(0, 10);

  return (
    <div className="app-bg min-h-screen sb-pad">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#1c1512] px-7 py-7 text-white shadow-xl shadow-orange-900/10">
          <div aria-hidden className="animate-float pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-orange-500/35 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-sm font-semibold uppercase tracking-widest text-orange-200">AI spend · last {days} days</h1>
              <div className="inline-flex gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
                {[7, 30, 90].map((n) => <button key={n} type="button" className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${days === n ? 'bg-white text-slate-900 shadow' : 'text-slate-200 hover:bg-white/10'}`} onClick={() => setDays(n)}>{n} days</button>)}
              </div>
            </div>

            <div className="mt-5 grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="text-6xl font-extrabold leading-none tracking-tight sm:text-7xl">{d ? (p.configured ? (p.usd_inr > 0 ? inr(d.total.cost * p.usd_inr) : usdf(d.total.cost)) : '—') : '…'}</span>
                  {d && p.configured && p.usd_inr > 0 && <span className="text-lg font-semibold text-slate-400">{usdf(d.total.cost)}</span>}
                </div>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">Total AI cost for this period. Every Gemini call is recorded with its tokens and time.{d?.model && <> Model: <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">{d.model}</code></>}</p>
              </div>

              {d && p.configured && (
                <div className="grid grid-cols-3 gap-3">
                  {[
                    ['Today', <Money usd={d.today.cost} p={p} plain />, `${d.today.calls} calls`],
                    ['Per tender run', perRun == null ? '—' : <Money usd={perRun} p={p} plain />, `${d.linked.runs} runs`],
                    ['Per AI call', d.total.calls ? <Money usd={d.total.cost / d.total.calls} p={p} plain /> : '—', `${nf.format(d.total.calls)} calls`],
                  ].map(([l, v, s]) => (
                    <div key={l} className="rounded-2xl bg-white/[.07] px-4 py-3.5 ring-1 ring-white/10">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-200">{l}</div>
                      <div className="mt-1 text-2xl font-extrabold leading-tight">{v}</div>
                      <div className="mt-0.5 text-xs text-slate-400">{s}</div>
                    </div>))}
                </div>)}
            </div>

            {d && (
              <div className="mt-6">
                <div className="flex h-2 overflow-hidden rounded-full bg-white/10"><span className="bg-sky-400" style={{ width: `${pct(d.total.input, d.total.input + d.total.output)}%` }} /><span className="flex-1 bg-orange-500" /></div>
                <div className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs text-slate-300"><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-sky-400" />Input tokens <b className="text-white">{tok(d.total.input)}</b></span><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-orange-500" />Output + thinking tokens <b className="text-white">{tok(d.total.output)}</b></span></div>
              </div>)}
          </div>
        </div>
        {err && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
        {!d && !err && <div className="skeleton h-40" />}
        {d && (<>
          {!p.configured && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">The cost is not shown because the price is not set. Add these three lines to <code>server/.env</code> and restart the server: <code>GEMINI_PRICE_INPUT_PER_M</code> and <code>GEMINI_PRICE_OUTPUT_PER_M</code> (USD per 1M tokens, from your Google billing page) and <code>USD_INR</code> (the dollar rate, to show rupees). Old calls are re-priced automatically.</p>}

          <section className="grid gap-4 sm:grid-cols-3">
            {cards.map(([l, v, sub, ic], i) => (
              <div key={l} className="card flex animate-fade-up items-center gap-4 p-5" style={{ animationDelay: `${i * 60}ms` }}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-100"><Icon d={ICONS[ic]} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div>
                  <div className="text-2xl font-extrabold tracking-tight">{v}</div>
                  <div className="truncate text-xs text-slate-500">{sub}</div>
                </div>
              </div>))}
          </section>

          <section className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-lg font-bold">Usage per day</h3><p className="text-xs text-slate-400">Hover a bar for details. The darkest bar is the busiest day.</p></div>
              {p.configured && (
                <div className="inline-flex gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
                  {[['total', 'Tokens'], ['cost', 'Cost']].map(([k, l]) => <button key={k} type="button" onClick={() => setMetric(k)} className={`rounded-lg px-3.5 py-1 transition ${metric === k ? 'bg-white text-orange-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{l}</button>)}
                </div>)}
            </div>
            <DayChart rows={d.by_day} metric={p.configured ? metric : 'total'} p={p} />
          </section>

          <section className="card p-6">
            <div className="mb-4 flex items-end justify-between"><h3 className="text-lg font-bold">By agent</h3><span className="text-xs text-slate-400">share of {p.configured ? 'cost' : 'tokens'}</span></div>
            <ul className="divide-y divide-slate-100">
              {d.by_agent.map((r, i) => {
                const sh = shareOf(r, d.total);
                return (
                  <li key={r.agent} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_5rem_6rem_8rem]">
                    <div className="flex min-w-0 items-center gap-2.5"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOTS[i % DOTS.length] }} /><span className="truncate text-sm font-semibold" title={AgentName(r.agent)}>{AgentName(r.agent)}</span></div>
                    <div className="order-last col-span-2 sm:order-none sm:col-span-1">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.max(2, sh * 100)}%`, background: DOTS[i % DOTS.length] }} /></div>
                      <SplitBar input={r.input} output={r.output} className="mt-1 h-1" />
                    </div>
                    <div className="hidden text-right text-xs text-slate-500 sm:block"><div className="font-semibold text-slate-700">{nf.format(r.calls)}</div>calls</div>
                    <div className="hidden text-right text-xs text-slate-500 sm:block"><div className="font-semibold text-slate-700">{tok(r.total)}</div>tokens</div>
                    <div className="text-right"><div className="text-sm font-bold"><Money usd={r.cost} p={p} plain={false} /></div><div className="text-xs text-slate-400">{Math.round(sh * 100)}%</div></div>
                  </li>);
              })}
              {!d.by_agent.length && <li className="py-6 text-center text-sm text-slate-400">No data yet</li>}
            </ul>
            <div className="mt-3 flex gap-4 text-xs text-slate-500"><span><i className="mr-1 inline-block h-1.5 w-3 rounded-full bg-sky-400" />input tokens</span><span><i className="mr-1 inline-block h-1.5 w-3 rounded-full bg-orange-500" />output + thinking tokens</span></div>
          </section>

          <section className="card p-6">
            <div className="mb-4 flex items-end justify-between"><h3 className="text-lg font-bold">By tender run</h3><span className="text-xs text-slate-400">latest {d.by_run.length} runs</span></div>
            <div className="hidden grid-cols-[3rem_minmax(0,1fr)_4rem_5rem_9rem] gap-x-4 px-2 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:grid"><span>Run</span><span>Tender</span><span className="text-right">Calls</span><span className="text-right">Tokens</span><span className="text-right">Cost</span></div>
            <ul className="divide-y divide-slate-100">
              {runs.map((r) => (
                <li key={r.run_id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg px-2 py-2.5 hover:bg-orange-50/40 sm:grid-cols-[3rem_minmax(0,1fr)_4rem_5rem_9rem]">
                  <span className="text-sm font-semibold text-slate-400">#{r.run_id}</span>
                  <div className="min-w-0"><div className="truncate text-sm font-medium" title={r.title || ''}>{r.title || '—'}</div><div className="text-xs text-slate-400">{when(r.last_at)}</div></div>
                  <span className="hidden text-right text-sm text-slate-600 sm:block">{r.calls}</span>
                  <span className="hidden text-right text-sm text-slate-600 sm:block">{tok(r.total)}</span>
                  <div className="text-right text-sm font-bold"><Money usd={r.cost} p={p} /></div>
                </li>))}
              {d.unlinked.calls > 0 && (
                <li className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg bg-slate-50 px-2 py-2.5 sm:grid-cols-[3rem_minmax(0,1fr)_4rem_5rem_9rem]">
                  <span className="text-sm text-slate-300">—</span>
                  <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-600">Not linked to a tender</div><div className="truncate text-xs text-slate-400">form pre-fill, details reading at upload, vault import</div></div>
                  <span className="hidden text-right text-sm text-slate-600 sm:block">{d.unlinked.calls}</span>
                  <span className="hidden text-right text-sm text-slate-600 sm:block">{tok(d.unlinked.total)}</span>
                  <div className="text-right text-sm font-bold"><Money usd={d.unlinked.cost} p={p} /></div>
                </li>)}
              {!d.by_run.length && !d.unlinked.calls && <li className="py-6 text-center text-sm text-slate-400">No runs yet</li>}
            </ul>
            {d.by_run.length > 8 && <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setAllRuns((v) => !v)}>{allRuns ? 'Show fewer' : `Show all ${d.by_run.length} runs`}</button>}
          </section>

          <section className="card p-6">
            <h3 className="mb-3 text-lg font-bold">Recent calls <span className="text-xs font-normal text-slate-400">(live log)</span></h3>
            <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Time</th><th>Agent</th><th className="hidden md:table-cell">Type</th><th>Input</th><th>Output</th><th className="hidden md:table-cell">Time taken</th><th>Cost</th><th>Status</th></tr></thead>
              <tbody>{calls.map((c) => (
                <tr key={c.id}><td className="whitespace-nowrap text-slate-500">{when(c.at)}</td><td>{AgentName(c.agent)}</td>
                  <td className="hidden md:table-cell"><span className={`pill ${c.kind === 'tools' ? 'pill-amber' : 'pill-blue'}`}>{c.kind === 'tools' ? 'tool step' : 'answer'}</span></td>
                  <td>{nf.format(c.input_tokens)}</td><td>{nf.format(c.output_tokens)}</td><td className="hidden md:table-cell">{c.ms != null ? `${(c.ms / 1000).toFixed(1)}s` : '—'}</td>
                  <td className="whitespace-nowrap"><Money usd={c.cost} p={p} /></td>
                  <td>{c.ok ? <span className="pill pill-green">ok</span> : <span className="pill pill-red" title={c.error}>failed</span>}</td></tr>))}
                {!recent.length && <tr><td colSpan={8} className="py-6 text-center text-slate-400">No calls recorded yet</td></tr>}</tbody></table></div>
            {recent.length > 10 && <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setAllCalls((v) => !v)}>{allCalls ? 'Show fewer' : `Show more (${recent.length})`}</button>}
          </section>
        </>)}
      </main>
    </div>
  );
}
