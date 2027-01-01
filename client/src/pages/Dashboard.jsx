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

function Stat({ label, value, hint, color }) {
  return (
    <div className="card relative overflow-hidden p-5">
      <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${color} opacity-20 blur-xl`} />
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-4xl font-extrabold tracking-tight">{typeof value === 'number' ? <CountUp to={value} /> : value}</div>
      <div className="mt-1 text-xs text-slate-400">{hint}</div>
    </div>
  );
}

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
    { title: 'Upload a tender PDF', text: 'Title and number are read automatically.', done: tenders.length > 0, to: '/tenders', cta: 'Upload tender' },
    { title: 'Check eligibility', text: 'See what you meet and what is missing.', done: tenders.some((t) => ['eligibility_ready', 'analyzed'].includes(t.status)), to: tenders[0] ? `/tenders/${tenders[0].id}` : '/tenders', cta: 'Check now' },
    { title: 'Generate annexures', text: 'Auto-filled forms, ready to review.', done: count('analyzed') > 0, to: tenders[0] ? `/tenders/${tenders[0].id}` : '/tenders', cta: 'Continue' },
  ];
  const next = steps.findIndex((s) => !s.done);

  return (
    <div className="app-bg min-h-screen lg:pl-64">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-6 text-white">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Welcome, {user.email.split('@')[0]} 👋</h1>
            <p className="text-sm text-white/80">{next === -1 ? 'All set. Upload a new tender whenever you are ready.' : data ? `Next step: ${steps[next].title.toLowerCase()}.` : 'Loading your workspace…'}</p>
          </div>
          <div className="flex gap-2">
            <Link to="/tenders" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow transition hover:-translate-y-0.5">+ New tender</Link>
            <Link to="/vault" className="rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold ring-1 ring-white/30 transition hover:bg-white/25">Company vault</Link>
          </div>
        </div>

        {err && <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600"><span>Could not load the dashboard: {err}</span><button className="btn-ghost" onClick={refresh}>Try again</button></div>}
        {!data && !err && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28" />)}</div>}

        {data && (<>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Tenders" value={tenders.length} hint={`${count('analyzing')} in progress · ${count('failed')} failed`} color="from-indigo-500 to-violet-500" />
            <Stat label="Ready to review" value={count('eligibility_ready')} hint="Eligibility checked" color="from-amber-500 to-orange-500" />
            <Stat label="Completed" value={count('analyzed')} hint="Annexures generated" color="from-emerald-500 to-teal-500" />
            <Stat label="AI tokens" value={tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : tokens} hint={`Last 30 days · ${data.usage?.total?.calls ?? 0} calls`} color="from-sky-500 to-cyan-500" />
          </div>

          {next !== -1 && (
            <section className="card p-6">
              <h2 className="mb-4 font-bold">Getting started</h2>
              <ol className="grid gap-3 md:grid-cols-4">
                {steps.map((s, i) => (
                  <li key={s.title} className={`flex flex-col rounded-xl p-4 ring-1 ${i === next ? 'bg-indigo-50 ring-indigo-200' : 'bg-slate-50 ring-slate-100'}`}>
                    <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${s.done ? 'bg-emerald-500 text-white' : i === next ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-500'}`}>{s.done ? '✓' : i + 1}</span>
                    <div className="mt-3 text-sm font-semibold text-slate-800">{s.title}</div>
                    <p className="flex-1 text-xs text-slate-500">{s.text}</p>
                    {i === next && <Link to={s.to} className="btn mt-3">{s.cta} →</Link>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className="grid items-start gap-6 lg:grid-cols-3">
            <section className="card overflow-hidden lg:col-span-2">
              <div className="flex items-center justify-between px-5 py-4">
                <h2 className="font-bold">Recent tenders</h2>
                <Link to="/tenders" className="text-sm font-semibold text-indigo-600 hover:underline">View all</Link>
              </div>
              <ul className="divide-y divide-slate-100">
                {data.recent.map((t) => {
                  const [label, cls, action] = STATUS[t.status] || [t.status, 'pill-slate', 'Open'];
                  const fit = t.fit && VERDICT[t.fit.verdict];
                  return (
                    <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                      <div className="min-w-0 flex-1 basis-64">
                        <div className="line-clamp-2 text-sm font-semibold text-slate-800" title={t.title}>{t.title}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{t.rfe_number || 'No tender number'} · {t.company_name || 'No company'}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={`pill ${cls}`}>{label}</span>
                          {fit && <span className={`pill ${fit[1]}`}>{fit[0]} · {t.fit.score}%</span>}
                        </div>
                      </div>
                      <Link to={`/tenders/${t.id}`} className="btn-ghost">{action} →</Link>
                    </li>
                  );
                })}
                {!tenders.length && <li className="px-5 py-10 text-center text-sm text-slate-400"><div className="text-3xl">🗂️</div>No tenders yet. <Link to="/tenders" className="font-semibold text-indigo-600 underline">Upload your first one</Link>.</li>}
              </ul>
            </section>

            <section className="card p-5">
              <h2 className="font-bold">Company readiness</h2>
              <p className="mb-4 text-xs text-slate-500">How complete each vault is</p>
              <ul className="max-h-[28rem] space-y-3 overflow-y-auto">
                {companies.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => openVault(c.id)} className="w-full rounded-xl p-3 text-left ring-1 ring-slate-100 transition hover:bg-indigo-50/50 hover:ring-indigo-200">
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-800"><span className="truncate">{c.legal_name || `Company #${c.id} (unnamed)`}</span><span>{c.pct}%</span></span>
                      <span className="mt-2 block h-2 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${c.pct >= 80 ? 'bg-emerald-500' : c.pct >= 40 ? 'bg-amber-400' : 'bg-rose-400'}`} style={{ width: `${Math.max(3, c.pct)}%` }} /></span>
                      <span className="mt-1.5 block text-xs text-slate-500">{c.missing.length ? `${isAdmin ? 'Add' : 'Missing'}: ${c.missing.join(', ')}` : 'All sections filled'}</span>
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
