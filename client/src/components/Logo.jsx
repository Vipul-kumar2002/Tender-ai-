export default function Logo({ size = 36, text = true, light = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <span className="relative grid place-items-center rounded-xl text-white shadow-lg" style={{ width: size, height: size, backgroundImage: 'linear-gradient(135deg,#ea580c,#f97316 55%,#f59e0b)' }}>
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="m9 14 2 2 4-4" />
        </svg>
      </span>
      {text && <span className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>TenderAuto <span className={light ? 'text-cyan-300' : 'gradient-text'}>AI</span></span>}
    </div>
  );
}
