import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';

export default function Header() {
  const { user, logout } = useAuth();
  const cls = ({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`;
  const initials = (user.email || '?').slice(0, 2).toUpperCase();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/75 px-6 py-3 backdrop-blur-xl animate-fade-in">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="flex gap-1 rounded-xl bg-slate-100/80 p-1">
            <NavLink to="/" end className={cls}>Dashboard</NavLink>
            <NavLink to="/vault" className={cls}>Company Vault</NavLink>
            <NavLink to="/tenders" className={cls}>Tenders</NavLink>
            <NavLink to="/agents" className={cls}>AI Agents</NavLink>
            <NavLink to="/usage" className={cls}>AI Usage</NavLink>
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-full text-xs font-bold text-white" style={{ backgroundImage: 'linear-gradient(135deg,#6366f1,#06b6d4)' }}>{initials}</span>
            <div className="leading-tight"><div className="font-semibold text-slate-800">{user.email}</div><div className="text-xs capitalize text-slate-500">{user.role?.replace('_', ' ')}</div></div>
          </div>
          <button className="btn-ghost" onClick={logout}>Sign out</button>
        </div>
      </div>
    </header>
  );
}
