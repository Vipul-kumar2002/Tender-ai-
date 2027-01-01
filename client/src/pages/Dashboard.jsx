import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import { setCompanyId } from '../lib/company';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import CountUp from '../components/CountUp';

const STATUS = {
  uploaded: ['Uploaded', 'pill-slate', 'Run analysis'],
  analyzing: ['Analyzing', 'pill-blue pill-live', 'View progress'],
  eligibility_ready: ['Eligibility ready', 'pill-amber', 'Review eligibility'],
  analyzed: ['Analyzed', 'pill-green', 'Open documents'],
  failed: ['Failed', 'pill-red', 'Retry'],
};
const VERDICT = {
  GO: ['Eligible', 'pill-green'],
  CONDITIONAL: ['Needs data', 'pill-amber'],
  NO_GO: ['Not eligible', 'pill-red'],
};

// Vault sections a company needs before a bid can be checked properly.
async function readiness(company) {
  const params = { company_id: company.id };
  const get = (p) => api.get(`/vault/${p}`, { params }).then((r) => r.data);
  const [profile, fin, cert, work, proj, docs] = await Promise.all(['profile', 'financials', 'certifications', 'workforce', 'projects', 'documents'].map(get));
  const checks = [
    ['Profile', !!(profile?.pan && profile?.gstin && profile?.registered_address)],
    ['3 years financials', fin.length >= 3],
    ['Certifications', cert.length > 0],
    ['Workforce', work.length > 0],
    ['Projects', proj.length > 0],
    ['Documents', docs.length > 0],
  ];
  const done = checks.filter(([, ok]) => ok).length;
  return { ...company, pct: Math.round((done / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([l]) => l) };
}

async function load() {
  const [tenders, companies, usage] = await Promise.all([
    api.get('/tenders').then((r) => r.data),
    api.get('/vault/companies').then((r) => Promise.all(r.data.map(readiness))),
    api.get('/usage/summary').then((r) => r.data).catch(() => null), // optional tile
  ]);
  // Eligibility of the bidding company, only for the recent tenders that already have criteria.
  const recent = await Promise.all(tenders.slice(0, 5).map(async (t) => {
    if (!['eligibility_ready', 'analyzed'].includes(t.status)) return t;
    try {
      const { data } = await api.get(`/tenders/${t.id}/fit`);
      return { ...t, fit: data.companies.find((c) => c.current) };
    } catch { return t; }
  }));
  return { tenders, recent, companies, usage };
}

const ICON = {
  tenders: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z',
  review: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  done: 'M5 13l4 4L19 7',
  ai: 'M13 10V3L4 14h7v7l9-11h-7z',
};
const Svg = ({ d, cls = 'h-5 w-5' }) => <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

function Stat({ label, value, hint, icon, tone, to }) {
  const inner = (
    <div className="group relative h-full overflow-hidden rounded-2xl bg-white p-5 ring-1 ring-slate-900/5 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-orange-900/10" style={{ boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 8px 24px -14px rgba(15,23,42,.14)' }}>
      <div className="flex items-start justify-between">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
        <span className={`grid h-10 w-10 place-items-center rounded-xl text-white shadow-md transition duration-300 group-hover:scale-110 group-hover:-rotate-6 ${tone}`}><Svg d={ICON[icon]} /></span>
      </div>
      <div className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900">{typeof value === 'number' ? <CountUp to={value} /> : value}</div>
      <div className="mt-1 text-xs text-slate-500">{hint}</div>
      <span className={`absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 transition duration-500 group-hover:scale-x-100 ${tone}`} />
    </div>
  );
  return to ? <Link to={to} className="block h-full">{inner}</Link> : inner;
}

// A circular progress ring for a company's vault completeness.
function Ring({ pct, size = 54 }) {
  const r = (size - 8) / 2; const c = 2 * Math.PI * r;
  const col = pct >= 80 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#f43f5e';
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90"><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth="5" /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)' }} /></svg>
      <span className="absolute text-[11px] font-extrabold text-slate-700">{pct}%</span>
    </span>
  );
}

const ACCENT = { uploaded: 'bg-slate-300', analyzing: 'bg-sky-400', eligibility_ready: 'bg-amber-400', analyzed: 'bg-emerald-500', failed: 'bg-rose-500' };
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const niceName = (email) => { const n = email.split('@')[0].replace(/[._-]+/g, ' ').trim(); return n.replace(/\b\w/g, (m) => m.toUpperCase()); };

export default function Dashboard() {
  const nav = useNavigate();
  const { user, isAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  const refresh = useCallback(() => {
    setErr('');
    load().then(setData).catch((e) => setErr(errMsg(e)));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const openVault = (id) => { setCompanyId(id); nav('/vault'); };

  const tenders = data?.tenders || [];
  const companies = data?.companies || [];
  const count = (s) => tenders.filter((t) => t.status === s).length;
  const tokens = data?.usage?.total?.total ?? 0;

  const steps = [
    { title: 'Fill your company vault', text: 'Profile, financials, certificates and projects.', done: companies.some((c) => c.pct >= 80), to: '/vault', cta: 'Open vault' },
    { title: 'Upload a tender PDF', text: 'Title and number are read automatically.', done: tenders.length > 0, to: '/tenders?new=1', cta: 'Upload tender' },
    { title: 'Check eligibility', text: 'See what you meet and what is missing.', done: tenders.some((t) => ['eligibility_ready', 'analyzed'].includes(t.status)), to: tenders[0] ? `/tenders/${tenders[0].id}` : '/tenders', cta: 'Check now' },
    { title: 'Generate annexures', text: 'Auto-filled forms, ready to review.', done: count('analyzed') > 0, to: tenders[0] ? `/tenders/${tenders[0].id}` : '/tenders', cta: 'Continue' },
  ];
  const next = steps.findIndex((s) => !s.done);
  const doneN = steps.filter((s) => s.done).length;

  return (
    <div className="app-bg min-h-screen sb-pad">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        {/* welcome banner */}
        <div className="relative overflow-hidden rounded-3xl bg-[#1c1512] px-7 py-8 text-white shadow-xl shadow-orange-900/10">
          <div aria-hidden className="animate-float pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-orange-500/35 blur-3xl" />
          <div aria-hidden className="animate-float-slow pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-amber-400/20 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
          <div className="relative flex flex-wrap items-center justify-between gap-5">
            <div>
              <div className="text-sm font-medium text-orange-200">{greeting()} 👋</div>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{niceName(user.email)}</h1>
              <p className="mt-1.5 text-sm text-slate-300">{next === -1 ? 'All set. Upload a new tender whenever you are ready.' : data ? `Next step: ${steps[next].title.toLowerCase()}.` : 'Loading your workspace…'}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/tenders?new=1" className="hm-btn rounded-xl px-5 py-2.5 text-sm font-bold text-white">+ New tender</Link>
              <Link to="/vault" className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-semibold ring-1 ring-white/20 transition hover:bg-white/20">Company vault</Link>
            </div>
          </div>
        </div>

        {err && <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600"><span>Could not load the dashboard: {err}</span><button className="btn-ghost" onClick={refresh}>Try again</button></div>}
        {!data && !err && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-32" />)}</div>}

        {data && (<>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Tenders" value={tenders.length} hint={`${count('analyzing')} in progress · ${count('failed')} failed`} icon="tenders" tone="bg-gradient-to-br from-orange-500 to-amber-500" to="/tenders" />
            <Stat label="Ready to review" value={count('eligibility_ready')} hint="Eligibility checked" icon="review" tone="bg-gradient-to-br from-amber-500 to-yellow-500" to="/tenders" />
            <Stat label="Completed" value={count('analyzed')} hint="Annexures generated" icon="done" tone="bg-gradient-to-br from-emerald-500 to-teal-500" to="/tenders" />
            <Stat label="AI tokens" value={tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : tokens} hint={`Last 30 days · ${data.usage?.total?.calls ?? 0} calls`} icon="ai" tone="bg-gradient-to-br from-sky-500 to-cyan-500" to="/usage" />
          </div>

          {next !== -1 && (
            <section className="card p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="font-bold">Getting started</h2><p className="text-xs text-slate-500">{doneN} of {steps.length} steps done</p></div>
                <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-700" style={{ width: `${(doneN / steps.length) * 100}%` }} /></div>
              </div>
              <ol className="relative grid gap-3 md:grid-cols-4">
                <div aria-hidden className="absolute left-[12%] right-[12%] top-[1.1rem] hidden h-px bg-slate-200 md:block" />
                {steps.map((s, i) => (
                  <li key={s.title} className={`relative flex flex-col rounded-2xl p-4 ring-1 transition ${i === next ? 'bg-orange-50/70 ring-orange-200' : 'bg-white ring-slate-100'}`}>
                    <span className={`relative grid h-9 w-9 place-items-center rounded-full text-sm font-bold ring-4 ring-white ${s.done ? 'bg-emerald-500 text-white' : i === next ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white' : 'bg-slate-200 text-slate-500'}`}>{s.done ? '✓' : i + 1}</span>
                    <div className="mt-3 text-sm font-semibold text-slate-800">{s.title}</div>
                    <p className="flex-1 text-xs leading-relaxed text-slate-500">{s.text}</p>
                    {i === next && <Link to={s.to} className="btn mt-3">{s.cta} →</Link>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className="grid items-start gap-6 lg:grid-cols-3">
            <section className="card overflow-hidden lg:col-span-2">
              <div className="flex items-center justify-between px-6 py-4">
                <h2 className="font-bold">Recent tenders</h2>
                <Link to="/tenders" className="text-sm font-semibold text-orange-600 hover:underline">View all →</Link>
              </div>
              <ul className="divide-y divide-slate-100">
                {data.recent.map((t) => {
                  const [label, cls, action] = STATUS[t.status] || [t.status, 'pill-slate', 'Open'];
                  const fit = t.fit && VERDICT[t.fit.verdict];
                  return (
                    <li key={t.id} className="group relative flex flex-wrap items-center gap-4 px-6 py-4 transition hover:bg-orange-50/40">
                      <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${ACCENT[t.status] || 'bg-slate-300'}`} />
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-100 to-amber-50 text-sm font-extrabold text-orange-700 ring-1 ring-orange-200/60">{(t.company_name || t.title || '?').trim().slice(0, 1).toUpperCase()}</span>
                      <div className="min-w-0 flex-1 basis-60">
                        <div className="line-clamp-2 text-sm font-semibold text-slate-800" title={t.title}>{t.title}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{t.rfe_number || 'No tender number'} · {t.company_name || 'No company'}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={`pill ${cls}`}>{label}</span>
                          {fit && <span className={`pill ${fit[1]}`}>{fit[0]} · {t.fit.score}%</span>}
                        </div>
                      </div>
                      <Link to={`/tenders/${t.id}`} className="btn-ghost transition group-hover:border-orange-300 group-hover:text-orange-700">{action} →</Link>
                    </li>
                  );
                })}
                {!tenders.length && <li className="px-6 py-12 text-center text-sm text-slate-400"><div className="text-4xl">🗂️</div><p className="mt-2">No tenders yet.</p><Link to="/tenders?new=1" className="btn mt-4 inline-flex">Upload your first tender →</Link></li>}
              </ul>
            </section>

            <section className="card p-5">
              <h2 className="font-bold">Company readiness</h2>
              <p className="mb-4 text-xs text-slate-500">How complete each vault is</p>
              <ul className="max-h-[28rem] space-y-3 overflow-y-auto">
                {companies.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => openVault(c.id)} className="flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:bg-orange-50/50 hover:ring-orange-200">
                      <Ring pct={c.pct} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-800">{c.legal_name || `Company #${c.id} (unnamed)`}</span>
                        <span className="mt-0.5 block text-xs leading-snug text-slate-500">{c.missing.length ? `${isAdmin ? 'Add' : 'Missing'}: ${c.missing.join(', ')}` : 'All sections filled'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>)}
      </main>
    </div>
  );
}
