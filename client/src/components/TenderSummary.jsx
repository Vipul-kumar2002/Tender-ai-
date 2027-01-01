import { useState } from 'react';
import { api, errMsg } from '../lib/api';

// Pick the first fact whose label matches one of the patterns. Works for any tender wording.
const pick = (facts, ...res) => { for (const re of res) { const f = facts.find((x) => re.test(`${x.label}`)); if (f) return f; } return null; };

const VERDICT = {
  ELIGIBLE: ['YES, you can bid', 'bg-emerald-50 text-emerald-800 border-emerald-200', '✓'],
  ELIGIBLE_AFTER_DATA: ['NOT YET: add some company data first', 'bg-amber-50 text-amber-800 border-amber-200', '!'],
  NOT_ELIGIBLE: ['NO: a mandatory requirement is not met', 'bg-rose-50 text-rose-800 border-rose-200', '✕'],
  UNKNOWN: ['Eligibility could not be decided', 'bg-slate-50 text-slate-700 border-slate-200', '?'],
};

// [key, label, core]. core rows always show; the rest show when they have a value (or after "show empty").
const SECTIONS = [
  ['Tender', 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z', [
    ['tender_id', 'Tender ID', true], ['reference_no', 'Reference no.', true], ['tender_type', 'Tender type'], ['participation', 'Who can bid', true], ['category', 'Category'], ['form_of_contract', 'Form of contract']]],
  ['Who and where', 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6', [
    ['buyer', 'Client / buyer', true], ['location', 'Location', true], ['authority_name', 'Inviting authority'], ['authority_address', 'Address']]],
  ['Dates', 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z', [
    ['published_date', 'Published', true], ['clarification_end', 'Queries last date'], ['pre_bid_meeting', 'Pre-bid meeting', true], ['prebid_mode', 'Pre-bid mode'], ['prebid_response', 'Pre-bid reply'],
    ['bid_deadline', 'Last date to submit', true], ['bid_opening_date', 'Bid opening']]],
  ['Money', 'M12 8c-2 0-3 1-3 2s1 2 3 2 3 1 3 2-1 2-3 2m0-10V6m0 12v-2m9-4a9 9 0 11-18 0 9 9 0 0118 0z', [
    ['estimated_value', 'Tender value', true], ['tender_fee', 'Tender fee', true], ['fee_mode', 'Fee paid by'], ['emd', 'EMD', true], ['emd_mode', 'EMD paid by'], ['emd_exemption', 'EMD exemption']]],
  ['Submission and period', 'M5 13l4 4L19 7', [
    ['submission_mode', 'Submission mode', true], ['covers', 'Covers / packets'], ['bid_validity', 'Bid validity'], ['contract_period', 'Work / contract period', true], ['portal_url', 'Portal link', true]]],
];

// Fallbacks from the Key Facts list (after Continue) for fields the summary missed.
const FACT_RE = {
  bid_deadline: [/submission.*(date|deadline)|bid.*(deadline|due|end)|last date.*(bid|submi)/i, /deadline|due date/i],
  pre_bid_meeting: [/pre.?bid/i],
  emd: [/\bemd\b|earnest|bid security/i],
  estimated_value: [/estimated|tender value|project cost|contract value/i],
  bid_validity: [/bid validity|validity of bid/i, /validity/i],
  contract_period: [/contract period|empanel.*(period|validity)|duration|period of work/i],
  tender_fee: [/tender fee|document fee|processing fee|rfe fee/i],
};

function daysLeft(s) {
  if (!s) return null;
  let t = Date.parse(s);
  if (Number.isNaN(t)) { const m = String(s).match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); if (m) t = Date.parse(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`); }
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / 86400000);
}
const partTone = (v) => (/limited|invited/i.test(v) ? 'bg-amber-100 text-amber-800' : /empanel|panel/i.test(v) ? 'bg-violet-100 text-violet-800' : /open/i.test(v) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700');

export default function TenderSummary({ tender, blueprint, eligibility, onOpenEligibility, onOpenFacts, onChanged, status, briefError, onRead, readonly, fallbackRef, cachedNote, onRefresh}) {
  const [copied, setCopied] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const [edit, setEdit] = useState(null); // { key, value }
  const [err, setErr] = useState('');
  const [notes, setNotes] = useState(null); // null = not editing, string = the text being edited
  const [savedNotes, setSavedNotes] = useState(null); // last saved value (overrides tender.user_notes)
  const shownNotes = savedNotes ?? tender?.user_notes ?? '';
  const saveNotes = async () => {
    try { const { data } = await api.put(`/tenders/${tender.id}/notes`, { user_notes: notes }); setSavedNotes(data.user_notes || ''); setNotes(null); setErr(''); }
    catch (x) { setErr(errMsg(x)); }
  };
  const pending = status === 'pending';
  const facts = (blueprint?.keyFacts || []).filter((f) => !f.struck);
  const s = blueprint?.summary || {};
  const manual = tender?.manual_details || {};

  // manual > AI summary > key fact > tender record
  const get = (key) => {
    if (manual[key]) return { value: manual[key], manual: true };
    if (s[key]) return { value: s[key], page: s.pages?.[key] };
    if (key === 'reference_no' && (tender?.rfe_number || fallbackRef)) return { value: tender?.rfe_number || fallbackRef };
    if (FACT_RE[key]) { const f = pick(facts, ...FACT_RE[key]); if (f) return { value: f.value, page: f.source_page }; }
    return null;
  };

  const save = async () => {
    setErr('');
    try { await api.patch(`/tenders/${tender.id}/details`, { [edit.key]: edit.value.trim() || null }); setEdit(null); onChanged && (await onChanged()); }
    catch (x) { setErr(errMsg(x)); }
  };

  const v = VERDICT[eligibility?.overall];
  const c = eligibility?.counts;
  const all = SECTIONS.flatMap(([, , rows]) => rows);
  const filled = all.filter(([k]) => get(k)).length;
  const hasBrief = !!(s.scope || Object.keys(s).some((k) => k !== 'pages' && s[k]));
  const dl = get('bid_deadline');
  const left = daysLeft(dl?.value);

  const copy = async () => {
    const lines = [tender?.title, '', s.scope && `Scope: ${s.scope}`, s.deliverables?.length && `Deliverables:\n${s.deliverables.map((d) => `- ${d}`).join('\n')}`, '',
      ...all.map(([k, label]) => { const g = get(k); return g && `${label}: ${g.value}${g.page ? ` (p.${g.page})` : ''}`; }),
      s.msme_benefits?.length && `\nMSE / Startup benefits:\n${s.msme_benefits.map((b) => `- ${b.benefit}${b.how ? ` (how: ${b.how})` : ''}`).join('\n')}`,
      v && `\nEligibility: ${v[0]}${c ? ` (${c.ready} match, ${c.missing} need data, ${c.shortfall} not met)` : ''}`].filter((x) => x !== undefined && x !== false && x !== null);
    try { await navigator.clipboard.writeText(lines.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  const row = (k, label, core) => {
    const g = get(k);
    if (edit?.key === k) {
      return (
        <div className="rounded-lg bg-indigo-50/60 px-3 py-2">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-500">{label}</div>
          <div className="flex gap-2">
            <input autoFocus className="input !py-1.5" value={edit.value} maxLength={500} onChange={(e) => setEdit({ ...edit, value: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEdit(null); }} />
            <button type="button" className="btn !px-3 !py-1.5" onClick={save}>Save</button>
            <button type="button" className="btn-ghost !py-1.5" onClick={() => setEdit(null)}>Cancel</button>
          </div>
          {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
        </div>);
    }
    if (!g && pending) return (<div className="flex items-center gap-3 px-3 py-2"><div className="w-36 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</div><div className="skeleton h-4 flex-1" /></div>);
    if (!g && (readonly || !core) && !showEmpty) return null;
    const url = k === 'portal_url' && g && /^(https?:\/\/|www\.)/i.test(g.value);
    return (
      <div className="group flex items-start gap-3 rounded-lg px-3 py-2 transition hover:bg-slate-50">
        <div className="w-36 shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
        <div className="min-w-0 flex-1 text-sm">
          {g ? (
            k === 'participation' ? <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${partTone(g.value)}`}>{g.value}</span>
              : url ? <a className="break-all font-semibold text-indigo-600 hover:underline" href={/^www\./i.test(g.value) ? `https://${g.value}` : g.value} target="_blank" rel="noreferrer">{g.value}</a>
                : <span className={`font-semibold leading-snug ${k === 'bid_deadline' ? 'text-rose-600' : 'text-slate-900'}`}>{g.value}</span>
          ) : readonly ? <span className="text-xs font-medium text-slate-400">Not stated</span>
            : <button type="button" className="text-xs font-medium text-slate-400 hover:text-indigo-600" onClick={() => setEdit({ key: k, value: '' })}>Not found in the tender · + Add</button>}
          {k === 'bid_deadline' && g && left != null && <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${left < 0 ? 'bg-slate-200 text-slate-600' : left <= 3 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{left < 0 ? 'closed' : left === 0 ? 'today' : `${left} day${left === 1 ? '' : 's'} left`}</span>}
          {g?.manual && <span className="ml-2 text-[11px] text-slate-400">added by you</span>}
        </div>
        {g?.page ? <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">p.{g.page}</span> : null}
        {g && !readonly && <button type="button" className="shrink-0 text-xs text-slate-300 opacity-0 transition hover:text-indigo-600 group-hover:opacity-100" title="Edit" onClick={() => setEdit({ key: k, value: g.value })}>✎</button>}
      </div>
    );
  };

  return (
    <section className="card relative animate-fade-up overflow-hidden p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-bold text-slate-900">Tender details</h3>
        <span className="pill pill-slate">{filled} of {all.length} found</span>
        {cachedNote && <span className="pill pill-green" title="This exact PDF was read before, so no AI call was made">Saved earlier · no AI used</span>}
        <div className="ml-auto flex gap-2">
          {onRead && !readonly && s.scope && !pending && <button type="button" className="btn-ghost" title="Read the tender again with AI" onClick={onRead}>↻ Read again</button>}
          {cachedNote && onRefresh && <button type="button" className="btn-ghost" onClick={onRefresh}>↻ Read again with AI</button>}
          <button type="button" className="btn-ghost" onClick={() => setShowEmpty((x) => !x)}>{showEmpty ? 'Hide empty fields' : 'Show all fields'}</button>
          <button type="button" className="btn-ghost" onClick={copy}>{copied ? 'Copied' : 'Copy summary'}</button>
        </div>
      </div>

      {tender?.id && !readonly && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Your notes</span>
            <span className="pill pill-slate">You wrote</span>
            {notes === null && <button type="button" className="btn-ghost ml-auto !py-1" onClick={() => setNotes(shownNotes)}>{shownNotes ? 'Edit' : '+ Add a note'}</button>}
          </div>
          {notes === null
            ? (shownNotes ? <p className="whitespace-pre-wrap text-sm text-slate-800">{shownNotes}</p> : <p className="text-sm text-slate-500">Anything you know about this tender that the PDF may not say (deadline extended, corrigendum, EMD exempt…). Tender Saathi treats it as more up to date than the PDF.</p>)
            : (<div>
                <textarea className="input" rows={3} maxLength={3000} autoFocus value={notes} onChange={(e) => setNotes(e.target.value)} />
                <div className="mt-2 flex gap-2"><button type="button" className="btn !py-1.5" onClick={saveNotes}>Save</button><button type="button" className="btn-ghost" onClick={() => setNotes(null)}>Cancel</button></div>
              </div>)}
        </div>
      )}

      <div className="mb-5">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">What this tender is about</div>
        {s.scope
          ? <p className="text-[15px] leading-relaxed text-slate-800">{s.scope}</p>
          : pending
            ? <div className="space-y-2"><p className="text-sm font-medium text-indigo-600">Reading the tender… the details fill in here in about 30 seconds.</p><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-4/5" /></div>
            : (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
                <span className="min-w-0 flex-1">{status === 'failed' ? `The details could not be read${briefError ? ` (${briefError})` : ''}.` : 'The details of this tender have not been read yet.'}</span>
                {onRead && !readonly && <button type="button" className="btn !py-1.5" onClick={onRead}>{status === 'failed' ? 'Read details again' : 'Read details'}</button>}
              </div>)}
        {s.deliverables?.length > 0 && (
          <ul className="mt-3 grid gap-x-6 gap-y-1.5 md:grid-cols-2">
            {s.deliverables.map((d, i) => <li key={i} className="flex gap-2 text-sm text-slate-700"><span className="mt-0.5 text-indigo-500">●</span>{d}</li>)}
          </ul>)}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {SECTIONS.map(([title, icon, rows]) => (
          <div key={title} className="rounded-2xl border border-slate-100 bg-white/70 p-3">
            <div className="mb-1 flex items-center gap-2 px-3 pt-1 text-sm font-bold text-slate-700">
              <span className="grid h-6 w-6 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg></span>{title}
            </div>
            <div>{rows.map(([k, label, core]) => <div key={k}>{row(k, label, core)}</div>)}</div>
          </div>))}
      </div>
      {s.msme_benefits?.length > 0 && (
        <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-emerald-800">
            <span className="grid h-6 w-6 place-items-center rounded-lg bg-emerald-100 text-emerald-700">✓</span>MSE / Startup benefits
            {s.pages?.msme_benefits ? <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] font-normal text-slate-500">p.{s.pages.msme_benefits}</span> : null}
          </div>
          <ul className="grid gap-2 md:grid-cols-2">
            {s.msme_benefits.map((b, i) => (
              <li key={i} className="rounded-xl bg-white p-3 text-sm ring-1 ring-emerald-100">
                <div className="font-semibold text-slate-900">{b.benefit}</div>
                {b.how && <div className="mt-0.5 text-xs text-slate-600"><span className="font-semibold text-emerald-700">How: </span>{b.how}</div>}
              </li>))}
          </ul>
        </div>)}
      {!readonly && !hasBrief && <p className="mt-3 text-xs text-slate-400">Tip: values you add by hand are kept even when you re-run the analysis.</p>}
      {!readonly && onOpenFacts && facts.length > 0 && <button type="button" className="mt-3 text-sm font-semibold text-indigo-600 hover:underline" onClick={onOpenFacts}>All {facts.length} key facts →</button>}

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
