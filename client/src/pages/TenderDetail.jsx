import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import ProgressPanel from '../components/ProgressPanel';
import CountUp from '../components/CountUp';
import CompareModal from '../components/CompareModal';
import GoNoGo from '../components/GoNoGo';
import TenderHero from '../components/TenderHero';
import PreRun from '../components/PreRun';
import EligibilityTab from '../components/EligibilityTab';
import TenderChat from '../components/TenderChat';
import { MustKnow, KeyFactsTab } from '../components/KeyFacts';
import TenderSummary from '../components/TenderSummary';

const BAR = { READY: 'bg-emerald-500', MISSING: 'bg-rose-500', SHORTFALL: 'bg-amber-500', MANUAL_ACTION: 'bg-sky-500' };
const PILL = { READY: 'pill-green', MISSING: 'pill-red', SHORTFALL: 'pill-amber', MANUAL_ACTION: 'pill-blue' };

async function saveBlob(url, name) {
  const { data } = await api.get(url, { responseType: 'blob' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export default function TenderDetail() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState({}); // `${annexure}|${field}` -> value
  const [rfe, setRfe] = useState('');
  const [cmp, setCmp] = useState(null);
  const [tab, setTab] = useState('overview');
  const [status, setStatus] = useState('ALL');
  const [anx, setAnx] = useState('all');
  const [companies, setCompanies] = useState([]);
  useEffect(() => { api.get('/vault/companies').then((r) => setCompanies(r.data)).catch(() => {}); }, []);
  const closeCmp = useCallback(() => setCmp(null), []);

  const load = useCallback(() => api.get(`/tenders/${id}`).then((r) => { setD(r.data); setRfe(r.data.tender.rfe_number || ''); }), [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (d?.tender?.brief_status !== 'pending') return undefined; const t = setInterval(load, 3000); return () => clearInterval(t); }, [d?.tender?.brief_status, load]);
  const runStatus = d?.run?.status;
  useEffect(() => { if (runStatus === 'checkpoint') setTab('eligibility'); }, [runStatus]);

  const watch = useCallback(async () => {
    // EventSource can't send the auth header, so stream with fetch.
    try {
      const res = await fetch(`/api/tenders/${id}/stream`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n'); buf = parts.pop();
        for (const p of parts) {
          if (!p.startsWith('data: ')) continue;
          const j = JSON.parse(p.slice(6));
          setD((cur) => (cur?.run && j.run_id === cur.run.id ? { ...cur, run: { ...cur.run, status: j.status, error: j.error, stale: j.stale, summary: j.summary, updated_at: j.updated_at } } : cur));
        }
      }
    } catch { /* polling below takes over */ }
    load();
  }, [id, load]);

  useEffect(() => { if (d?.run && d.run.status === 'running') watch(); }, [d?.run?.id, d?.run?.status, watch]); // eslint-disable-line

  // Fallback: keep polling while a run is active (covers a dropped stream).
  useEffect(() => {
    if (d?.run?.status !== 'running') return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [d?.run?.status, load]);

  const stop = async () => {
    setBusy(true);
    try { await api.post(`/tenders/${id}/cancel`); await load(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };

  const goOn = async () => {
    setErr(''); setBusy(true);
    try { await api.post(`/tenders/${id}/continue`); await load(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };

  const analyze = async () => {
    setErr('');
    try { await api.post(`/tenders/${id}/analyze`); await load(); } catch (x) { setErr(errMsg(x)); }
  };
  const resolve = async (doc_id) => {
    const values = {};
    for (const [k, v] of Object.entries(edit)) { const [a, f] = k.split('|'); if (a === doc_id && v) values[f] = v; }
    try { await api.patch(`/tenders/${id}/resolve`, { doc_id, values }); setEdit({}); await load(); } catch (x) { setErr(errMsg(x)); }
  };
  const changeCompany = async (cid) => {
    setErr('');
    try { await api.patch(`/tenders/${id}/company`, { company_id: cid }); await load(); } catch (x) { setErr(errMsg(x)); }
  };
  const readBrief = async () => { try { await api.post(`/tenders/${id}/brief`); await load(); } catch (x) { setErr(errMsg(x)); } };
  const saveRfe = async () => { try { await api.patch(`/tenders/${id}/resolve`, { rfe_number: rfe }); await load(); } catch (x) { setErr(errMsg(x)); } };

  if (!d) return <div className="p-8">Loading…</div>;
  const { tender, run, company } = d;
  const cp = run?.status === 'checkpoint';
  const ready = run?.status === 'done' || cp;
  const wrongCompany = run && run.company_id && tender.company_id && run.company_id !== tender.company_id;
  const rows = run?.compliance_matrix?.rows || [];
  const outs = run?.compliance_matrix?.outputs || [];
  const counts = rows.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] || 0) + 1 }), {});
  const annexMap = Object.fromEntries((run?.extracted_blueprint?.annexures || []).map((a) => [String(a.annexure_no), a]))

  const facts = (run?.extracted_blueprint?.keyFacts || []).filter((f) => !f.struck);
  const ALL_TABS = [
    ['overview', 'Overview', () => null],
    ['facts', 'Key facts', () => facts.length || null],
    ['eligibility', 'Eligibility', () => null],
    ['compliance', 'Compliance', () => rows.length],
    ['annexures', 'Annexures', () => outs.length],
    ['issues', 'Issues', () => run?.qa_issues?.length || null],
  ];
  const TABS = cp ? ALL_TABS.filter(([k]) => ['overview', 'eligibility', 'compliance'].includes(k)) : ALL_TABS;

  return (
    <div className="app-bg min-h-screen lg:pl-64">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <TenderHero tender={tender} run={run} company={company} companies={companies} onCompany={changeCompany} onAnalyze={analyze} onDownload={() => saveBlob(`/tenders/${id}/export`, `BidPack_${id}.zip`)} />
        {!run && <PreRun onAnalyze={analyze} companyName={company?.name} />}
        {wrongCompany && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">The company was changed after this analysis. The results below belong to the previous company - click <b>Re-run analysis</b> to check and fill for <b>{company?.name}</b>.</p>}
        {err && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{err}</p>}

        {run && (ready
          ? <details className="card group overflow-hidden"><summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50 [&::-webkit-details-marker]:hidden"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700">✓</span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-800">{cp ? 'Eligibility check finished' : 'Analysis finished'}</span><span className="block text-xs text-slate-500">See how the AI agents worked, step by step</span></span><span className="text-xs font-semibold text-indigo-600"><span className="group-open:hidden">Show details</span><span className="hidden group-open:inline">Hide details</span></span><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition group-open:rotate-180"><svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg></span></summary><div className="border-t border-slate-100 p-4"><ProgressPanel run={run} onStop={stop} onRetry={analyze} busy={busy} /></div></details>
          : <ProgressPanel run={run} onStop={stop} onRetry={analyze} busy={busy} />)}

        {cp && (
          <section className="card animate-fade-up relative overflow-hidden p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-500" />
            <div className="flex flex-wrap items-center gap-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-slate-800">Step 1 done · your decision</h3>
                <p className="text-sm text-slate-600">Check what matches and what does not (Eligibility tab). {run.eligibility?.overall === 'NOT_ELIGIBLE' ? 'You do not meet a mandatory criterion, so filling the annexures may be wasted effort.' : 'If you want to bid, go ahead and the AI will fill the annexures.'}</p>
              </div>
              <div className="flex flex-col items-stretch gap-2">
                <button className="btn !py-3" onClick={goOn} disabled={busy}>Go ahead: fill the annexures →</button>
                <button className="btn-ghost !py-1.5 !text-xs" disabled={busy} title="Run the eligibility check again from the beginning" onClick={() => { if (window.confirm('Run the eligibility check again from the start?')) analyze(); }}><svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v6h6M20 20v-6h-6M5.6 15a8 8 0 0013.5 2.5M18.4 9A8 8 0 005 6.5" /></svg>Start over</button>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-400">This reads the annexures and prepares the filled forms (uses some AI tokens).</p>
          </section>)}

        {ready && (<>
          <nav className="sticky top-2 z-20 flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white/85 p-1.5 shadow-lg backdrop-blur">
            {TABS.map(([k, label, n]) => {
              const cnt = n(); 
              return (
              <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === k ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}>
                {label}{cnt != null && <span className={`rounded-full px-1.5 text-xs ${tab === k ? 'bg-white/25' : 'bg-slate-200 text-slate-600'}`}>{cnt}</span>}
              </button>);
            })}
          </nav>

          {tab === 'overview' && (<>
            <TenderSummary tender={tender} blueprint={{ ...run.extracted_blueprint, summary: run.extracted_blueprint?.summary || tender.brief }} status={tender.brief_status} briefError={tender.brief_error} onRead={readBrief} eligibility={run.eligibility} onOpenEligibility={() => setTab('eligibility')} onOpenFacts={() => setTab('facts')} onChanged={load} />
            <GoNoGo tenderId={id} runId={run.id} companyId={tender.company_id} selected={tender.selected_category} onUse={changeCompany} />

            <section className="grid animate-fade-up grid-cols-2 gap-4 md:grid-cols-4">
              {[
                ['Criteria checked', rows.length, 'from-indigo-500 to-violet-500', 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', 'compliance'],
                ['Ready', counts.READY || 0, 'from-emerald-500 to-teal-500', 'M5 13l4 4L19 7', 'compliance'],
                ['Need attention', (counts.MISSING || 0) + (counts.SHORTFALL || 0), 'from-rose-500 to-orange-500', 'M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z', 'compliance'],
                ['Annexures filled', `${outs.filter((o) => !o.missing.length).length}/${outs.length}`, 'from-sky-500 to-cyan-500', 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z', 'annexures'],
              ].map(([label, val, grad, icon, to], i) => (
                <button key={label} onClick={() => setTab(to)} className="card group relative overflow-hidden p-5 text-left transition hover:-translate-y-1 hover:shadow-xl" style={{ animationDelay: `${i * 70}ms` }}>
                  <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${grad} opacity-10 transition group-hover:scale-125 group-hover:opacity-20`} />
                  <div className={`mb-3 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${grad} text-white shadow-lg`}>
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
                  </div>
                  <div className="text-3xl font-extrabold tracking-tight text-slate-900">{typeof val === 'number' ? <CountUp to={val} /> : val}</div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
                </button>))}
            </section>

            {rows.length > 0 && (
              <section className="card animate-fade-up p-6">
                <div className="mb-3 flex items-center justify-between"><h3 className="text-lg font-bold">Compliance at a glance</h3><button className="text-sm font-semibold text-indigo-600 hover:underline" onClick={() => setTab('compliance')}>Open matrix →</button></div>
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                  {Object.entries(counts).map(([k, v]) => <div key={k} title={`${k}: ${v}`} className={BAR[k]} style={{ width: `${(v / rows.length) * 100}%` }} />)}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">{Object.entries(counts).map(([k, v]) => <span key={k} className={`pill ${PILL[k]}`}>{k.replace('_', ' ')} · {v}</span>)}</div>
              </section>)}

            {!cp && <MustKnow facts={run.extracted_blueprint?.keyFacts} onAll={() => setTab('facts')} />}

            {run.qa_issues?.length > 0 && (
              <section className="card animate-fade-up p-6">
                <div className="mb-3 flex items-center justify-between"><h3 className="text-lg font-bold">Needs your attention <span className="pill pill-amber ml-1">{run.qa_issues.length}</span></h3><button className="text-sm font-semibold text-indigo-600 hover:underline" onClick={() => setTab('issues')}>All issues →</button></div>
                <ul className="space-y-2 text-sm">{run.qa_issues.filter((q) => q.severity === 'high').slice(0, 3).map((q, i) => <li key={i} className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-rose-800"><span>⛔</span>{q.message}</li>)}</ul>
              </section>)}
          </>)}

          {tab === 'eligibility' && <EligibilityTab eligibility={run.eligibility} company={company} tender={tender} run={run} onChanged={load} />}

          {tab === 'facts' && <KeyFactsTab facts={run.extracted_blueprint?.keyFacts} />}

          {tab === 'compliance' && (
            <section className="card animate-fade-up space-y-4 p-6">
              <div className="flex flex-wrap items-center gap-2">
                {[['ALL', 'All', rows.length], ...Object.entries(counts).sort(([x], [y]) => (x === 'MANUAL_ACTION') - (y === 'MANUAL_ACTION')).map(([k, v]) => [k, k.replace('_', ' '), v])].map(([k, n, c]) => (
                  <button key={k} onClick={() => setStatus(k)} className={`rounded-full px-3 py-1 text-sm font-medium transition ${status === k ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{n} <span className="opacity-70">{c}</span></button>))}
              </div>
              <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-100"><table className="tbl">
                <thead className="sticky top-0 z-10 bg-white"><tr><th>ID</th><th>Requirement</th><th>Status</th><th>Detail</th><th>Page</th></tr></thead>
                <tbody>{rows.filter((r) => status === 'ALL' || r.status === status).map((r, i) => (
                  <tr key={i} className="align-top transition hover:bg-indigo-50/40"><td className="whitespace-nowrap font-mono text-xs text-slate-500">{r.id}</td><td>{r.text}</td>
                    <td><span className={`pill ${PILL[r.status]}`}>{r.status.replace('_', ' ')}</span></td>
                    <td className="text-slate-600">{r.detail}</td><td className="text-slate-500">{r.source_page ?? '—'}</td></tr>))}
                  {!rows.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">No criteria detected</td></tr>}</tbody></table></div>
            </section>)}

          {tab === 'annexures' && (
          <section className="space-y-4">
            <div className="card animate-fade-up flex flex-wrap items-end justify-between gap-3 p-5">
              <div><h3 className="text-lg font-bold">Annexures</h3><p className="text-xs text-slate-500">Open Compare to see the original tender page next to the auto-filled one.</p></div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-medium">{[['all', 'All'], ['todo', 'Need data']].map(([k, l]) => <button key={k} onClick={() => setAnx(k)} className={`rounded-lg px-3 py-1 ${anx === k ? 'bg-white shadow' : 'text-slate-500'}`}>{l}</button>)}</div>
                <div><label className="label">RFE number (applies to every annexure)</label><input className="input w-56" value={rfe} onChange={(e) => setRfe(e.target.value)} /></div><button className="btn-ghost" onClick={saveRfe}>Save &amp; regenerate all</button></div>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {outs.filter((o) => anx === 'all' || o.missing.filter((m) => m !== 'rfe_number').length || o.unplaced?.length).map((o, i) => {
              const miss = o.missing.filter((m) => m !== 'rfe_number');
              const ok = !o.missing.length;
              return (
              <div key={o.doc_id} className="card animate-fade-up group relative flex flex-col gap-3 overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-xl" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                <div className={`absolute inset-x-0 top-0 h-1 ${ok ? 'bg-gradient-to-r from-emerald-400 to-teal-400' : 'bg-gradient-to-r from-amber-400 to-rose-400'}`} />
                <div className="flex items-start gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/30">{String(o.annexure_no).replace(/\D*$/, '') || o.annexure_no}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold leading-snug">{o.title}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <span className={`pill ${o.packet === 'financial' ? 'pill-amber' : 'pill-blue'}`}>{o.packet === 'financial' ? 'Packet 2 · Financial' : 'Packet 1 · Technical'}</span>
                      {o.manual_signature && <span className="pill pill-slate">needs signature</span>}
                      <span className={`pill ${ok ? 'pill-green' : 'pill-red'}`}>{ok ? 'fully filled' : `${o.missing.length} missing`}</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {o.pdf_file && <button className="btn" onClick={() => setCmp(o)}>⇄ Compare</button>}
                  {o.pdf_file && <button className="btn-ghost" onClick={() => saveBlob(`/tenders/${id}/annexures/${encodeURIComponent(o.doc_id)}/download`, o.pdf_file)}>PDF</button>}
                  <button className="btn-ghost" onClick={() => saveBlob(`/tenders/${id}/annexures/${encodeURIComponent(o.doc_id)}/download?format=docx`, o.file)}>Word</button>
                </div>
                {miss.length > 0 && (
                  <details className="rounded-xl border border-rose-100 bg-rose-50/50 p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-rose-700">Fill {miss.length} missing field(s) and regenerate</summary>
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {miss.map((m) => {
                        const label = annexMap[String(o.annexure_no)]?.blocks.find((b) => b.field_key === m)?.text || m.replace(/_/g, ' ');
                        return <div key={m}><label className="label">{label}</label><input className="input" value={edit[`${o.doc_id}|${m}`] || ''} onChange={(e) => setEdit({ ...edit, [`${o.doc_id}|${m}`]: e.target.value })} /></div>;
                      })}
                    </div>
                    <button className="btn mt-3" onClick={() => resolve(o.doc_id)}>Save &amp; regenerate</button>
                  </details>)}
                {o.unplaced?.length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{o.unplaced.length} item(s) not placed on the original PDF (see Word copy): {o.unplaced.map((u) => u.field).slice(0, 6).join(', ')}</p>}
                {o.manual?.length > 0 && <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">✍ Do by hand: {o.manual.join(' · ')}</p>}
              </div>);
            })}
            </div>
            {!outs.length && <p className="text-sm text-slate-400">No annexures were detected.</p>}
          </section>)}

          {tab === 'issues' && (
            <section className="card animate-fade-up p-6"><h3 className="mb-3 text-lg font-bold">QA issues <span className="pill pill-amber ml-1">{run.qa_issues?.length || 0}</span></h3>
              <ul className="space-y-2 text-sm">{(run.qa_issues || []).map((q, i) => <li key={i} className={`flex gap-2 rounded-lg px-3 py-2 ${q.severity === 'high' ? 'bg-rose-50 text-rose-800' : 'bg-slate-50 text-slate-700'}`}><span>{q.severity === 'high' ? '⛔' : '•'}</span>{q.message}</li>)}
                {!run.qa_issues?.length && <li className="py-6 text-center text-slate-400">No issues found.</li>}</ul></section>)}
        </>)}
        {ready && <TenderChat tender={tender} eligibility={run.eligibility} />}
      </main>
      {cmp && <CompareModal tenderId={id} out={cmp} onClose={closeCmp} />}
    </div>
  );
}
