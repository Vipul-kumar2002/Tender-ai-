import { useState } from 'react';

// Pick the first fact whose label (or group) matches one of the patterns. Works for any tender wording.
const pick = (facts, ...res) => { for (const re of res) { const f = facts.find((x) => re.test(`${x.label}`)); if (f) return f; } return null; };

const VERDICT = {
  ELIGIBLE: ['YES, you can bid', 'bg-emerald-50 text-emerald-800 border-emerald-200', '✓'],
  ELIGIBLE_AFTER_DATA: ['NOT YET: add some company data first', 'bg-amber-50 text-amber-800 border-amber-200', '!'],
  NOT_ELIGIBLE: ['NO: a mandatory requirement is not met', 'bg-rose-50 text-rose-800 border-rose-200', '✕'],
  UNKNOWN: ['Eligibility could not be decided', 'bg-slate-50 text-slate-700 border-slate-200', '?'],
};

export default function TenderSummary({ tender, blueprint, eligibility, onOpenEligibility, onOpenFacts }) {
  const [copied, setCopied] = useState(false);
  const facts = (blueprint?.keyFacts || []).filter((f) => !f.struck);
  const s = blueprint?.summary;
  const own = (key) => (s?.[key] ? { value: s[key], source_page: s.pages?.[key] } : null);
  const nums = [
    ['Bid deadline', own('bid_deadline') || pick(facts, /submission.*(date|deadline)|bid.*(deadline|due|end)|last date.*(bid|submi)/i, /deadline|due date/i), 'text-rose-600'],
    ['Pre-bid meeting', own('pre_bid_meeting') || pick(facts, /pre.?bid/i), 'text-slate-900'],
    ['EMD / bid security', own('emd') || pick(facts, /\bemd\b|earnest|bid security/i), 'text-slate-900'],
    ['Estimated value', own('estimated_value') || pick(facts, /estimated|tender value|project cost|contract value/i), 'text-slate-900'],
    ['Bid validity', own('bid_validity') || pick(facts, /bid validity|validity of bid/i, /validity/i), 'text-slate-900'],
    ['Contract period', own('contract_period') || pick(facts, /contract period|empanel.*(period|validity)|duration/i), 'text-slate-900'],
  ].filter(([, f]) => f);
  const v = VERDICT[eligibility?.overall];
  const c = eligibility?.counts;
  if (!s && !nums.length && !v) return null;

  const copy = async () => {
    const lines = [tender?.title, tender?.rfe_number && `Tender no: ${tender.rfe_number}`, s?.buyer && `Buyer: ${s.buyer}`, s?.scope && `\nScope: ${s.scope}`,
      s?.deliverables?.length && `Deliverables:\n${s.deliverables.map((d) => `- ${d}`).join('\n')}`, '',
      ...nums.map(([l, f]) => `${l}: ${f.value}${f.source_page ? ` (p.${f.source_page})` : ''}`),
      v && `\nEligibility: ${v[0]}${c ? ` (${c.ready} match, ${c.missing} need data, ${c.shortfall} not met)` : ''}`].filter((x) => x !== undefined && x !== false && x !== null);
    try { await navigator.clipboard.writeText(lines.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  return (
    <section className="card relative animate-fade-up overflow-hidden p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-bold text-slate-900">Tender at a glance</h3>
        {s?.buyer && <span className="pill pill-slate">{s.buyer}</span>}
        <button className="btn-ghost ml-auto" onClick={copy}>{copied ? 'Copied' : 'Copy summary'}</button>
      </div>

      <div className="grid gap-6 md:grid-cols-5">
        <div className="md:col-span-3">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">What this tender is about</div>
          {s?.scope
            ? <p className="text-[15px] leading-relaxed text-slate-800">{s.scope}</p>
            : <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">The scope summary was not made for this run. Click <b>Re-run analysis</b> to get it.</p>}
          {s?.deliverables?.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {s.deliverables.map((d, i) => <li key={i} className="flex gap-2 text-sm text-slate-700"><span className="mt-0.5 text-indigo-500">●</span>{d}</li>)}
            </ul>)}
        </div>

        {nums.length > 0 && (
          <dl className="grid content-start gap-2 md:col-span-2">
            {nums.map(([label, f, tone]) => (
              <div key={label} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2">
                <dt className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}{f.source_page ? <span className="rounded bg-white px-1.5 text-slate-500">p.{f.source_page}</span> : null}</dt>
                <dd className={`text-sm font-bold leading-snug ${tone}`}>{f.value}</dd>
              </div>))}
            {onOpenFacts && facts.length > 0 && <button className="text-left text-sm font-semibold text-indigo-600 hover:underline" onClick={onOpenFacts}>All {facts.length} key facts →</button>}
          </dl>)}
      </div>

      {v && (
        <button onClick={onOpenEligibility} className={`mt-5 flex w-full flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-left transition hover:shadow ${v[1]}`}>
          <span className="grid h-7 w-7 place-items-center rounded-full bg-white/70 font-extrabold">{v[2]}</span>
          <span className="font-bold">{v[0]}</span>
          {c && <span className="text-sm opacity-80">{c.ready} match · {c.missing} need data · {c.shortfall} not met</span>}
          <span className="ml-auto text-sm font-semibold underline">See what to do →</span>
        </button>)}
    </section>
  );
}
