import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';

const I = {
  dash: 'M3 12l9-9 9 9M5 10v10a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V10',
  tenders: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z',
  vault: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6',
  agents: 'M12 2v3m-7 4h14a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2zm4 4h.01M15 13h.01M9 21h6',
  usage: 'M4 20V10m6 10V4m6 16v-7m4 7H2',
  masters: 'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4M10 16v4',
};
const GROUPS = [
  ['Workspace', [['/', 'Dashboard', 'dash', true], ['/tenders', 'Tenders', 'tenders'], ['/vault', 'Company Vault', 'vault']]],
  ['AI', [['/agents', 'AI Agents', 'agents'], ['/usage', 'AI Usage', 'usage']]],
  ['Setup', [['/masters', 'Masters', 'masters']], true],
];

const MASTERS = [['/masters/documents', 'Document Master'], ['/masters/companies', 'Company Master']];

// "Masters" opens a short list (Document Master, ...). It stays open while you are inside one.
function MastersMenu({ onGo }) {
  const loc = useLocation();
  const inside = loc.pathname.startsWith('/masters');
  const [open, setOpen] = useState(inside);
  useEffect(() => { if (inside) setOpen(true); }, [inside]);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${inside ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-700'}`}>
        <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={I.masters} /></svg>
        <span className="flex-1">Masters</span>
        <svg className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19 9l-7 7-7-7" /></svg>
      </button>
      {open && (
        <div className="ml-5 mt-1 space-y-1 border-l border-slate-200 pl-3">
          {MASTERS.map(([to, label]) => (
            <NavLink key={to} to={to} onClick={onGo}
              className={({ isActive }) => `block rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-700'}`}>{label}</NavLink>))}
        </div>)}
    </div>
  );
}

function Links({ onGo }) {
  const { isAdmin } = useAuth();
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {GROUPS.filter(([, , adminOnly]) => !adminOnly || isAdmin).map(([title, items, adminOnly]) => (
        <div key={title}>
          <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</div>
          <div className="space-y-1">
            {adminOnly ? <MastersMenu onGo={onGo} /> : items.map(([to, label, icon, end]) => (
              <NavLink key={to} to={to} end={end} onClick={onGo}
                className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'text-white shadow-md' : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-700'}`}
                style={({ isActive }) => (isActive ? { backgroundImage: 'linear-gradient(135deg,#4f46e5,#7c3aed)', boxShadow: '0 8px 16px -8px rgba(79,70,229,.6)' } : undefined)}>
                <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={I[icon]} /></svg>
                {label}
              </NavLink>))}
          </div>
        </div>))}
    </nav>
  );
}

function UserCard({ user, logout }) {
  const initials = (user.email || '?').slice(0, 2).toUpperCase();
  return (
    <div className="border-t border-slate-200/70 p-3">
      <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ backgroundImage: 'linear-gradient(135deg,#6366f1,#06b6d4)' }}>{initials}</span>
        <div className="min-w-0 leading-tight"><div className="truncate text-sm font-semibold text-slate-800" title={user.email}>{user.email}</div><div className="text-xs capitalize text-slate-500">{user.role?.replace('_', ' ')}</div></div>
      </div>
      <button className="btn-ghost mt-2 w-full" onClick={logout}>
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>Sign out
      </button>
    </div>
  );
}

// Left sidebar on desktop; a top bar with a slide-in menu on small screens.
export default function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200/70 bg-white/85 backdrop-blur-xl lg:flex">
        <div className="px-5 py-5"><Logo /></div>
        <Links />
        <UserCard user={user} logout={logout} />
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Logo size={32} />
        <button className="btn-ghost !px-2.5" aria-label="Open menu" onClick={() => setOpen(true)}>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between px-5 py-5"><Logo /><button className="text-slate-400 hover:text-slate-700" aria-label="Close menu" onClick={() => setOpen(false)}>✕</button></div>
            <Links onGo={() => setOpen(false)} />
            <UserCard user={user} logout={logout} />
          </aside>
        </div>)}
    </>
  );
}
