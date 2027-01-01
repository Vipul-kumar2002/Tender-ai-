import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../lib/api';
import Logo from '../components/Logo';

const Icon = ({ d }) => <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const EYE = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10 3a3 3 0 100-6 3 3 0 000 6z';
const EYE_OFF = 'M3 3l18 18M10.6 6.2A9.7 9.7 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.2 3.9M6.6 6.7C3.7 8.5 2 12 2 12s4 7 10 7a9.6 9.6 0 004.1-.9M9.9 9.9a3 3 0 004.2 4.2';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(email, password); nav('/'); } catch (x) { setError(errMsg(x)); setShake((n) => n + 1); } finally { setBusy(false); }
  };
  const field = 'w-full rounded-xl border border-white/10 bg-white/[0.05] py-3 px-4 text-[15px] text-white placeholder-slate-500 outline-none transition focus:border-orange-400/60 focus:bg-white/[0.08] focus:ring-4 focus:ring-orange-500/15';

  return (
    <div className="grid min-h-screen place-items-center bg-[#120d0a] p-6 text-white">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 flex justify-center"><Logo size={40} light /></Link>
        <form key={shake} onSubmit={submit} className={`space-y-5 rounded-2xl border border-white/10 bg-white/[0.05] p-7 ${shake ? 'lg-shake' : ''}`}>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-400">Sign in to continue.</p>
          </div>
          {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">{error}</p>}
          <div>
            <label htmlFor="em" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">Email</label>
            <input id="em" className={field} type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div>
            <label htmlFor="pw" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">Password</label>
            <div className="relative">
              <input id="pw" className={`${field} pr-12`} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShow((x) => !x)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"><Icon d={show ? EYE_OFF : EYE} /></button>
            </div>
          </div>
          <button className="hm-btn flex w-full items-center justify-center gap-2 rounded-xl py-3 text-base font-bold text-white disabled:opacity-70" disabled={busy}>
            {busy ? (<><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Signing in…</>) : 'Sign in'}
          </button>
        </form>
        <p className="mt-5 text-center text-sm"><Link to="/" className="text-slate-400 transition hover:text-orange-300">← Back to home</Link></p>
      </div>
    </div>
  );
}
