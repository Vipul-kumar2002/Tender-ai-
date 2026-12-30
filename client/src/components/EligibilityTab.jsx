import { useState } from 'react';
import { Link } from 'react-router-dom';
import CategoryFit from './CategoryFit';

const HERO = {
  ELIGIBLE: { q: 'YES', grad: 'from-emerald-500 to-teal-500', ico: '✓' },
  ELIGIBLE_AFTER_DATA: { q: 'NOT YET', grad: 'from-amber-500 to-orange-500', ico: '!' },
  NOT_ELIGIBLE: { q: 'NO', grad: 'from-rose-500 to-red-600', ico: '✕' },
  UNKNOWN: { q: 'UNKNOWN', grad: 'from-slate-400 to-slate-500', ico: '?' },
};
const catText = (u) => (u ? [u.sl1 && `Website: ${u.sl1}`, u.sl2 && `Mobile: ${u.sl2}`].filter(Boolean).join(' · ') : '');

function sentence(e, nAdd, nCannot) {
  if (e.overall === 'ELIGIBLE') return 'You meet every eligibility criterion that can be checked. Finish the hand-done items below and you can bid.';
  if (e.overall === 'ELIGIBLE_AFTER_DATA') return `You do not fail any criterion. ${nAdd} item${nAdd === 1 ? '' : 's'} of data or proof are missing in your Vault. Add them and you become eligible.`;
  if (e.overall === 'NOT_ELIGIBLE') return `${nCannot} mandatory ${nCannot === 1 ? 'criterion cannot' : 'criteria cannot'} be met with the data you have. See "Cannot be fixed by adding data" below for the options.`;
  return 'No eligibility criteria were found in this tender.';
}

// Works for any tender: groups are what the tender (or the check type) says. Result is live: it follows the category and the Vault.
export default function EligibilityTab({ eligibility: e, company, tender, run, onChanged }) {
  const [open, setOpen] = useState({});
  const [sub, setSub] = useState('todo');
  if (!e?.rows) return <p className="card p-6 text-sm text-slate-500">Eligibility is not available for this run. Re-run the analysis.</p>;
  const h = HERO[e.overall] || HERO.UNKNOWN;
  const a = e.actions || { add: [], cannot: [], manual: [] };
  const nAdd = a.add.reduce((n, g) => n + g.items.length, 0);
  const c = e.counts;
  const sw = [e.switch_to?.sl1 && `Website ${e.switch_to.sl1}`, e.switch_to?.sl2 && `Mobile ${e.switch_to.sl2}`].filter(Boolean);
  const crit = e.rows.filter((r) => r.kind === 'PQ' || r.kind === 'TQ');

  return (
    <div className="space-y-5">
      <section className="card animate-fade-up overflow-hidden">
        <div className={`flex flex-wrap items-center gap-5 bg-gradient-to-r ${h.grad} p-6 text-white`}>
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/20 text-3xl font-black">{h.ico}</div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-widest opacity-80">Is {company?.name || 'this company'} eligible?</div>
            <div className="text-4xl font-black tracking-tight">{h.q}</div>
            <div className="mt-1 max-w-2xl text-sm opacity-95">{sentence(e, nAdd, a.cannot.length)}</div>
          </div>
          <div className="flex gap-2 text-center text-xs">
            {[['Match', c.ready], ['Need data', c.missing], ['Not met', c.shortfall]].map(([l, n]) => <div key={l} className="rounded-xl bg-white/15 px-3 py-2"><div className="text-xl font-extrabold">{n}</div>{l}</div>)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3 text-sm text-slate-600">
          <span className="font-semibold">Checked for:</span>{tender.selected_category?.classification && <span className="pill pill-slate">{tender.selected_category.classification}</span>}
          {e.category_used ? <span className="pill pill-blue">{catText(e.category_used)}{e.category_used.auto ? (e.category_used.closest ? ' (closest fit, picked for you: no category fully fits)' : ' (best fit, picked for you)') : ''}</span> : <span className="pill pill-slate">all categories counted (no category fits yet)</span>}
          {e.overall !== 'ELIGIBLE' && sw.length > 0 && <span className="text-emerald-700">Another category has no unmet criterion: <b>{sw.join(' / ')}</b> (change it below)</span>}
        </div>
      </section>

      {(c.missing > 0 || c.shortfall > 0) && e.after_data && (
        <section className="card animate-fade-up p-5">
          <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">What happens if you fill the missing data in the Company Vault?</div>
          <div className="flex flex-wrap items-stretch gap-3">
            <div className="flex-1 rounded-xl border border-slate-200 p-4"><div className="text-xs text-slate-500">Today</div><div className="text-2xl font-black text-slate-800">{h.q}</div><div className="text-xs text-slate-500">{c.ready} match · {c.missing} need data · {c.shortfall} not met</div></div>
            <div className="grid place-items-center text-2xl text-slate-300">→</div>
            <div className={`flex-1 rounded-xl border p-4 ${e.after_data.overall === 'ELIGIBLE' ? 'border-emerald-300 bg-emerald-50' : 'border-rose-300 bg-rose-50'}`}>
              <div className="text-xs text-slate-500">After you add the {e.after_data.fixed} missing item{e.after_data.fixed === 1 ? '' : 's'}</div>
              <div className={`text-2xl font-black ${e.after_data.overall === 'ELIGIBLE' ? 'text-emerald-700' : 'text-rose-700'}`}>{e.after_data.overall === 'ELIGIBLE' ? 'YES, ELIGIBLE' : 'STILL NO'}</div>
              <div className="text-xs text-slate-600">{e.after_data.overall === 'ELIGIBLE' ? `${c.ready + e.after_data.fixed} of ${c.total} criteria will match` : `${e.after_data.still_unmet} criteri${e.after_data.still_unmet === 1 ? 'on' : 'a'} cannot be met by adding data${sw.length ? '; try ' + sw.join(' / ') : ''}`}</div>
            </div>
          </div>
        </section>)}

      <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {[['todo', 'Not matched · what to do', c.missing + c.shortfall + (a.manual.length ? 0 : 0), 'text-rose-600'], ['ok', 'Matched', c.ready, 'text-emerald-600'], ['type', 'All by type', c.total, 'text-slate-500']].map(([k, l, n]) => (
          <button key={k} onClick={() => setSub(k)} className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${sub === k ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}>{l}<span className={`rounded-full px-1.5 text-xs ${sub === k ? 'bg-white/20' : 'bg-slate-100 ' + 'text-slate-600'}`}>{n}</span></button>))}
      </div>

      {sub === 'todo' && (<>
      {(nAdd > 0 || a.cannot.length > 0 || a.manual.length > 0) && (
        <section className="card animate-fade-up space-y-5 p-6">
          <div><h3 className="text-lg font-bold text-slate-800">How to become eligible</h3>
            <p className="text-sm text-slate-500">{[nAdd && `${nAdd} to add`, a.cannot.length && `${a.cannot.length} you cannot fix by adding data`, a.manual.length && `${a.manual.length} to do by hand`].filter(Boolean).join(' · ')}</p></div>

          {nAdd > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-bold text-amber-700">1. Add this to your Vault <span className="font-normal text-slate-400">(you can fix these)</span></h4><Link to="/vault" className="btn-ghost !py-1 text-xs">Open Company Vault →</Link></div>
              <div className="space-y-3">{a.add.map((g) => (
                <div key={g.where} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <div className="mb-1 text-xs font-bold uppercase tracking-wide text-amber-800">{g.where}</div>
                  <ul className="space-y-1 text-sm text-slate-700">{g.items.map((i, k) => <li key={k} className="flex gap-2"><span className="text-amber-500">☐</span><span>{i.text}{i.ids.length > 1 && <span className="ml-1 text-xs text-slate-400">(needed for {i.ids.length} criteria)</span>}</span></li>)}</ul>
                </div>))}</div>
              <p className="mt-2 text-xs text-slate-500">After adding them, reload this page: the answer above updates on its own.</p>
            </div>)}

          {a.cannot.length > 0 && (
            <div>
              <h4 className="mb-2 text-sm font-bold text-rose-700">2. Cannot be fixed by adding data</h4>
              <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{sw.length ? <>Another category has no unmet criterion: <b>{sw.join(' / ')}</b>. Choose it in the category box below.</> : <>Check whether another category of this tender fits{e.category_used?.auto ? '' : ' (change it below)'}; ask if the tender gives an MSE / Startup relaxation you qualify for. If none fits, you cannot meet these criteria.</>}</p>
              <ul className="space-y-2">{a.cannot.map((r) => (
                <li key={r.id} className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-sm">
                  <div className="text-slate-800">{r.text}{r.source_page != null && <span className="ml-2 text-xs text-slate-400">p.{r.source_page}</span>}</div>
                  <div className="mt-1 text-slate-600"><b>Your data:</b> {r.detail}</div>
                </li>))}</ul>
            </div>)}

          {a.manual.length > 0 && (
            <div>
              <button className="mb-2 flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:border-indigo-300 hover:bg-white hover:shadow-sm" onClick={() => setOpen((o) => ({ ...o, _manual: !o._manual }))}>
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-700">3. Do by hand before submitting <span className="pill pill-slate ml-1">{a.manual.length}</span></span><span className="block text-xs text-slate-500">Declarations, team profiles and papers the tool cannot check for you</span></span>
                <span className="text-xs font-semibold text-indigo-600">{open._manual ? 'Hide list' : 'Show list'}</span>
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition ${open._manual ? 'rotate-180' : ''}`}><svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg></span>
              </button>
              {open._manual && <ul className="space-y-1.5 text-sm text-slate-700">{a.manual.map((r) => <li key={r.id} className="flex gap-2 rounded-lg bg-slate-50 px-3 py-2"><span>✍</span><span>{r.text}{r.source_page != null && <span className="ml-2 text-xs text-slate-400">p.{r.source_page}</span>}</span></li>)}</ul>}
            </div>)}
        </section>)}

      <CategoryFit tenderId={tender.id} runId={run.id} companyId={tender.company_id} selected={tender.selected_category} onChanged={onChanged} runStatus={run.status} />

      </>)}
      {sub === 'ok' && (<>
      <section className="card animate-fade-up space-y-2 p-6">
        <h3 className="text-lg font-bold text-slate-800">What matched <span className="text-sm font-normal text-slate-500">(found in your Company Vault)</span></h3>
        {crit.filter((r) => r.status === 'READY').length === 0 && <p className="text-sm text-slate-500">Nothing matched yet. Fill your Company Vault and reload.</p>}
        <ul className="space-y-1.5">{crit.filter((r) => r.status === 'READY').map((r, i) => (
          <li key={i} className="flex flex-wrap items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm">
            <span className="text-emerald-600">✓</span>
            <span className="min-w-0 flex-1 text-slate-800">{r.text}<span className="block text-xs text-emerald-800"><b>You have:</b> {r.detail}</span></span>
            <span className="pill pill-slate">{r.group}</span>{r.source_page != null && <span className="text-xs text-slate-400">p.{r.source_page}</span>}
          </li>))}</ul>
      </section>
      </>)}
      {sub === 'type' && (<>
      <section className="card animate-fade-up p-6">
        <h3 className="mb-3 text-lg font-bold text-slate-800">All criteria by type</h3>
        <div className="space-y-2">
          {e.groups.map((g) => {
            const items = crit.filter((r) => (r.group || r.kind) === g.group);
            const isOpen = open.grp === g.group;
            return (
              <div key={g.group} className="rounded-xl border border-slate-200">
                <button className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen((o) => ({ ...o, grp: isOpen ? null : g.group }))}>
                  <span className="font-semibold text-slate-800">{g.group}</span><span className="text-xs text-slate-400">{g.total} criteria</span>
                  <span className="ml-auto flex gap-1.5 text-xs"><span className="pill pill-green">Match {g.met}</span>{g.need_data > 0 && <span className="pill pill-amber">Need data {g.need_data}</span>}{g.not_met > 0 && <span className="pill pill-red">Not met {g.not_met}</span>}{g.manual > 0 && <span className="pill pill-slate">Manual {g.manual}</span>}</span>
                  <span className="text-xs font-semibold text-indigo-600">{isOpen ? 'Hide' : 'Show'}</span>
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition ${isOpen ? 'rotate-180' : ''}`}><svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg></span>
                </button>
                {isOpen && <ul className="space-y-1.5 border-t border-slate-100 p-3">{items.map((r, i) => (
                  <li key={i} className="flex flex-wrap items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className={`pill ${r.status === 'READY' ? 'pill-green' : r.status === 'SHORTFALL' ? 'pill-red' : r.status === 'MISSING' ? 'pill-amber' : 'pill-slate'}`}>{r.status === 'READY' ? 'Match' : r.status === 'SHORTFALL' ? 'Not met' : r.status === 'MISSING' ? 'Need data' : 'Manual'}</span>
                    <span className="min-w-0 flex-1 text-slate-800">{r.text}<span className="block text-xs text-slate-500">{r.detail}</span></span>
                    {r.source_page != null && <span className="text-xs text-slate-400">p.{r.source_page}</span>}
                  </li>))}</ul>}
              </div>);
          })}
        </div>
      </section>
      </>)}
    </div>
  );
}
