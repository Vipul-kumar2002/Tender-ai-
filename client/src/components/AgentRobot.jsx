import { useEffect, useId, useRef, useState } from 'react';

// Colour themes per state (the design: teal = working, green = done, grey = sleeping, rose = stopped,
// then amber / orange / red / crimson as the robot gets more and more annoyed).
const T = (a1, a2, a3, og1, og2, rg1, rg2, hg1, hg2, hg3, stroke, secondary, tipFill, tipStroke, shadow, eye, pupil, bubble) => ({ a1, a2, a3, og1, og2, rg1, rg2, hg1, hg2, hg3, stroke, secondary, tipFill, tipStroke, shadow, eye, pupil, bubble });
const THEMES = {
  working: T('#2DD4BF', '#10B981', '#059669', '#5EEAD4', '#10B981', '#5EEAD4', '#059669', '#10B981', '#2DD4BF', '#059669', '#10B981', '#2DD4BF', '#5EEAD4', '#059669', '#0F172A', '#5EEAD4', '#FFFFFF'),
  done: T('#34D399', '#10B981', '#047857', '#6EE7B7', '#10B981', '#6EE7B7', '#059669', '#10B981', '#34D399', '#047857', '#10B981', '#34D399', '#6EE7B7', '#047857', '#0F172A', '#34D399', '#FFFFFF'),
  sleeping: T('#CBD5E1', '#94A3B8', '#64748B', '#CBD5E1', '#94A3B8', '#94A3B8', '#64748B', '#94A3B8', '#CBD5E1', '#64748B', '#94A3B8', '#94A3B8', '#CBD5E1', '#64748B', '#0F172A', '#94A3B8', '#E2E8F0'),
  stopped: T('#FDA4AF', '#E11D48', '#64748B', '#FDBA74', '#E11D48', '#FDA4AF', '#64748B', '#E11D48', '#94A3B8', '#475569', '#E11D48', '#94A3B8', '#FBBF24', '#9F1239', '#1E293B', '#FB7185', '#FFE4E6'),
  annoyed: T('#FBBF24', '#F59E0B', '#B45309', '#FEF08A', '#F59E0B', '#FDE68A', '#B45309', '#F59E0B', '#FBBF24', '#B45309', '#F59E0B', '#FBBF24', '#FDE047', '#B45309', '#D97706', '#FBBF24', '#FEF9C3', '#D97706'),
  angry: T('#FB923C', '#F97316', '#C2410C', '#FDBA74', '#F97316', '#FED7AA', '#C2410C', '#F97316', '#FB923C', '#C2410C', '#F97316', '#FB923C', '#FDBA74', '#C2410C', '#EA580C', '#F97316', '#FEF08A', '#EA580C'),
  furious: T('#F87171', '#EF4444', '#991B1B', '#FCA5A5', '#EF4444', '#FECACA', '#991B1B', '#EF4444', '#F87171', '#991B1B', '#EF4444', '#F87171', '#FCA5A5', '#991B1B', '#DC2626', '#EF4444', '#FEE2E2', '#DC2626'),
  rage: T('#F43F5E', '#BE123C', '#581C87', '#E879F9', '#BE123C', '#F472B6', '#581C87', '#F43F5E', '#C026D3', '#581C87', '#E11D48', '#D946EF', '#F472B6', '#581C87', '#881337', '#F43F5E', '#F5D0FE', '#9F1239'),
};

const MESSAGES = {
  working: ["Hey, I'm working here! 😤", 'Stop distracting me!', "You're breaking my focus! 😠", "I'm losing my progress! 🔥", 'DO NOT INTERRUPT!! 💢', 'SYSTEM RAGE! 🤬'],
  done: ['Hey, I already finished! 😌', 'My work is done, chill!', "Don't break what's done! 😠", 'I earned my break! 🔥', 'Seriously, stop poking! 💢', 'LEAVE ME ALONE! 🤬'],
  sleeping: ['Zzz... huh? Who woke me? 😪', 'Five more minutes... 😴', 'Let me sleep!! 😠', 'I was having a good dream! 🔥', 'WAKE ME AGAIN, I DARE YOU! 💢', 'SLEEP MODE DESTROYED! 🤬'],
  stopped: ['Hey, you stopped me! ⏸️', 'I was just getting started!', 'Resume or leave me alone! 😠', "Don't poke a halted agent! 🔥", 'Press Retry already!! 💢', 'STOPPED & FURIOUS! 🤬'],
};
const levelOf = (n) => (n <= 1 ? 'annoyed' : n <= 3 ? 'angry' : n <= 5 ? 'furious' : 'rage');

// state: 'working' | 'done' | 'sleeping' | 'stopped'. Click it to annoy it (it calms down after a moment).
export default function AgentRobot({ state = 'sleeping', size = 92, quiet = false }) {
  const uid = useId().replace(/:/g, '');
  const [count, setCount] = useState(0);
  const [msg, setMsg] = useState('');
  const timer = useRef(null);
  const msgTimer = useRef(null);
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(msgTimer.current); }, []);

  const level = count > 0 ? levelOf(count) : null;
  const view = level || state;
  const t = THEMES[view];
  const anger = !!level, high = level === 'furious' || level === 'rage';
  const working = view === 'working', sleeping = view === 'sleeping', stopped = view === 'stopped';
  const id = (n) => `${n}-${uid}`;
  const url = (n) => `url(#${id(n)})`;

  const annoy = () => {
    if (quiet) return;
    const n = count + 1;
    setCount(n);
    const list = MESSAGES[state] || MESSAGES.working;
    setMsg(list[Math.min(n - 1, list.length - 1)]);
    clearTimeout(msgTimer.current); clearTimeout(timer.current);
    msgTimer.current = setTimeout(() => setMsg(''), 2200);
    timer.current = setTimeout(() => { setCount(0); setMsg(''); }, 2400);
  };

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {msg && (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 w-max max-w-[150px] -translate-x-1/2 rounded-xl px-2.5 py-1.5 text-center text-[11px] font-semibold leading-tight text-white shadow-lg" style={{ background: t.bubble || '#D97706' }}>
          {msg}
          <span className="absolute left-1/2 top-full h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent" style={{ borderTopColor: t.bubble || '#D97706' }} />
        </div>)}
      <svg
        className={`ar-s-${view} ${quiet ? '' : 'cursor-pointer'} outline-none transition-transform duration-150 ${quiet ? '' : 'active:scale-95'}`}
        onClick={annoy}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); annoy(); } }}
        role={quiet ? 'img' : 'button'} tabIndex={quiet ? -1 : 0} aria-label="Tender Saathi robot"
        width={size} height={size} viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={id('body')} x1="42" y1="22" x2="98" y2="108" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#FFFFFF" /><stop offset="55%" stopColor="#F1F5F9" /><stop offset="100%" stopColor="#CBD5E1" /></linearGradient>
          <linearGradient id={id('acc')} x1="30" y1="15" x2="110" y2="115" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor={t.a1} /><stop offset="55%" stopColor={t.a2} /><stop offset="100%" stopColor={t.a3} /></linearGradient>
          <linearGradient id={id('visor')} x1="46" y1="29" x2="94" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#0F172A" /><stop offset="100%" stopColor="#1E293B" /></linearGradient>
          <radialGradient id={id('orb')} cx="0.5" cy="0.5" r="0.5"><stop offset="0%" stopColor={t.og1} stopOpacity="0.95" /><stop offset="100%" stopColor={t.og2} stopOpacity="0" /></radialGradient>
          <radialGradient id={id('rep')} cx="0.5" cy="0.2" r="0.8"><stop offset="0%" stopColor={t.rg1} stopOpacity="0.9" /><stop offset="100%" stopColor={t.rg2} stopOpacity="0" /></radialGradient>
          <linearGradient id={id('holo')} x1="44" y1="74" x2="96" y2="96" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor={t.hg1} stopOpacity="0.24" /><stop offset="50%" stopColor={t.hg2} stopOpacity="0.14" /><stop offset="100%" stopColor={t.hg3} stopOpacity="0.22" /></linearGradient>
          <filter id={id('glow')} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>

        <ellipse className="ar-shadow" cx="70" cy="128" rx="28" ry="5.5" fill={t.shadow} fillOpacity="0.18" />

        <g className="ar-float">
          {(working || anger) && (
            <g opacity="0.72">
              <ellipse className={high ? 'ar-orbit-fast' : 'ar-orbit'} cx="70" cy="64" rx="46" ry="14" transform="rotate(-12 70 64)" stroke={url('acc')} strokeWidth={view === 'rage' ? 2.4 : 1.6} strokeDasharray="10 10" fill="none" />
            </g>
          )}

          {!sleeping && (
            <g className={stopped ? '' : 'ar-thruster'} opacity={stopped ? 0.4 : 1}>
              <ellipse cx="70" cy="108" rx="14" ry="11" fill={url('rep')} />
              <ellipse cx="70" cy="104" rx="7" ry="3.2" fill={t.tipFill} opacity="0.85" />
            </g>
          )}

          <path d="M53 84 C53 96 60 102 70 102 C80 102 87 96 87 84 L83 78 H57 Z" fill={url('body')} stroke="#CBD5E1" strokeWidth="1.1" />
          <path d="M61 100 H79" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <rect x="49" y="59" width="42" height="29" rx="13" fill={url('body')} stroke="#CBD5E1" strokeWidth="1.1" />
          <rect x="59" y="67" width="22" height="12" rx="6" fill={url('acc')} opacity="0.92" />
          <rect x="63" y="71.2" width="14" height="3.6" rx="1.8" fill="#FFFFFF" fillOpacity="0.85" />
          <rect x="62" y="54" width="16" height="7" rx="3.5" fill="#64748B" />

          <g className={working ? 'ar-arm-l' : anger ? (high ? 'ar-flail-l-fast' : 'ar-flail-l') : ''}>
            <rect x="38" y="62" width="10" height="20" rx="5" fill={url('body')} stroke="#CBD5E1" strokeWidth="1.1" />
            <circle cx="43" cy="67" r="2.2" fill={url('acc')} /><circle cx="43" cy="83.5" r="3.4" fill={url('acc')} />
          </g>
          <g className={working ? 'ar-arm-r' : anger ? (high ? 'ar-flail-r-fast' : 'ar-flail-r') : ''}>
            <rect x="92" y="62" width="10" height="20" rx="5" fill={url('body')} stroke="#CBD5E1" strokeWidth="1.1" />
            <circle cx="97" cy="67" r="2.2" fill={url('acc')} /><circle cx="97" cy="83.5" r="3.4" fill={url('acc')} />
          </g>

          <line x1="70" y1="14" x2="70" y2="23" stroke={t.stroke} strokeWidth="2.6" strokeLinecap="round" />
          {!sleeping && <circle cx="70" cy="12" r="9.5" fill={url('orb')} />}
          <circle cx="70" cy="12" r="4" fill={t.tipFill} stroke={t.tipStroke} strokeWidth="1.4" />

          <rect x="39" y="34" width="6.5" height="14" rx="3.2" fill={url('acc')} />
          <rect x="94.5" y="34" width="6.5" height="14" rx="3.2" fill={url('acc')} />

          <rect x="44" y="21" width="52" height="36" rx="16" fill={url('body')} stroke="#CBD5E1" strokeWidth="1.1" />
          <rect x="54" y="23.5" width="32" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.75" />
          <rect x="49" y="28" width="42" height="22" rx="9" fill={url('visor')} />
          <path d="M54 31.5 C60 29.5 68 29.5 74 30.8" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.6" strokeLinecap="round" />

          {(working || view === 'rage') && (
            <g opacity="0.6"><rect x="54" y="45" width="12" height="1.5" rx="0.75" fill={t.stroke} /><rect x="69" y="45" width="17" height="1.5" rx="0.75" fill={t.secondary} opacity="0.65" /></g>
          )}

          {working && (<g className="ar-blink" fill={t.eye} filter={url('glow')}><rect x="57.5" y="34.5" width="6.5" height="8" rx="3.25" /><rect x="76" y="34.5" width="6.5" height="8" rx="3.25" /></g>)}
          {view === 'done' && (<g stroke={t.eye} strokeWidth="2.8" strokeLinecap="round" fill="none" filter={url('glow')}><path d="M57.5 41.5 C59 37 63 37 64.5 41.5" /><path d="M75.5 41.5 C77 37 81 37 82.5 41.5" /></g>)}
          {sleeping && (<g stroke={t.eye} strokeWidth="2.4" strokeLinecap="round" fill="none"><path d="M58 40.5 H64.5" /><path d="M75.5 40.5 H82" /></g>)}
          {stopped && (<g fill={t.eye} filter={url('glow')}><rect x="61.5" y="33.5" width="5.5" height="12" rx="2.2" /><rect x="73" y="33.5" width="5.5" height="12" rx="2.2" /></g>)}
          {anger && (<g fill={t.eye} filter={url('glow')}><path d="M55.5 36.2 L65.5 40.2 L64 43.8 L56 41.2 Z" /><path d="M84.5 36.2 L74.5 40.2 L76 43.8 L84 41.2 Z" /><circle cx="60.5" cy="40.2" r="1.2" fill={t.pupil} /><circle cx="79.5" cy="40.2" r="1.2" fill={t.pupil} /></g>)}

          {anger && (
            <g fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="0.6">
              <circle className="ar-steam-l-1" cx="35" cy="40" r="4.5" /><circle className="ar-steam-l-2" cx="34" cy="38" r="3.4" />
              <circle className="ar-steam-r-1" cx="105" cy="40" r="4.5" /><circle className="ar-steam-r-2" cx="106" cy="38" r="3.4" />
            </g>)}
          {(level === 'angry' || high) && (
            <g className="ar-vein" stroke={t.stroke} strokeWidth="2.1" strokeLinecap="round" fill="none">
              <path d="M87.5 22.5 C89.5 23.5 90.5 24 91 21.5" /><path d="M94.5 22.5 C92.5 23.5 91.5 24 91 21.5" />
              <path d="M87.5 27.5 C89.5 26.5 90.5 26 91 28.5" /><path d="M94.5 27.5 C92.5 26.5 91.5 26 91 28.5" />
            </g>)}

          {(working || anger) && (
            <g fill={t.secondary}><circle className="ar-p-1" cx="56" cy="76" r="1.8" /><circle className="ar-p-2" cx="70" cy="72" r="2.1" /><circle className="ar-p-3" cx="84" cy="76" r="1.6" /></g>)}

          {!(sleeping || stopped || anger) && (
            <g className="ar-holo">
              <rect x="42" y="76" width="56" height="20" rx="6" fill={url('holo')} stroke={t.stroke} strokeWidth="1.2" strokeOpacity="0.7" />
              <rect x="49" y="82" width="18" height="2.4" rx="1.2" fill={t.stroke} opacity="0.85" />
              <rect x="70" y="82" width="21" height="2.4" rx="1.2" fill={t.secondary} opacity="0.65" />
              <rect x="49" y="88" width="30" height="2.4" rx="1.2" fill={t.stroke} opacity="0.5" />
              <circle cx="86" cy="89.2" r="2.2" fill={t.tipFill} />
            </g>)}

          {sleeping && (
            <g fill="#94A3B8" fontFamily="Inter, system-ui, sans-serif" fontWeight="700">
              <text className="ar-z-1" x="96" y="29" fontSize="11">z</text><text className="ar-z-2" x="104" y="20" fontSize="9">z</text><text className="ar-z-3" x="111" y="13" fontSize="7">z</text>
            </g>)}
        </g>
      </svg>
    </div>
  );
}
