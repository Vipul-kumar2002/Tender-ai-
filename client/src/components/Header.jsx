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

const Icon = ({ d, className = 'h-[18px] w-[18px]' }) => (
  <svg className={`${className} shrink-0`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

// One row of the menu. `active` = the gradient pill with a glow and a bright bar on the left edge.
const rowCls = (active) => `group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-all duration-200 ${active ? 'text-white' : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'}`;
const pillStyle = { backgroundImage: 'linear-gradient(135deg,rgba(249,115,22,.95),rgba(251,146,60,.95))', boxShadow: '0 10px 24px -10px rgba(249,115,22,.9), inset 0 1px 0 rgba(255,255,255,.18)' };
const Tile = ({ active, children }) => (
  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition ${active ? 'bg-white/20 text-white' : 'bg-white/[0.06] text-slate-300 group-hover:bg-white/10 group-hover:text-white'}`}>{children}</span>
);
const Bar = () => <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-cyan-300 shadow-[0_0_10px_2px_rgba(103,232,249,.7)]" />;

// "Masters" opens a short list (Document Master, ...). It stays open while you are inside one.
function MastersMenu({ onGo, collapsed, onExpand }) {
  const loc = useLocation();
  const inside = loc.pathname.startsWith('/masters');
  const [open, setOpen] = useState(inside);
  useEffect(() => { if (inside) setOpen(true); }, [inside]);
  return (
    <div>
      <button type="button" title={collapsed ? 'Masters' : undefined} onClick={() => { if (collapsed) { onExpand(); setOpen(true); } else setOpen((o) => !o); }} aria-expanded={!collapsed && open} className={`${rowCls(inside && (collapsed || !open))} w-full text-left`} style={inside && (collapsed || !open) ? pillStyle : undefined}>
        {inside && (collapsed || !open) && <Bar />}
        <Tile active={inside && (collapsed || !open)}><Icon d={I.masters} /></Tile>
        {!collapsed && <span className="flex-1">Masters</span>}
        {!collapsed && <svg className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19 9l-7 7-7-7" /></svg>}
      </button>
      {open && !collapsed && (
        <div className="relative ml-[1.15rem] mt-1 space-y-0.5 border-l border-white/10 pl-3">
          {MASTERS.map(([to, label]) => (
            <NavLink key={to} to={to} onClick={onGo} className={({ isActive }) => `relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition ${isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'}`}>
              {({ isActive }) => (<>
                <span className={`h-1.5 w-1.5 rounded-full transition ${isActive ? 'bg-cyan-300 shadow-[0_0_8px_2px_rgba(103,232,249,.6)]' : 'bg-slate-500'}`} />{label}
              </>)}
            </NavLink>))}
        </div>)}
    </div>
  );
}

function Links({ onGo, collapsed = false, onExpand }) {
  const { isAdmin } = useAuth();
  return (
    <nav className="sb-scroll flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
      {GROUPS.filter(([, , adminOnly]) => !adminOnly || isAdmin).map(([title, items, adminOnly]) => (
        <div key={title}>
          <div className="mb-2 flex items-center gap-2 px-2.5">
            {!collapsed && <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{title}</span>}
            <span className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" />
          </div>
          <div className="space-y-1">
            {adminOnly ? <MastersMenu onGo={onGo} collapsed={collapsed} onExpand={onExpand} /> : items.map(([to, label, icon, end]) => (
              <NavLink key={to} to={to} end={end} onClick={onGo} title={collapsed ? label : undefined} className={({ isActive }) => rowCls(isActive)} style={({ isActive }) => (isActive ? pillStyle : undefined)}>
                {({ isActive }) => (<>
                  {isActive && <Bar />}
                  <Tile active={isActive}><Icon d={I[icon]} /></Tile>
                  {!collapsed && <span className="truncate">{label}</span>}
                </>)}
              </NavLink>))}
          </div>
        </div>))}
    </nav>
  );
}

function UserCard({ user, logout, collapsed = false }) {
  const initials = (user.email || '?').slice(0, 2).toUpperCase();
  return (
    <div className="p-3">
      {collapsed ? (
        <div className="flex flex-col items-center gap-2">
          <span className="relative grid h-10 w-10 place-items-center rounded-full text-xs font-bold text-white ring-2 ring-white/20" style={{ backgroundImage: 'linear-gradient(135deg,#f97316,#f59e0b)' }} title={user.email}>{initials}<span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#231b16]" /></span>
          <button type="button" onClick={logout} title="Sign out" aria-label="Sign out" className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 transition hover:border-rose-300/30 hover:bg-rose-500/15 hover:text-rose-200">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>
          </button>
        </div>
      ) : (
      <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold text-white ring-2 ring-white/20" style={{ backgroundImage: 'linear-gradient(135deg,#f97316,#f59e0b)' }}>
            {initials}
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#231b16]" title="Signed in" />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold text-white" title={user.email}>{user.email}</div>
            <span className="mt-1 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-semibold capitalize tracking-wide text-indigo-200">{user.role?.replace('_', ' ')}</span>
          </div>
        </div>
        <button type="button" onClick={logout} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-rose-300/30 hover:bg-rose-500/15 hover:text-rose-200">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>Sign out
        </button>
      </div>)}
    </div>
  );
}

// The dark panel itself, used by the desktop sidebar and the mobile drawer.
function Panel({ children, className = '' }) {
  return (
    <div className={`sb-panel relative flex h-full flex-col overflow-hidden ${className}`}>
      <div aria-hidden className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-indigo-500/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-cyan-400/15 blur-3xl" />
      <div className="relative flex h-full flex-col">{children}</div>
    </div>
  );
}

// Left sidebar on desktop; a dark top bar with a slide-in menu on small screens.
export default function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState(() => localStorage.getItem('sidebar_mini') === '1'); // desktop: icons only
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    localStorage.setItem('sidebar_mini', mini ? '1' : '0');
    document.documentElement.style.setProperty('--sb-w', mini ? '5rem' : '16rem');
  }, [mini]);
  return (
    <>
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-white/5 shadow-[4px_0_30px_-12px_rgba(15,12,60,.55)] transition-[width] duration-300 lg:block ${mini ? 'w-20' : 'w-64'}`}>
        <Panel>
          <div className={`pb-4 pt-5 ${mini ? 'flex justify-center px-2' : 'px-5'}`}><Logo light text={!mini} /></div>
          <Links collapsed={mini} onExpand={() => setMini(false)} />
          <UserCard user={user} logout={logout} collapsed={mini} />
        </Panel>
        <button type="button" onClick={() => setMini((m) => !m)} title={mini ? 'Expand sidebar' : 'Minimise sidebar'} aria-label={mini ? 'Expand sidebar' : 'Minimise sidebar'}
          className="absolute -right-3 top-7 grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:bg-indigo-600 hover:text-white">
          <svg className={`h-3.5 w-3.5 transition-transform duration-300 ${mini ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
      </aside>

      <header className="sb-panel sticky top-0 z-30 flex items-center justify-between border-b border-white/10 px-4 py-3 lg:hidden">
        <Logo size={32} light />
        <button type="button" className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-white transition hover:bg-white/20" aria-label="Open menu" onClick={() => setOpen(true)}>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      </header>

      <div className={`fixed inset-0 z-50 lg:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
        <div className={`absolute inset-0 bg-slate-950/50 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} onClick={() => setOpen(false)} />
        <aside className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl transition-transform duration-300 ease-out ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <Panel>
            <div className="flex items-center justify-between px-5 pb-4 pt-5">
              <Logo light />
              <button type="button" className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-slate-200 transition hover:bg-white/20" aria-label="Close menu" onClick={() => setOpen(false)}>✕</button>
            </div>
            <Links onGo={() => setOpen(false)} />
            <UserCard user={user} logout={logout} />
          </Panel>
        </aside>
      </div>
    </>
  );
}
