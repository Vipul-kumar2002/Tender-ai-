import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const TONE = {
  GO: 'text-emerald-700 bg-emerald-50 ring-emerald-200',
  CONDITIONAL: 'text-amber-700 bg-amber-50 ring-amber-200',
  NO_GO: 'text-rose-700 bg-rose-50 ring-rose-200',
  UNKNOWN: 'text-slate-600 bg-slate-50 ring-slate-200',
};
const LABEL = { GO: 'ELIGIBLE', CONDITIONAL: 'ELIGIBLE AFTER ADDING DATA', NO_GO: 'NOT ELIGIBLE', UNKNOWN: 'NO RULES' };
const TIER = { 1: 'Enterprise', 2: 'Medium', 3: 'Small' };
const LINES = [['sl1', 'service_line_1_category', 'Service Line 1 (Website)'], ['sl2', 'service_line_2_category', 'Service Line 2 (Mobile App)']];

// Tells the user which category (tier) of each service line the bidding company qualifies for.
export default function CategoryFit({ tenderId, runId, companyId, selected, onChanged, runStatus }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    setData(null); setErr('');
    api.get(`/tenders/${tenderId}/categories`).then((r) => setData(r.data)).catch((x) => setErr(x.response?.data?.error || x.message));
  }, [tenderId, runId, companyId, selected?.service_line_1_category, selected?.service_line_2_category]);
  if (err) return null;
  if (!data) return <div className="skeleton h-40" />;

  const use = async (field, category, title) => {
    setBusy(field + (category || 'clear')); setErr(''); setNote('');
    try {
      await api.patch(`/tenders/${tenderId}/category`, { [field]: category });
      await onChanged?.();
      setNote(category ? `${title}: ${category} selected. The eligibility answer above now counts only this category's criteria.` : `${title}: selection removed. The answer above now uses the best-fit category again.`);
    } catch (x) { setErr(x.response?.data?.error || x.message); } finally { setBusy(''); }
  };

  return (
    <section className="card animate-fade-up p-5">
      <h3 className="text-base font-bold text-slate-800">Which category can this company bid in?</h3>
      <p className="mb-3 text-sm text-slate-500">Each category is checked against its own criteria. Pick one to see the answer for it; click Remove to un-pick.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {LINES.map(([key, field, title]) => (
          <div key={key} className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</span>
              {selected?.[field] ? <button className="text-xs font-semibold text-rose-600 hover:underline" disabled={!!busy} onClick={() => use(field, null, title)}>✕ Clear selection</button> : <span className="text-xs text-slate-400">none selected</span>}
            </div>
            <div className="space-y-2">
              {data[key].map((c) => {
                const n = Number(c.category.slice(-1));
                const isBest = data.best[key] === c.category;
                const isCur = selected?.[field] === c.category;
                return (
                  <div key={c.category} className={`rounded-lg p-2.5 ring-1 ring-inset ${isCur ? 'bg-indigo-50 ring-indigo-300' : 'ring-slate-200'}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-800">{isBest && <span title="Best fit">⭐ </span>}Category {n} <span className="font-normal text-slate-500">({TIER[n]})</span></span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${TONE[c.verdict] || TONE.UNKNOWN}`}>{LABEL[c.verdict] || c.verdict}</span>
                                            <span className="ml-auto">
                        {isCur ? <button className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-600" disabled={!!busy} title="Click to remove this selection" onClick={() => use(field, null, title)}>✓ Selected · Remove</button>
                          : <button className="btn-ghost" disabled={!!busy} onClick={() => use(field, c.category, title)}>{busy === field + c.category ? '…' : `Use Category ${n}`}</button>}
                      </span>
                    </div>
                    {c.reasons?.[0] && <div className="mt-1 text-xs text-slate-600">{c.reasons[0]}</div>}
                  </div>);
              })}
            </div>
          </div>))}
      </div>
      {note && <p className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-800">✓ {note}</p>}
      {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
      {runStatus === 'done' && <p className="mt-3 text-xs text-amber-700">This analysis is already complete: press Re-run analysis so the filled annexures follow the new category.</p>}
      {runStatus === 'checkpoint' && <p className="mt-3 text-xs text-slate-500">No re-run needed: the annexures will be filled for this category when you press Continue.</p>}
    </section>
  );
}
