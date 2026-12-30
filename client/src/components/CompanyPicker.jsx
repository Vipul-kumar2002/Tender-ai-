import { useEffect, useMemo, useRef, useState } from 'react';

const initials = (n) => (n || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Searchable company selector (works for a handful or for hundreds of companies).
export default function CompanyPicker({ companies, value, onChange, placeholder = 'Search and select the bidding company…' }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const input = useRef(null);
  const sel = companies.find((c) => String(c.id) === String(value));

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? companies.filter((c) => `${c.legal_name || ''} ${c.gstin || ''} ${c.pan || ''}`.toLowerCase().includes(n)) : companies;
  }, [companies, q]);

  useEffect(() => { setHi(0); }, [q, open]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    setTimeout(() => input.current?.focus(), 0);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const pick = (c) => { onChange(String(c.id)); setOpen(false); setQ(''); };
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list[hi]) pick(list[hi]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-xl border bg-white px-3 py-2.5 text-left transition ${open ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200 hover:border-indigo-300'}`}>
        {sel ? (
          <>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-extrabold text-white">{initials(sel.legal_name)}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{sel.legal_name || `Company #${sel.id} (unnamed)`}</span><span className="block truncate text-[11px] text-slate-400">{sel.gstin || sel.pan || 'no GSTIN yet'}</span></span>
          </>
        ) : <span className="flex-1 text-sm text-slate-400">{placeholder}</span>}
        <span className="text-xs text-slate-400">{companies.length} companies</span>
        <svg className={`h-4 w-4 shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-full animate-pop overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="border-b border-slate-100 p-2">
            <input ref={input} className="input" placeholder="Type a name, GSTIN or PAN…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} />
          </div>
          <ul role="listbox" className="max-h-64 overflow-y-auto p-1">
            {list.map((c, i) => {
              const on = String(c.id) === String(value);
              return (
                <li key={c.id} role="option" aria-selected={on} onMouseEnter={() => setHi(i)} onClick={() => pick(c)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${i === hi ? 'bg-indigo-50' : ''}`}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-extrabold text-white ${on ? 'bg-gradient-to-br from-indigo-500 to-violet-600' : 'bg-slate-300'}`}>{initials(c.legal_name)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800">{c.legal_name || `Company #${c.id} (unnamed)`}</span><span className="block truncate text-[11px] text-slate-400">{c.gstin || c.pan || 'no GSTIN yet'}</span></span>
                  {on && <span className="text-indigo-600">✓</span>}
                </li>);
            })}
            {!list.length && <li className="px-3 py-6 text-center text-sm text-slate-400">No company matches "{q}".</li>}
          </ul>
          <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-400">↑ ↓ to move · Enter to select · Esc to close</div>
        </div>)}
    </div>
  );
}
