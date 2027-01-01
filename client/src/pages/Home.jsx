import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import AgentRobot from '../components/AgentRobot';

// ---------- small helpers ----------
// Fades a block in when it scrolls into view.
function Reveal({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`hm-rv ${seen ? 'hm-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

// Counts up to `to` once it is visible.
function Count({ to, suffix = '' }) {
  const ref = useRef(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let raf; let started = false;
    const run = () => {
      const t0 = performance.now();
      const tick = (t) => { const p = Math.min(1, (t - t0) / 1100); setV(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    };
    if (typeof IntersectionObserver === 'undefined') { setV(to); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started) { started = true; run(); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref}>{v}{suffix}</span>;
}

// A card with a soft light that follows the mouse.
function Spot({ children, className = '' }) {
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`); };
  return <div onMouseMove={move} className={`hm-spot ${className}`}>{children}</div>;
}

// Tilts its child in 3D towards the mouse.
function Tilt({ children, className = '' }) {
  const ref = useRef(null);
  const move = (e) => { const el = ref.current; if (!el) return; const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5; el.style.transform = `perspective(900px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg)`; };
  const leave = () => { if (ref.current) ref.current.style.transform = ''; };
  return <div ref={ref} onMouseMove={move} onMouseLeave={leave} className={`transition-transform duration-200 ease-out ${className}`}>{children}</div>;
}

const WORDS = ['eligibility checks', 'annexure filling', 'compliance proof', 'bid packets'];
function Rotator() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % WORDS.length), 2400); return () => clearInterval(t); }, []);
  return <span key={i} className="hm-word hm-grad inline-block">{WORDS[i]}</span>;
}

// ---------- hero visuals ----------
const STEPS = ['Tender Analyzer', 'Eligibility Checker', 'Proof Finder', 'Tender Extractor', 'Compliance Checker', 'Annexure Filler', 'QA Auditor'];
function Pipeline() {
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((x) => (x + 1) % (STEPS.length + 2)), 1300); return () => clearInterval(t); }, []);
  const done = n >= STEPS.length;
  return (
    <div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl shadow-orange-900/40 backdrop-blur-xl">
      <div className="flex items-center gap-4">
        <div className="grid h-20 w-20 place-items-center rounded-2xl bg-gradient-to-br from-orange-500/25 to-amber-400/10 ring-1 ring-white/10"><AgentRobot state={done ? 'done' : 'working'} size={70} quiet /></div>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-orange-300">Sample run</div>
          <div className="truncate text-lg font-bold text-white">{done ? 'Bid packet ready' : STEPS[n]}</div>
          <div className="text-xs text-slate-400">{done ? 'Forms filled, checklist built' : 'Reading the tender…'}</div>
        </div>
      </div>
      <ul className="mt-4 space-y-1.5">
        {STEPS.map((s, i) => {
          const state = i < n ? 'done' : i === n && !done ? 'run' : 'wait';
          return (
            <li key={s} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-500 ${state === 'run' ? 'bg-orange-500/20 text-white ring-1 ring-orange-400/40' : state === 'done' ? 'text-slate-200' : 'text-slate-500'}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold transition ${state === 'done' ? 'bg-emerald-400 text-emerald-950' : state === 'run' ? 'bg-orange-400 text-orange-950' : 'bg-white/10 text-slate-400'}`}>{state === 'done' ? '✓' : i + 1}</span>
              <span className="flex-1 truncate font-medium">{s}</span>
              {state === 'run' && <span className="flex gap-0.5"><i className="hm-dot" /><i className="hm-dot" style={{ animationDelay: '.15s' }} /><i className="hm-dot" style={{ animationDelay: '.3s' }} /></span>}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-300 transition-all duration-700" style={{ width: `${Math.min(100, (n / STEPS.length) * 100)}%` }} /></div>
    </div>
  );
}

// A paper form that gets filled in field by field, with a scanning line.
const FIELDS = [['Bidder name', 'Deosoft IT Services Pvt. Ltd.'], ['PAN', 'XXXXX0000X'], ['GSTIN', '00XXXXX0000X0Z0'], ['Turnover (lakhs)', '0000.00']];
function FormCard() {
  const [k, setK] = useState(0);
  useEffect(() => { const t = setInterval(() => setK((x) => (x + 1) % (FIELDS.length + 3)), 1100); return () => clearInterval(t); }, []);
  return (
    <div className="relative w-60 overflow-hidden rounded-2xl border border-white/15 bg-[#1f1510]/95 p-4 text-white shadow-2xl shadow-black/60 backdrop-blur-xl">
      <div className="hm-scan pointer-events-none absolute inset-x-3 h-px rounded-full bg-orange-300/80 shadow-[0_0_12px_2px_rgba(251,146,60,.55)]" />
      <div className="text-[10px] font-bold uppercase tracking-wider text-orange-300">Annexure - Bidder details</div>
      <div className="mt-2 space-y-2.5">
        {FIELDS.map(([l, v], i) => (
          <div key={l}>
            <div className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{l}</div>
            <div className="h-5 border-b border-white/10 text-[11px] font-semibold leading-5 text-white">
              {i < k ? <span key={`${k > FIELDS.length ? 'x' : ''}${i}`} className="hm-type inline-block overflow-hidden whitespace-nowrap align-bottom">{v}</span> : <span className="hm-shimmer block h-2 w-2/3 translate-y-1.5 rounded bg-white/10" />}
            </div>
          </div>
        ))}
      </div>
      <div className={`mt-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition ${k >= FIELDS.length ? 'bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30' : 'bg-white/10 text-slate-400'}`}>{k >= FIELDS.length ? '✓ Filled from Vault' : 'Filling…'}</div>
    </div>
  );
}

// ---------- "see it in action" demo ----------
const ELIG = [['Annual turnover of at least 5 crore', 'Matched', 'emerald'], ['ISO 9001 certificate', 'Missing in Vault', 'amber'], ['3 similar projects in 5 years', 'Matched', 'emerald'], ['Bidder registered for 3+ years', 'Major mismatch', 'rose']];
const CHIP = { emerald: 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30', amber: 'bg-amber-400/15 text-amber-300 ring-amber-400/30', rose: 'bg-rose-400/15 text-rose-300 ring-rose-400/30' };
const CHAT = [['u', 'Bid ki last date kab hai?'], ['b', 'Bid submission ki last date 20 June hai, 3 baje tak (p.4).'], ['u', 'MSE ko EMD mein chhoot milegi?'], ['b', 'Haan, MSE bidder ko EMD se chhoot hai, registration certificate lagana hoga (p.18).']];
const TABS = [['Eligibility', '✅'], ['Form filling', '🖊️'], ['Tender Saathi', '💬']];

function Demo() {
  const [tab, setTab] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => { if (hold) return undefined; const t = setInterval(() => setTab((x) => (x + 1) % TABS.length), 7000); return () => clearInterval(t); }, [hold]);
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[.8fr_1.2fr]" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <div className="space-y-3">
        {TABS.map(([t, ic], i) => (
          <button key={t} type="button" onClick={() => setTab(i)} className={`group relative w-full overflow-hidden rounded-2xl border px-5 py-4 text-left transition ${tab === i ? 'border-orange-400/50 bg-orange-500/10' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'}`}>
            <div className="flex items-center gap-3"><span className="text-xl">{ic}</span><span className="text-base font-bold">{t}</span></div>
            <p className="mt-1 pl-9 text-sm text-slate-400">{['See which conditions match, which need data and which cannot be met.', 'Forms are filled on the original PDF from your Company Vault.', 'Ask anything about the tender. Type or speak, in any language.'][i]}</p>
            {tab === i && !hold && <span key={`p${tab}`} className="hm-progress absolute bottom-0 left-0 h-0.5 bg-gradient-to-r from-orange-400 to-amber-300" />}
          </button>
        ))}
      </div>
      <Tilt>
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#1b130e]/90 p-5 shadow-2xl shadow-orange-900/30 backdrop-blur-xl sm:p-6" style={{ minHeight: 330 }}>
          <div className="mb-4 flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-rose-400/80" /><i className="h-2.5 w-2.5 rounded-full bg-amber-400/80" /><i className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" /><span className="ml-3 text-[11px] font-medium text-slate-500">Sample data, for illustration</span></div>
          <div key={tab}>
            {tab === 0 && (
              <div className="space-y-2.5">
                {ELIG.map(([t, s, c], i) => (
                  <div key={t} className="hm-rise flex items-center justify-between gap-3 rounded-xl bg-white/[0.05] px-4 py-3" style={{ animationDelay: `${i * 220}ms` }}>
                    <span className="text-sm font-medium text-slate-200">{t}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${CHIP[c]}`}>{s}</span>
                  </div>))}
                <div className="hm-rise pt-1 text-xs text-slate-400" style={{ animationDelay: '1000ms' }}>2 matched · 1 needs data · 1 cannot be met</div>
              </div>)}
            {tab === 1 && (
              <div className="flex justify-center py-1"><div className="origin-top scale-[1.12]"><FormCard /></div></div>)}
            {tab === 2 && (
              <div className="space-y-3">
                {CHAT.map(([who, t], i) => (
                  <div key={t} className={`hm-rise flex ${who === 'u' ? 'justify-end' : 'justify-start'}`} style={{ animationDelay: `${i * 900}ms` }}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${who === 'u' ? 'rounded-br-md bg-gradient-to-br from-orange-500 to-amber-500 text-white' : 'rounded-bl-md bg-white/[0.08] text-slate-100'}`}>{t}</div>
                  </div>))}
              </div>)}
          </div>
        </div>
      </Tilt>
    </div>
  );
}

// Words that rise in one after another.
function Words({ text, start = 0, className = '' }) {
  return text.split(' ').map((w, i) => <span key={i} className={`hm-w ${className}`} style={{ animationDelay: `${start + i * 80}ms` }}>{w}&nbsp;</span>);
}

// A thin bar at the very top that fills as you scroll.
function ScrollBar() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const f = () => { const h = document.documentElement.scrollHeight - window.innerHeight; setP(h > 0 ? Math.min(1, window.scrollY / h) : 0); };
    f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f);
  }, []);
  return <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300" style={{ transform: `scaleX(${p})` }} />;
}

// ---------- bento feature cards (small animated visuals, no fake data) ----------
function Bento() {
  const card = 'group h-full rounded-3xl border border-white/10 bg-white/[0.04] p-6 transition duration-300 hover:-translate-y-1 hover:border-orange-400/40';
  const head = (ic, t, d) => (<><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-orange-500/30 to-amber-400/10 text-xl ring-1 ring-white/10 transition duration-300 group-hover:scale-110 group-hover:-rotate-6">{ic}</span><h3 className="text-lg font-bold">{t}</h3></div><p className="mt-2 text-sm leading-relaxed text-slate-400">{d}</p></>);
  return (
    <div className="mt-12 grid gap-5 lg:grid-cols-6">
      <Reveal className="lg:col-span-4"><Spot className={card}>
        <div className="relative">{head('📄', 'Reads any tender', 'NICSI, GeM, eProcure or a custom format. Every condition, proof and annexure is picked out, with its page number.')}
          <div className="mt-5 space-y-2 rounded-2xl bg-black/25 p-4">
            {[92, 78, 86, 64].map((w, i) => (<div key={i} className="relative h-2.5 overflow-hidden rounded-full bg-white/10" style={{ width: `${w}%` }}>{i === 1 && <span className="hm-mark absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-orange-400 to-amber-300" />}</div>))}
            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold"><span className="rounded-full bg-orange-400/15 px-2.5 py-1 text-orange-200 ring-1 ring-orange-400/30">Eligibility · p.12</span><span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">EMD · p.7</span><span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">Annexure 3 · p.41</span></div>
          </div></div>
      </Spot></Reveal>
      <Reveal delay={80} className="lg:col-span-2"><Spot className={card}>
        <div className="relative">{head('✅', 'Checks your company', 'Matched, missing or cannot be met, for every criterion.')}
          <div className="mt-5 space-y-3">{[['Matched', 'bg-emerald-400', 'w-[78%]'], ['Needs data', 'bg-amber-400', 'w-[38%]'], ['Mismatch', 'bg-rose-400', 'w-[18%]']].map(([l, c, w], i) => (<div key={l}><div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-400"><span>{l}</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className={`hm-bar h-full rounded-full ${c} ${w}`} style={{ animationDelay: `${i * 200}ms` }} /></div></div>))}</div></div>
      </Spot></Reveal>
      <Reveal delay={60} className="lg:col-span-2"><Spot className={card}>
        <div className="relative">{head('🖊️', 'Fills the original form', 'Filled right on the tender PDF, plus an editable Word copy.')}
          <div className="mt-5 space-y-2 rounded-2xl bg-black/25 p-4">{['Bidder name', 'PAN', 'GSTIN'].map((l, i) => (<div key={l} className="flex items-center gap-2 text-[11px]"><span className="w-20 text-slate-500">{l}</span><span className="hm-fillbar h-2 flex-1 rounded-full bg-gradient-to-r from-orange-400/70 to-amber-300/60" style={{ animationDelay: `${i * 350}ms` }} /></div>))}</div></div>
      </Spot></Reveal>
      <Reveal delay={120} className="lg:col-span-2"><Spot className={card}>
        <div className="relative">{head('💬', 'Tender Saathi chat', 'Ask in English, Hindi or Hinglish. Type or speak.')}
          <div className="mt-5 space-y-2"><div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-medium">EMD kitna hai?</div><div className="w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-white/10 px-3 py-1.5 text-xs text-slate-200">Tender me EMD ka amount page 7 par likha hai. <span className="text-orange-300">(p.7)</span></div></div></div>
      </Spot></Reveal>
      <Reveal delay={180} className="lg:col-span-2"><Spot className={card}>
        <div className="relative">{head('📦', 'Packs everything', 'One ZIP packet and a Master Checklist.')}
          <div className="mt-5 flex flex-wrap gap-2">{[['PDF', 'bg-rose-400/15 text-rose-200 ring-rose-400/30'], ['DOCX', 'bg-sky-400/15 text-sky-200 ring-sky-400/30'], ['ZIP', 'bg-amber-400/15 text-amber-200 ring-amber-400/30'], ['XLSX', 'bg-emerald-400/15 text-emerald-200 ring-emerald-400/30']].map(([t, c], i) => (<span key={t} className={`hm-float2 rounded-xl px-4 py-2.5 text-sm font-extrabold ring-1 ${c}`} style={{ animationDelay: `${-i * 1.3}s` }}>{t}</span>))}</div></div>
      </Spot></Reveal>
      <Reveal delay={60} className="lg:col-span-6"><Spot className={card}>
        <div className="relative grid items-center gap-6 md:grid-cols-[1fr_1.1fr]">
          <div>{head('🗂️', 'Company Vault with versions', 'Import company details from a PDF, review what changes, and keep every version so you can go back any time.')}</div>
          <div className="flex items-center justify-between gap-1 rounded-2xl bg-black/25 px-5 py-6">{['v1', 'v2', 'v3', 'Now'].map((v, i, a) => (<div key={v} className="flex flex-1 items-center last:flex-none"><div className="text-center"><span className={`hm-pulse mx-auto grid h-9 w-9 place-items-center rounded-full text-[11px] font-extrabold ${i === a.length - 1 ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white' : 'bg-white/10 text-slate-300'}`} style={{ animationDelay: `${i * 300}ms` }}>{i === a.length - 1 ? '★' : i + 1}</span><div className="mt-1 text-[10px] font-semibold text-slate-500">{v}</div></div>{i < a.length - 1 && <span className="mx-1 mb-4 h-px flex-1 bg-gradient-to-r from-orange-400/50 to-white/10" />}</div>))}</div>
        </div>
      </Spot></Reveal>
    </div>
  );
}

const COMPARE = {
  before: ['Read 100+ pages by hand to find every condition', 'Copy company details into each form, one by one', 'Discover a missing proof on submission day', 'Re-check everything after every change'],
  after: ['Every condition listed, with its page number', 'Forms filled from your Company Vault', 'Gaps flagged before you submit', 'A master checklist built for you'],
};
function Compare() {
  return (
    <div className="mt-12 grid gap-5 md:grid-cols-2">
      <Reveal><div className="h-full rounded-3xl border border-rose-400/20 bg-rose-400/[0.04] p-7">
        <div className="text-sm font-bold uppercase tracking-widest text-rose-300">The usual way</div>
        <ul className="mt-5 space-y-3.5">{COMPARE.before.map((t) => (<li key={t} className="flex gap-3 text-slate-300"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-rose-400/20 text-[11px] font-bold text-rose-300">✕</span>{t}</li>))}</ul>
      </div></Reveal>
      <Reveal delay={120}><div className="relative h-full overflow-hidden rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-emerald-400/10 to-orange-400/10 p-7">
        <div className="text-sm font-bold uppercase tracking-widest text-emerald-300">With TenderAuto AI</div>
        <ul className="mt-5 space-y-3.5">{COMPARE.after.map((t, i) => (<li key={t} className="hm-rise flex gap-3 text-white" style={{ animationDelay: `${300 + i * 150}ms` }}><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400 text-[11px] font-bold text-emerald-950">✓</span>{t}</li>))}</ul>
      </div></Reveal>
    </div>
  );
}

const AGENTS = [
  ['Tender Analyzer', 'Reads every page of the PDF, even long multi-file tenders.'],
  ['Eligibility Checker', 'Lists every condition you must meet to qualify.'],
  ['Proof Finder', 'Finds which document proves each condition.'],
  ['Tender Extractor', 'Pulls key facts: dates, fees, EMD, validity.'],
  ['Annexure Reader', 'Spots the forms and formats you must submit.'],
  ['Compliance Checker', 'Matches each condition with your Company Vault.'],
  ['Annexure Filler', 'Fills the bidder forms on the original PDF.'],
  ['QA Auditor', 'Checks the output before it reaches you.'],
];
function Agents() {
  return (
    <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {AGENTS.map(([name, role], i) => (
        <Reveal key={name} delay={(i % 4) * 90} className="h-full">
          <Spot className="group h-full rounded-3xl border border-white/10 bg-white/[0.04] p-5 text-center transition duration-300 hover:-translate-y-1.5 hover:border-orange-400/40">
            <div className="relative">
              <span className="absolute right-0 top-0 grid h-7 w-7 place-items-center rounded-full bg-white/10 text-[11px] font-bold text-orange-200">{i + 1}</span>
              <div className="mx-auto grid h-24 w-24 place-items-center rounded-2xl bg-gradient-to-br from-orange-500/20 to-amber-400/5 ring-1 ring-white/10"><AgentRobot state="working" size={84} quiet /></div>
              <h3 className="mt-4 text-base font-bold">{name}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{role}</p>
            </div>
          </Spot>
        </Reveal>))}
    </div>
  );
}

// ---------- content ----------
const HOW = [
  ['Upload', 'Drop the tender PDF. Key details are read and the form fills itself.'],
  ['Analyse', 'Eight AI agents read eligibility, proofs and annexures, and check your company.'],
  ['Review', 'See what matches, what is missing and what needs your hands. Nothing is guessed.'],
  ['Submit', 'Download the filled forms and the checklist, then sign and submit.'],
];
const FORMATS = ['NICSI RFE', 'GeM bids', 'eProcure', 'State portals', 'Custom RFPs', 'Corrigenda', 'Text-based PDFs', 'Multi-file tenders'];

export default function Home() {
  const [scrolled, setScrolled] = useState(false);
  const root = useRef(null);
  useEffect(() => { const f = () => setScrolled(window.scrollY > 12); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  // a big soft light follows the cursor across the whole page
  const glow = (e) => { const el = root.current; if (el) { el.style.setProperty('--cx', `${e.clientX}px`); el.style.setProperty('--cy', `${e.clientY}px`); } };

  return (
    <div ref={root} onMouseMove={glow} className="hm-root relative min-h-screen overflow-x-hidden bg-[#120d0a] text-white">
      {/* background: glow blobs, dot grid, cursor light */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
        <div className="animate-float absolute -left-32 -top-32 h-[34rem] w-[34rem] rounded-full bg-orange-600/30 blur-[110px]" />
        <div className="animate-float-slow absolute -right-24 top-1/3 h-[30rem] w-[30rem] rounded-full bg-amber-500/20 blur-[110px]" />
        <div className="absolute inset-0 opacity-[.06]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '26px 26px' }} />
        <div className="hm-cursor absolute inset-0" />
      </div>

      <ScrollBar />
      {/* nav */}
      <header className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${scrolled ? 'border-b border-white/10 bg-[#120d0a]/80 backdrop-blur-xl' : ''}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Logo light />
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex">
            <a href="#demo" className="transition hover:text-white">See it work</a>
            <a href="#features" className="transition hover:text-white">Features</a>
            <a href="#agents" className="transition hover:text-white">AI agents</a>
            <a href="#how" className="transition hover:text-white">How it works</a>
          </nav>
          <Link to="/login" className="hm-btn rounded-xl px-5 py-2 text-sm font-semibold text-white">Sign in</Link>
        </div>
      </header>

      {/* hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-32 lg:grid-cols-[1.05fr_.95fr] lg:pt-40">
        <div>
          <span className="hm-fade inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-400/10 px-3.5 py-1 text-xs font-semibold text-orange-200">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-400 opacity-70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-orange-400" /></span>
            AI-assisted bid preparation
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl" >
            <Words text="Win more tenders with" start={150} /><Words text="less paperwork." start={550} className="hm-grad" /><br />
            <span className="hm-w text-slate-300" style={{ animationDelay: '900ms' }}>Automate&nbsp;</span><span className="hm-w inline-block" style={{ animationDelay: '1000ms' }}><Rotator /></span>
          </h1>
          <p className="hm-fade mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg" style={{ animationDelay: '.2s' }}>
            Upload any tender PDF, from any buyer. TenderAuto AI reads the conditions, checks them against your company, fills the bidder forms and hands you a ready-to-sign packet.
          </p>
          <div className="hm-fade mt-8 flex flex-wrap items-center gap-4" style={{ animationDelay: '.3s' }}>
            <Link to="/login" className="hm-btn hm-glowbtn group inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-bold text-white">Get started <span className="transition-transform group-hover:translate-x-1">→</span></Link>
            <a href="#demo" className="rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 text-base font-semibold text-slate-200 transition hover:bg-white/10">▶ See it work</a>
          </div>
          <div className="hm-fade mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400" style={{ animationDelay: '.4s' }}>
            {['No guessed values', 'Works on any tender format', 'English, Hindi, Hinglish'].map((t) => <span key={t} className="inline-flex items-center gap-1.5"><span className="text-emerald-400">✓</span>{t}</span>)}
          </div>
        </div>

        <div className="hm-fade relative mx-auto w-full max-w-md pb-12 lg:mx-0 lg:max-w-none lg:pl-6" style={{ animationDelay: '.25s' }}>
          <Tilt className="hm-float"><Pipeline /></Tilt>
          <div className="hm-float2 absolute -right-1 top-2 hidden rounded-2xl border border-emerald-400/30 bg-emerald-400/15 px-4 py-2 text-sm font-bold text-emerald-200 shadow-lg backdrop-blur sm:block" style={{ animationDelay: '-2s' }}>✓ Eligibility checked</div>
          <div className="hm-float2 absolute -right-3 bottom-10 hidden rounded-2xl border border-amber-400/30 bg-amber-400/15 px-4 py-2 text-sm font-bold text-amber-200 shadow-lg backdrop-blur sm:block" style={{ animationDelay: '-4s' }}>⚠ Gaps flagged for you</div>
        </div>
      </section>

      {/* numbers */}
      <section className="relative z-10 border-y border-white/10 bg-white/[0.03]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-8 text-center md:grid-cols-4">
          {[[8, '', 'AI agents working together'], [3, '', 'Languages in chat'], [1, ' click', 'To build the bid packet'], [4, '', 'Outputs: PDF, Word, ZIP, Excel']].map(([n, suf, label]) => (
            <div key={label}><div className="hm-grad text-4xl font-extrabold"><Count to={n} suffix={suf} /></div><div className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-400">{label}</div></div>
          ))}
        </div>
      </section>

      {/* tender formats marquee */}
      <section className="relative z-10 overflow-hidden py-10">
        <div className="hm-marquee flex w-max gap-4">
          {[...FORMATS, ...FORMATS].map((f, i) => <span key={i} className="whitespace-nowrap rounded-full border border-white/10 bg-white/5 px-5 py-2 text-sm font-semibold text-slate-300">{f}</span>)}
        </div>
      </section>

      {/* demo */}
      <section id="demo" className="relative z-10 mx-auto max-w-6xl px-5 py-16">
        <Reveal><div className="mx-auto mb-12 max-w-2xl text-center"><h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">See it <span className="hm-grad">work</span></h2><p className="mt-3 text-slate-400">A quick look at what you get after you upload a tender.</p></div></Reveal>
        <Reveal><Demo /></Reveal>
      </section>

      {/* features (bento) */}
      <section id="features" className="relative z-10 mx-auto max-w-6xl px-5 py-16">
        <Reveal><div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Everything for a clean bid, <span className="hm-grad">in one place</span></h2><p className="mt-3 text-slate-400">From the first read of the tender to the packet you submit.</p></div></Reveal>
        <Bento />
      </section>

      {/* how it works */}
      <section id="how" className="relative z-10 mx-auto max-w-6xl px-5 py-16">
        <Reveal><div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Four steps, <span className="hm-grad">start to finish</span></h2></div></Reveal>
        <div className="relative mt-14 grid gap-8 md:grid-cols-4">
          <div aria-hidden className="absolute left-[12%] right-[12%] top-6 hidden h-px bg-gradient-to-r from-transparent via-orange-400/50 to-transparent md:block" />
          {HOW.map(([t, d], i) => (
            <Reveal key={t} delay={i * 110}>
              <div className="relative text-center">
                <div className="hm-pulse mx-auto grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-lg font-extrabold text-white shadow-lg shadow-orange-900/40">{i + 1}</div>
                <h3 className="mt-4 text-lg font-bold">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* before / after */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 py-16">
        <Reveal><div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Less chasing, <span className="hm-grad">more bidding</span></h2><p className="mt-3 text-slate-400">What changes when the reading and form filling are done for you.</p></div></Reveal>
        <Compare />
      </section>

      {/* meet the agents */}
      <section id="agents" className="relative z-10 mx-auto max-w-6xl px-5 py-16">
        <Reveal><div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Meet your <span className="hm-grad">8 AI agents</span></h2><p className="mt-3 text-slate-400">Each one has a single job. Together they turn a long tender into a ready packet.</p></div></Reveal>
        <Agents />
      </section>

      {/* closing call to action */}
      <section className="relative z-10 mx-auto max-w-4xl px-5 pb-24 pt-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-orange-600/30 via-orange-500/10 to-amber-400/10 p-10 text-center sm:p-14">
            <div aria-hidden className="hm-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 skew-x-12 bg-white/10 blur-xl" />
            <div className="relative mx-auto mb-4 grid h-20 w-20 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20"><AgentRobot state="done" size={64} quiet /></div>
            <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">Ready for your next tender?</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-slate-300">Sign in, upload the PDF and let the agents do the reading. You stay in control of every value.</p>
            <Link to="/login" className="hm-btn hm-glowbtn relative mt-7 inline-flex items-center gap-2 rounded-2xl px-8 py-3.5 text-base font-bold text-white">Sign in to start →</Link>
          </div>
        </Reveal>
      </section>

      <footer className="relative z-10 border-t border-white/10 px-5 py-6 text-center text-xs text-slate-500">
        TenderAuto AI · AI-assisted bid preparation. Always review every value before you submit.
      </footer>
    </div>
  );
}
