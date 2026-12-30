import { useMemo, useState } from 'react';

export const GROUPS = [
  ['dates', 'Dates', 'bg-rose-500'], ['money', 'Money', 'bg-emerald-500'], ['validity', 'Validity', 'bg-sky-500'],
  ['eligibility', 'Eligibility', 'bg-indigo-500'], ['submission', 'Submission', 'bg-amber-500'],
  ['penalties', 'Penalties', 'bg-red-500'], ['contacts', 'Contacts', 'bg-slate-500'], ['other', 'Other', 'bg-slate-400'],
];
const DOT = Object.fromEntries(GROUPS.map(([k, , c]) => [k, c]));
const NAME = Object.fromEntries(GROUPS.map(([k, n]) => [k, n]));

export function Fact({ f, showGroup }) {
  return (
    <li className={`group flex items-start gap-3 rounded-xl border px-3.5 py-2.5 transition hover:shadow-md ${f.important ? 'border-amber-200 bg-gradient-to-r from-amber-50 to-white' : 'border-slate-100 bg-white'}`}>
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[f.group] || 'bg-slate-400'}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {f.important && <span className="text-amber-600">★ must-know</span>}{showGroup && <span>{NAME[f.group]}</span>}<span className="text-slate-500">{f.label}</span>
        </div>
        <div className="text-sm font-semibold leading-snug text-slate-900">{f.value}</div>
        {f.note && <div className="text-xs text-slate-500">{f.note}</div>}
      </div>
      {f.source_page ? <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">p.{f.source_page}</span> : null}
    </li>
  );
}

// Compact "do not miss" strip for the overview.
export function MustKnow({ facts = [], onAll }) {
  const must = facts.filter((f) => f.important && !f.struck);
  if (!must.length) return null;
  return (
    <section className="card relative animate-fade-up overflow-hidden p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-orange-500" />
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-bold">★ Do not miss</h3>
        {onAll && <button className="text-sm font-semibold text-indigo-600 hover:underline" onClick={onAll}>All {facts.filter((f) => !f.struck).length} key facts →</button>}
      </div>
      <ul className="grid gap-2 md:grid-cols-2">{must.slice(0, 6).map((f, i) => <Fact key={i} f={f} showGroup />)}</ul>
    </section>
  );
}

// Full list with group filter + search.
export function KeyFactsTab({ facts = [] }) {
  const [g, setG] = useState('all');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState(false);
  const live = facts.filter((f) => !f.struck);
  const struck = facts.filter((f) => f.struck);
  const counts = useMemo(() => live.reduce((a, f) => ({ ...a, [f.group]: (a[f.group] || 0) + 1 }), {}), [live]);
  const shown = live.filter((f) => (g === 'all' || f.group === g) && (!q || `${f.label} ${f.value} ${f.note || ''}`.toLowerCase().includes(q.toLowerCase())));
  const copy = async () => {
    const txt = shown.map((f) => `${f.label}: ${f.value}${f.note ? ` (${f.note})` : ''}${f.source_page ? ` [p.${f.source_page}]` : ''}`).join('\n');
    try { await navigator.clipboard.writeText(txt); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };
  return (
    <section className="card animate-fade-up space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <input className="input w-64" placeholder="Search facts (EMD, deadline…)" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn-ghost ml-auto" onClick={copy}>{copied ? 'Copied' : `Copy ${shown.length}`}</button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[['all', 'All', live.length], ...GROUPS.filter(([k]) => counts[k]).map(([k, n]) => [k, n, counts[k]])].map(([k, n, c]) => (
          <button key={k} onClick={() => setG(k)} className={`rounded-full px-3 py-1 text-sm font-medium transition ${g === k ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{n} <span className="opacity-70">{c}</span></button>))}
      </div>
      <ul className="grid gap-2 md:grid-cols-2">{shown.map((f, i) => <Fact key={i} f={f} showGroup={g === 'all'} />)}</ul>
      {!shown.length && <p className="py-6 text-center text-sm text-slate-400">Nothing matches.</p>}
      {struck.length > 0 && (
        <details className="text-sm text-slate-500"><summary className="cursor-pointer">{struck.length} item(s) the tender marks as cancelled / superseded</summary>
          <ul className="mt-2 space-y-1">{struck.map((f, i) => <li key={i} className="line-through">{f.label}: {f.value}</li>)}</ul></details>)}
    </section>
  );
}
