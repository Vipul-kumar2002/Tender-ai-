import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../lib/api';
import Logo from '../components/Logo';

const FEATURES = [
  ['Read any tender', 'Upload NICSI, GeM or eProcure PDFs. Eligibility and annexures are extracted for you.'],
  ['Check compliance', 'Every criterion is matched against your Company Vault, with clear gaps and shortfalls.'],
  ['Fill on the original form', 'Annexures are filled directly on the tender PDF, ready for signature.'],
];

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(email, password); nav('/'); } catch (x) { setError(errMsg(x)); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-indigo-600/40 blur-3xl animate-float" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] rounded-full bg-cyan-500/30 blur-3xl animate-float-slow" />
        <div className="pointer-events-none absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="relative animate-fade-in"><Logo size={42} light /></div>
        <div className="relative max-w-md">
          <h2 className="animate-fade-up text-4xl font-extrabold leading-tight tracking-tight">Win more tenders with <span className="text-cyan-300">less paperwork.</span></h2>
          <ul className="mt-10 space-y-6">
            {FEATURES.map(([t, d], i) => (
              <li key={t} className="flex gap-4 animate-fade-up" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-sm font-bold ring-1 ring-white/20">{i + 1}</span>
                <div><div className="font-semibold">{t}</div><p className="text-sm leading-relaxed text-slate-300">{d}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">AI-assisted bid preparation. Always review before you submit.</p>
      </aside>

      <main className="app-bg grid place-items-center p-6">
        <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-8">
          <div className="lg:hidden"><Logo /></div>
          <div><h1 className="text-2xl font-extrabold tracking-tight">Welcome back</h1><p className="mt-1 text-sm text-slate-500">Sign in to manage your tenders and Company Vault.</p></div>
          {error && <p className="animate-pop rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <div><label className="label">Email</label><input className="input" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div><label className="label">Password</label><input className="input" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <button className="btn w-full py-2.5" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </main>
    </div>
  );
}
