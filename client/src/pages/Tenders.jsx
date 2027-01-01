import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import Header from '../components/Header';
import CountUp from '../components/CountUp';
import CompanyPicker from '../components/CompanyPicker';
import TenderSummary from '../components/TenderSummary';

const STATUS = { analyzed: ['Analyzed', 'pill-green'], analyzing: ['Analyzing', 'pill-blue pill-live'], failed: ['Failed', 'pill-red'], uploaded: ['Uploaded', 'pill-slate'] };
// Suggest the bidder classification from the company's declarations (same rule as the server).
const classify = (m = {}) => {
  const e = String(m.enterprise_type || '').toLowerCase();
  if (/startup|start-up/.test(e) || String(m.dpiit_no || '').trim()) return 'Startup';
  if (/micro|small|medium|mse/.test(e) || String(m.udyam_registration_no || '').trim()) return 'MSE';
  if (/large|general/.test(e)) return 'General';
  return '';
};
const AI = () => <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-violet-200">✨ auto-filled</span>;

const Status = ({ s }) => { const [l, c] = STATUS[s] || [s, 'pill-slate']; return <span className={`pill ${c}`}>{l}</span>; };

export default function Tenders() {
  const nav = useNavigate();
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
    <div className="app-bg min-h-screen lg:pl-64">
      <Header />
      <main className="page mx-auto max-w-5xl space-y-6 p-6">
        <div className={`grid gap-4 sm:grid-cols-3 ${next ? 'hidden' : ''}`}>
          {[['Total tenders', list.length, 'from-indigo-500 to-violet-500'], ['Analyzed', list.filter((t) => t.status === 'analyzed').length, 'from-emerald-500 to-teal-500'], ['In progress', list.filter((t) => t.status === 'analyzing').length, 'from-sky-500 to-cyan-500']].map(([l, n, g], i) => (
            <div key={l} className="card relative overflow-hidden p-5" style={{ animationDelay: `${i * 0.07}s` }}>
              <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${g} opacity-20 blur-xl`} />
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div>
              <div className="mt-1 text-4xl font-extrabold tracking-tight"><CountUp to={n} /></div>
            </div>
          ))}
        </div>
        <form onSubmit={submit} className="card overflow-hidden">
          <div className="relative overflow-hidden bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-5 text-white">
            <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10 blur-xl" />
            <h2 className="text-xl font-extrabold tracking-tight">New tender</h2>
            <p className="text-sm text-white/80">Choose the PDF and the company. The app reads the rest.</p>
            <ol className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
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
              <label className={`relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-2xl border-2 border-dashed px-5 py-5 transition ${files.length ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/50'}`}>
                {reading && <span className="rb-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-indigo-200/60 to-transparent" />}
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl ${reading ? 'animate-pulse bg-indigo-100' : 'bg-white shadow'}`}>{reading ? '🔎' : files.length ? '📑' : '📄'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-800">{reading ? 'Reading the tender…' : files.length ? `${files.length} file${files.length > 1 ? 's' : ''} selected` : 'Click to choose the tender PDFs'}</span>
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
        <div className={`card overflow-x-auto ${next ? 'hidden' : ''}`}>
          <table className="tbl">
            <thead><tr><th>Title</th><th>Company</th><th>RFE no.</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id} className="border-t"><td>{t.title}</td><td><span className="pill pill-blue">{t.company_name || '—'}</span></td><td>{t.rfe_number || '—'}</td><td><Status s={t.status} /></td>
                  <td className="px-3 py-2 text-right"><Link className="btn-ghost" to={`/tenders/${t.id}`}>Open</Link></td></tr>
              ))}
              {!list.length && <tr><td colSpan={5} className="py-10 text-center text-slate-400"><div className="text-3xl">🗂️</div>No tenders yet. Upload your first one above.</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
