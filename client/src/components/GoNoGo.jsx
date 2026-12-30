import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const V = {
  GO: ['GO', 'from-emerald-500 to-teal-500', 'text-emerald-700 bg-emerald-50 ring-emerald-200', 'Meets the eligibility criteria'],
  CONDITIONAL: ['CONDITIONAL', 'from-amber-500 to-orange-500', 'text-amber-700 bg-amber-50 ring-amber-200', 'Can bid after adding the missing data / proof'],
  NO_GO: ['NO-GO', 'from-rose-500 to-red-600', 'text-rose-700 bg-rose-50 ring-rose-200', 'Does not meet a pre-qualification criterion'],
  UNKNOWN: ['UNKNOWN', 'from-slate-400 to-slate-500', 'text-slate-600 bg-slate-50 ring-slate-200', 'No eligibility criteria were found'],
};

// Go / No-Go verdict for the bidding company + ranking of every company (plain rule engine, no AI call).
export default function GoNoGo({ tenderId, runId, companyId, selected, onUse }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setList(null); setErr('');
    api.get(`/tenders/${tenderId}/fit`).then((r) => setList(r.data.companies)).catch((x) => setErr(x.response?.data?.error || x.message));
  }, [tenderId, runId, companyId, selected?.service_line_1_category, selected?.service_line_2_category]);
  if (err) return null;
  if (!list) return <div className="skeleton h-40" />;
  const cur = list.find((c) => c.current) || list[0];
  const [label, grad, tone, sub] = V[cur?.verdict] || V.UNKNOWN;
  return (
    <section className="card animate-fade-up overflow-hidden">
      <div className={`flex flex-wrap items-center gap-4 bg-gradient-to-r ${grad} p-5 text-white`}>
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/20 text-2xl font-black backdrop-blur">{cur.verdict === 'GO' ? '✓' : cur.verdict === 'NO_GO' ? '✕' : cur.verdict === 'CONDITIONAL' ? '!' : '?'}</div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-widest opacity-80">Go / No-Go · {cur.name}</div>
          <div className="text-3xl font-extrabold tracking-tight">{label}</div>
          <div className="text-sm opacity-90">{sub} · {cur.score}% of criteria met</div>
          <div className="mt-0.5 text-xs opacity-80">{[selected?.service_line_1_category && `Website: ${selected.service_line_1_category}`, selected?.service_line_2_category && `Mobile: ${selected.service_line_2_category}`].filter(Boolean).join(' · ') || 'No category selected: every category\'s criteria are counted, so this may be too strict'}</div>
        </div>
        <div className="flex gap-2 text-center text-xs">
          {[['Ready', cur.counts.ready], ['Missing', cur.counts.missing], ['Shortfall', cur.counts.shortfall]].map(([l, n]) => <div key={l} className="rounded-xl bg-white/15 px-3 py-2"><div className="text-xl font-extrabold">{n}</div>{l}</div>)}
        </div>
      </div>
      {cur.reasons.length > 0 && <ul className="space-y-1 border-b border-slate-100 px-5 py-3 text-sm text-slate-700">{cur.reasons.map((r, i) => <li key={i} className="flex gap-2"><span className="text-slate-400">•</span>{r}</li>)}</ul>}
      {list.length > 1 && (
        <div className="p-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Which of your companies fits this tender best</div>
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Company</th><th>Verdict</th><th>Score</th><th>Ready / Missing / Shortfall</th><th /></tr></thead>
            <tbody>{list.map((c, i) => {
              const [l, , t] = V[c.verdict] || V.UNKNOWN;
              return (
                <tr key={c.company_id} className={c.current ? 'bg-indigo-50/50' : ''}>
                  <td className="font-semibold">{i === 0 && c.verdict !== 'NO_GO' && <span className="mr-1" title="Best fit">🏆</span>}{c.name}{c.current && <span className="pill pill-blue ml-2">bidding</span>}</td>
                  <td><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${t}`}>{l}</span></td>
                  <td><div className="flex items-center gap-2"><div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${c.score}%` }} /></div><span className="text-xs tabular-nums text-slate-500">{c.score}%</span></div></td>
                  <td className="text-sm text-slate-600">{c.counts.ready} / {c.counts.missing} / {c.counts.shortfall}</td>
                  <td className="text-right">{!c.current && <button className="btn-ghost" onClick={() => onUse(c.company_id)}>Bid with this</button>}</td>
                </tr>);
            })}</tbody></table></div>
        </div>)}
    </section>
  );
}
