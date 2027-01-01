import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import CompanyPicker from '../components/CompanyPicker';
import TenderSummary from '../components/TenderSummary';

const STATUS = { eligibility_ready: ['Eligibility ready', 'pill-amber'], analyzed: ['Analyzed', 'pill-green'], analyzing: ['Analyzing', 'pill-blue pill-live'], failed: ['Failed', 'pill-red'], uploaded: ['Uploaded', 'pill-slate'] };
// Suggest the bidder classification from the company's declarations (same rule as the server).
const classify = (m = {}) => {
  const e = String(m.enterprise_type || '').toLowerCase();
  if (/startup|start-up/.test(e) || String(m.dpiit_no || '').trim()) return 'Startup';
  if (/micro|small|medium|mse/.test(e) || String(m.udyam_registration_no || '').trim()) return 'MSE';
  if (/large|general/.test(e)) return 'General';
  return '';
};
const AI = () => <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-violet-200">✨ auto-filled</span>;

const ACCENT = { uploaded: 'bg-slate-300', analyzing: 'bg-sky-400', eligibility_ready: 'bg-amber-400', analyzed: 'bg-emerald-500', failed: 'bg-rose-500' };
const FILTERS = [['all', 'All'], ['analyzed', 'Analyzed'], ['eligibility_ready', 'Ready to review'], ['analyzing', 'In progress'], ['uploaded', 'Uploaded'], ['failed', 'Failed']];
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const Status = ({ s }) => { const [l, c] = STATUS[s] || [s, 'pill-slate']; return <span className={`pill ${c}`}>{l}</span>; };

export default function Tenders() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(params.get('new') === '1'); // false = the tender list, true = the New tender form
  const [q, setQ] = useState('');
  const [flt, setFlt] = useState('all');
  const [drag, setDrag] = useState(false);
  const [list, setList] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [noType, setNoType] = useState(false);
  const [f, setF] = useState({ title: '', rfe_number: '', company_id: '', classification: '', service_line_1_category: '', service_line_2_category: '', user_notes: '' });
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [meta, setMeta] = useState(null); // what the AI read from the PDF
  const [brief, setBrief] = useState(null); // the full details sheet read from the PDF
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefCached, setBriefCached] = useState(false);
  const [next, setNext] = useState(false); // false = reading the tender / overview, true = company + details form
  const readId = useRef(0);
  const [auto, setAuto] = useState({}); // fields filled automatically (cleared when the user edits them)

  useEffect(() => {
    api.get('/tenders').then((r) => setList(r.data));
    api.get('/vault/companies').then((r) => { setCompanies(r.data); if (r.data.length === 1) setF((cur) => ({ ...cur, company_id: String(r.data[0].id) })); });
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => v && fd.append(k, v));
    files.forEach((x) => fd.append('files', x));
    if (brief) fd.append('brief', JSON.stringify(brief));
    setBusy(true); setErr('');
    try { const { data } = await api.post('/tenders', fd); nav(`/tenders/${data.id}`); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setAuto((a) => ({ ...a, [k]: false })); };

  // Choose the PDF first: read the tender and pre-fill whatever the user has not typed yet.
  const pick = async (list) => {
    setFiles(list); setMeta(null); setErr(''); setBrief(null); setBriefCached(false); setNext(false);
    const mine = ++readId.current;
    if (!list.length) { setBriefLoading(false); return; }
    const fd = new FormData(); list.forEach((x) => fd.append('files', x));
    // the full details sheet is read in parallel; the form stays usable while it loads
    setBriefLoading(true);
    api.post('/tenders/brief-preview', fd).then((r) => { if (readId.current === mine) { setBrief(r.data.brief || null); setBriefCached(!!r.data.cached); } }).catch(() => {}).finally(() => { if (readId.current === mine) setBriefLoading(false); });
    setReading(true);
    try {
      const { data } = await api.post('/tenders/prefill', fd);
      setMeta(data);
      setF((cur) => ({ ...cur, title: cur.title || data.title || '', rfe_number: cur.rfe_number || data.rfe_number || '' }));
      setAuto((a) => ({ ...a, title: !f.title && !!data.title, rfe_number: !f.rfe_number && !!data.rfe_number }));
    } catch (x) { setErr(`Could not read the tender automatically (${errMsg(x)}). You can type the details yourself.`); } finally { setReading(false); }
  };

  // Ignore the saved copy and read the PDFs with AI again.
  const rereadBrief = () => {
    const mine = ++readId.current;
    const fd = new FormData(); files.forEach((x) => fd.append('files', x));
    setBrief(null); setBriefCached(false); setBriefLoading(true);
    api.post('/tenders/brief-preview?refresh=1', fd).then((r) => { if (readId.current === mine) setBrief(r.data.brief || null); }).catch(() => {}).finally(() => { if (readId.current === mine) setBriefLoading(false); });
  };

  const pickCompany = async (e) => {
    const cid = e.target.value;
    setF((cur) => ({ ...cur, company_id: cid }));
    setNoType(false);
    if (!cid || f.classification) return;
    try {
      const { data } = await api.get('/vault/profile', { params: { company_id: cid } });
      const c = classify(data?.metadata);
      if (c) { setF((cur) => (cur.classification ? cur : { ...cur, classification: c })); setAuto((a) => ({ ...a, classification: true })); } else setNoType(true);
    } catch { /* optional */ }
  };

  return (
    <div className="app-bg min-h-screen sb-pad">
      <Header />
      <main className="page mx-auto max-w-5xl space-y-6 p-6">
        {!creating && (<>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Tenders</h1>
              <p className="mt-0.5 text-sm text-slate-500">{list.length ? `${list.length} tender${list.length > 1 ? 's' : ''} · ${list.filter((t) => t.status === 'analyzed').length} completed` : 'Upload a tender PDF to get started.'}</p>
            </div>
            <button type="button" className="btn px-5" onClick={() => setCreating(true)}>+ New tender</button>
          </div>

          {list.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
                <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
                <input className="input !pl-10" placeholder="Search by title, number or company" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.filter(([k]) => k === 'all' || list.some((t) => t.status === k)).map(([k, l]) => {
                  const n = k === 'all' ? list.length : list.filter((t) => t.status === k).length;
                  return <button key={k} type="button" onClick={() => setFlt(k)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${flt === k ? 'bg-slate-900 text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{l} <span className={flt === k ? 'text-white/60' : 'text-slate-400'}>{n}</span></button>;
                })}
              </div>
            </div>)}
        </>)}
        <form onSubmit={submit} className={`card overflow-hidden ${creating ? '' : 'hidden'}`}>
          <div className="relative overflow-hidden bg-[#1c1512] px-6 py-5 text-white">
            <div className="pointer-events-none absolute -right-8 -top-12 h-44 w-44 rounded-full bg-orange-500/35 blur-2xl" />
            <button type="button" onClick={() => setCreating(false)} className="relative mb-2 inline-flex items-center gap-1 text-xs font-semibold text-orange-200 transition hover:text-white">← All tenders</button>
            <h2 className="relative text-xl font-extrabold tracking-tight">New tender</h2>
            <p className="relative text-sm text-slate-300">Choose the PDF and the company. The app reads the rest.</p>
            <ol className="relative mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
              {[['Tender PDF', files.length > 0], ['Company', !!f.company_id], ['Details', !!f.title]].map(([l, ok], i) => (
                <li key={l} className="flex items-center gap-2">
                  <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ring-2 transition ${ok ? 'bg-emerald-400 text-emerald-950 ring-emerald-200' : 'bg-white/15 text-white ring-white/30'}`}>{ok ? '✓' : i + 1}</span>
                  <span className={ok ? 'text-white' : 'text-white/70'}>{l}</span>{i < 2 && <span className="mx-1 h-px w-8 bg-white/30" />}
                </li>))}
            </ol>
          </div>

          <div className="space-y-6 p-6">
            {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</p>}

            {/* page 1 - PDF + overview */}
            <div className={next ? 'hidden' : ''}>
              <label className="label">Tender PDFs <span className="font-normal text-slate-400">(eligibility + annexures, up to 6)</span></label>
              <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); const l = [...e.dataTransfer.files].filter((x) => x.type === 'application/pdf').slice(0, 6); if (l.length) pick(l); }} className={`relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-2xl border-2 border-dashed px-5 py-7 transition ${drag ? 'scale-[1.01] border-orange-400 bg-orange-50' : ''} ${files.length ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/50'}`}>
                {reading && <span className="rb-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-indigo-200/60 to-transparent" />}
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl ${reading ? 'animate-pulse bg-indigo-100' : 'bg-white shadow'}`}>{reading ? '🔎' : files.length ? '📑' : '📄'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-800">{reading ? 'Reading the tender…' : files.length ? `${files.length} file${files.length > 1 ? 's' : ''} selected` : 'Drop the tender PDFs here, or click to choose'}</span>
                  <span className="block truncate text-xs text-slate-500">{files.length ? files.map((x) => x.name).join(' · ') : 'Title, tender number, deadline and EMD are filled in automatically'}</span>
                </span>
                {files.length > 0 && !reading && <span className="btn-ghost shrink-0">Change</span>}
                <input type="file" multiple accept=".pdf" required className="sr-only" onChange={(e) => pick([...e.target.files])} />
              </label>

              {meta?.duplicate_of && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">⚠ This tender number is already uploaded: <Link className="font-semibold underline" to={`/tenders/${meta.duplicate_of.id}`}>{meta.duplicate_of.title || `Tender #${meta.duplicate_of.id}`}</Link>. Upload again only if it is a different bid.</p>}
              {!next && (briefLoading || brief) && <div className="mt-3"><TenderSummary readonly tender={null} fallbackRef={f.rfe_number} blueprint={{ summary: brief }} status={briefLoading ? 'pending' : undefined} cachedNote={briefCached} onRefresh={rereadBrief} /></div>}
              {!next && !briefLoading && !brief && meta && (meta.organisation || meta.bid_deadline || meta.emd) && (
                <div className="mt-3 animate-fade-up rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4">
                  <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Found in the tender</div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {meta.organisation && <div className="rounded-xl bg-white p-3 ring-1 ring-slate-100"><div className="text-[11px] font-semibold uppercase text-slate-400">Issued by</div><div className="text-sm font-semibold text-slate-800">{meta.organisation}</div></div>}
                    {meta.bid_deadline && <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-100"><div className="text-[11px] font-semibold uppercase text-amber-600">⏰ Bid deadline</div><div className="text-sm font-bold text-amber-900">{meta.bid_deadline}</div></div>}
                    {meta.emd && (
                      <div className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-100 md:col-span-2">
                        <div className="text-[11px] font-semibold uppercase text-emerald-600">💰 EMD</div>
                        <ul className="mt-1 space-y-0.5 text-sm text-emerald-900">{meta.emd.split(/;\s*/).filter(Boolean).map((x, i) => <li key={i} className="flex gap-2"><span className="text-emerald-400">•</span>{x}</li>)}</ul>
                      </div>)}
                  </div>
                </div>)}
            </div>

            {/* the rest appears only after a PDF is chosen and read */}
            {reading && (
              <div className="space-y-4" aria-busy="true">
                <div className="skeleton h-12" /><div className="skeleton h-20" /><div className="grid gap-4 md:grid-cols-2"><div className="skeleton h-12" /><div className="skeleton h-12" /></div>
                <p className="text-center text-sm text-slate-400">The AI is reading the tender - the details will appear here in a moment…</p>
              </div>)}
            {files.length > 0 && !reading && !next && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-400">{briefLoading ? 'Reading the full details…' : 'Check the details above, then continue.'}</p>
                <button type="button" className="btn px-6" onClick={() => setNext(true)}>Next →</button>
              </div>)}
            {files.length > 0 && !reading && next && (<div className="animate-fade-up space-y-6">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-100">
              <span className="text-xl">📑</span>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-800">{files.map((x) => x.name).join(' · ')}</div><div className="text-xs text-slate-500">Details read from the tender</div></div>
              <button type="button" className="btn-ghost shrink-0" onClick={() => setNext(false)}>← Back</button>
            </div>

            {/* 2 - company */}
            <div>
              <label className="label">Bid as company <span className="text-rose-500">*</span></label>
              <CompanyPicker companies={companies} value={f.company_id} onChange={(v) => pickCompany({ target: { value: v } })} />
              {!companies.length && <p className="mt-2 text-sm text-slate-400">Add a company in the Company Vault first.</p>}
              <input tabIndex={-1} aria-hidden required value={f.company_id} onChange={() => {}} className="sr-only" />
              <p className="mt-2 text-xs text-slate-400">Eligibility is checked and every annexure is filled from this company's profile.</p>
            </div>

            {/* 3 - details */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2"><label className="label">Tender title{auto.title && <AI />}</label>
                <textarea className="input" rows={2} required value={f.title} onChange={set('title')} placeholder={reading ? 'Reading…' : 'Subject of the tender'} /></div>
              <div><label className="label">RFE / tender number{auto.rfe_number && <AI />}</label>
                <input className="input" value={f.rfe_number} onChange={set('rfe_number')} placeholder={reading ? 'Reading…' : ''} /></div>
              <div><label className="label">Bidder classification{auto.classification && <AI />}</label>
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
                  {['General', 'MSE', 'Startup'].map((v) => <button type="button" key={v} onClick={() => set('classification')({ target: { value: f.classification === v ? '' : v } })} className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition ${f.classification === v ? 'bg-white text-indigo-700 shadow' : 'text-slate-500 hover:text-slate-800'}`}>{v}</button>)}
                </div>
                {noType && !f.classification && <p className="mt-1 text-xs text-slate-500">Not set in this company's Vault profile (enterprise type / Udyam / DPIIT), so pick it here. Categories are suggested after the analysis.</p>}</div>
            </div>

            {/* 4 - what the bidder knows */}
            <div>
              <label className="label">What do you know about this tender? <span className="font-normal text-slate-400">(optional)</span></label>
              <textarea className="input" rows={3} maxLength={3000} value={f.user_notes} onChange={set('user_notes')} placeholder="e.g. deadline extended to 20 June, corrigendum issued, EMD exempt for us…" />
              <p className="mt-1 text-xs text-slate-400">Your note is saved with the tender and Tender Saathi treats it as more up to date than the PDF.</p>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-400">You can still change everything after uploading.</p>
              <button className="btn px-6" disabled={busy || reading}>{busy ? 'Uploading…' : reading ? 'Reading the tender…' : 'Upload tender →'}</button>
            </div>
            </div>)}
          </div>
        </form>
        {!creating && (() => {
          const shown = list.filter((t) => (flt === 'all' || t.status === flt) && (!q || [t.title, t.rfe_number, t.company_name].join(' ').toLowerCase().includes(q.toLowerCase())));
          if (!list.length) return (
            <div className="card px-6 py-16 text-center">
              <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-orange-100 to-amber-50 text-4xl ring-1 ring-orange-200/60">📄</div>
              <h2 className="mt-5 text-xl font-extrabold text-slate-900">No tenders yet</h2>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">Upload a tender PDF. The title and number are filled in for you, and the eligibility is checked against your company.</p>
              <button type="button" className="btn mt-6 px-6" onClick={() => setCreating(true)}>Upload your first tender →</button>
            </div>);
          if (!shown.length) return <div className="card px-6 py-12 text-center text-sm text-slate-500">No tenders match your search. <button type="button" className="font-semibold text-orange-600 underline" onClick={() => { setQ(''); setFlt('all'); }}>Clear filters</button></div>;
          return (
            <ul className="space-y-3">
              {shown.map((t) => (
                <li key={t.id}>
                  <Link to={`/tenders/${t.id}`} className="group relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-900/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-900/10 hover:ring-orange-200" style={{ boxShadow: '0 1px 2px rgba(15,23,42,.04)' }}>
                    <span className={`absolute inset-y-0 left-0 w-1 ${ACCENT[t.status] || 'bg-slate-300'}`} />
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-100 to-amber-50 text-sm font-extrabold text-orange-700 ring-1 ring-orange-200/60">{(t.company_name || t.title || '?').trim().slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="line-clamp-2 text-[15px] font-semibold text-slate-900" title={t.title}>{t.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{t.rfe_number || 'No tender number'}</span>
                        {t.company_name && <span className="inline-flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-slate-300" />{t.company_name}</span>}
                        {t.created_at && <span className="inline-flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-slate-300" />{fmtDate(t.created_at)}</span>}
                      </div>
                    </div>
                    <Status s={t.status} />
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-500 transition group-hover:translate-x-0.5 group-hover:bg-orange-500 group-hover:text-white">→</span>
                  </Link>
                </li>))}
            </ul>);
        })()}
      </main>
    </div>
  );
}
