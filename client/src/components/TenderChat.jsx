import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import AgentRobot from './AgentRobot';

// Browser voice (free, no server cost): speech recognition needs Chrome / Edge, speech synthesis works in all modern browsers.
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
const plain = (t) => String(t).replace(/\*\*/g, '').replace(/^\s*[-*•]\s+/gm, '').replace(/\(p\.\s?[^)]*\)/g, '').replace(/\s+/g, ' ').trim();
const isHindi = (t) => /[\u0900-\u097F]/.test(t);
// Prefer a natural-sounding female voice for the language (Edge: Neerja / Swara, Chrome: Google voices, Windows: Heera / Kalpana / Zira).
const FEMALE = /neerja|swara|heera|kalpana|veena|lekha|zira|aria|jenny|samantha|susan|hazel|female|woman|google (\u0939\u093f\u0928\u094d\u0926\u0940|hindi)/i;
const MALE = /hemant|ravi|prabhat|madhur|rishi|david|mark|james|george|guy|male\b|man\b/i;
function pickVoice(lang) {
  const vs = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  const score = (v) => (v.lang.replace('_', '-') === lang ? 10 : 0) + (FEMALE.test(v.name) ? 6 : 0) + (/natural|neural|online/i.test(v.name) ? 3 : 0) - (MALE.test(v.name) ? 12 : 0);
  return [...vs].sort((x, y) => score(y) - score(x))[0] || null;
}
const store = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };

const Dots = () => <span className="inline-flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${i * 120}ms` }} />)}</span>;

// Renders **bold**, bullet lines and (p.12) page chips from the model's plain text.
function Text({ t }) {
  return (
    <div className="space-y-1.5">{String(t).split('\n').map((line, i) => {
      const bullet = /^\s*[-*•]\s+/.test(line);
      const parts = line.replace(/^\s*[-*•]\s+/, '').split(/(\*\*[^*]+\*\*|\(p\.\s?\d+(?:[,\s-]+p?\.?\s?\d+)*\))/g).filter(Boolean);
      const el = parts.map((p, k) => (p.startsWith('**') ? <b key={k}>{p.slice(2, -2)}</b> : /^\(p\./.test(p) ? <span key={k} className="mx-0.5 rounded bg-indigo-50 px-1 text-[11px] font-semibold text-indigo-700">{p.slice(1, -1)}</span> : p));
      return bullet ? <div key={i} className="flex gap-2"><span className="text-slate-400">•</span><span>{el}</span></div> : line.trim() ? <p key={i}>{el}</p> : null;
    })}</div>
  );
}

export default function TenderChat({ tender, eligibility }) {
  const key = `chat_${tender.id}`;
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key)) || []; } catch { return []; } });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(-1); // index of the message being read aloud
  const [voiceLang, setVoiceLang] = useState(() => store('saathi_lang', 'en-IN'));
  const [autoSpeak, setAutoSpeak] = useState(() => store('saathi_speak', '0') === '1');
  const rec = useRef(null);
  const byVoice = useRef(false);
  const sendRef = useRef(null);
  const audio = useRef(null);
  const speakId = useRef(0);
  const stopVoice = () => { speakId.current += 1; try { rec.current?.abort(); } catch { /* ignore */ } if (audio.current) { audio.current.pause(); audio.current = null; } if (canSpeak) window.speechSynthesis.cancel(); setListening(false); setSpeaking(-1); };
  useEffect(() => { if (!open) stopVoice(); return stopVoice; }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Natural female voice from the server (free Microsoft voices); the browser's own voice is the fallback.
  const speak = async (text, idx) => {
    const wasSpeaking = speaking === idx;
    speakId.current += 1;
    const mine = speakId.current;
    if (audio.current) { audio.current.pause(); audio.current = null; }
    if (canSpeak) window.speechSynthesis.cancel();
    if (wasSpeaking) { setSpeaking(-1); return; }
    setSpeaking(idx);
    const hindi = isHindi(text);
    try {
      const { data } = await api.post('/tts', { text: plain(text).slice(0, 2400), lang: hindi ? 'hi' : 'en' }, { responseType: 'blob' });
      if (speakId.current !== mine) return;
      const url = URL.createObjectURL(data);
      const a = new Audio(url);
      audio.current = a;
      a.onended = () => { URL.revokeObjectURL(url); if (speakId.current === mine) setSpeaking(-1); };
      a.onerror = () => { if (speakId.current === mine) setSpeaking(-1); };
      await a.play();
    } catch {
      if (speakId.current !== mine) return;
      if (!canSpeak) { setSpeaking(-1); return; }
      const u = new SpeechSynthesisUtterance(plain(text));
      const lang = hindi ? 'hi-IN' : 'en-IN';
      u.lang = lang; u.voice = pickVoice(lang); u.rate = 0.98; u.pitch = 1.05;
      u.onend = () => setSpeaking(-1); u.onerror = () => setSpeaking(-1);
      window.speechSynthesis.speak(u);
    }
  };

  const listen = () => {
    if (!SR) return;
    if (listening) { rec.current?.stop(); return; }
    if (canSpeak) window.speechSynthesis.cancel();
    setSpeaking(-1); setErr('');
    const r = new SR();
    r.lang = voiceLang; r.interimResults = true; r.continuous = false;
    let finalText = '';
    r.onresult = (e) => {
      let t = '';
      for (let i = 0; i < e.results.length; i += 1) t += e.results[i][0].transcript;
      setQ(t);
      if (e.results[e.results.length - 1].isFinal) finalText = t;
    };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setErr('Microphone is blocked. Allow the microphone for this site in the browser address bar and try again.'); else if (e.error !== 'no-speech' && e.error !== 'aborted') setErr(`Voice input problem (${e.error}). Please type your question.`); };
    r.onend = () => { setListening(false); if (finalText.trim().length > 1) { byVoice.current = true; sendRef.current?.(finalText); } };
    rec.current = r; setListening(true);
    try { r.start(); } catch { setListening(false); }
  };
  const toggleLang = () => { const n = voiceLang === 'en-IN' ? 'hi-IN' : 'en-IN'; setVoiceLang(n); try { localStorage.setItem('saathi_lang', n); } catch { /* ignore */ } };
  const toggleSpeak = () => { const n = !autoSpeak; setAutoSpeak(n); if (!n && canSpeak) { window.speechSynthesis.cancel(); setSpeaking(-1); } try { localStorage.setItem('saathi_speak', n ? '1' : '0'); } catch { /* ignore */ } };
  const end = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(msgs.slice(-40))); end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy, key]);

  const ans = { ELIGIBLE: 'YES', ELIGIBLE_AFTER_DATA: 'NOT YET', NOT_ELIGIBLE: 'NO' }[eligibility?.overall];
  const chips = [
    ans && { icon: '🎯', text: `Why is the result ${ans}?` },
    { icon: '🚀', text: 'What should I do first?' },
    { icon: '📝', text: 'Explain the important instructions' },
    { icon: '📅', text: 'Key dates and EMD?' },
  ].filter(Boolean);

  const send = async (text) => {
    const question = (text ?? q).trim();
    if (!question || busy) return;
    const viaVoice = byVoice.current; byVoice.current = false;
    setErr(''); setQ(''); setBusy(true);
    const history = msgs.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: 'user', content: question }]);
    try {
      const { data } = await api.post(`/tenders/${tender.id}/chat`, { question, history });
      const aIdx = msgs.length + 1;
      setMsgs((m) => [...m, { role: 'assistant', content: data.answer, sources: data.sources }]);
      if (viaVoice || autoSpeak) speak(data.answer, aIdx);
    } catch (x) { setErr(x.response?.data?.error || x.message); } finally { setBusy(false); }
  };

  sendRef.current = send;

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} className="group fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 p-[2px] shadow-2xl shadow-violet-500/30 transition hover:-translate-y-0.5 hover:shadow-violet-500/50" aria-label="Ask Tender Saathi">
          <span className="flex items-center gap-1 rounded-full bg-white py-1 pl-1.5 pr-4">
            <span className="relative -my-2"><AgentRobot state="working" size={42} quiet /><span className="absolute right-1 top-3 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"><span className="absolute inset-0 animate-ping rounded-full bg-emerald-400" /></span></span>
            <span className="text-left leading-tight"><span className="block text-[13px] font-extrabold text-slate-900">Ask Tender Saathi</span><span className="block text-[11px] font-medium text-slate-500">Your tender companion</span></span>
          </span>
        </button>)}
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="fixed inset-0 z-50 flex animate-fade-up flex-col overflow-hidden bg-white shadow-2xl shadow-indigo-900/30 ring-1 ring-black/5 sm:bottom-4 sm:left-auto sm:right-4 sm:top-auto sm:h-[40rem] sm:max-h-[calc(100vh-2rem)] sm:w-[22rem] sm:rounded-3xl">
            {/* header */}
            <div className="relative overflow-hidden bg-gradient-to-br from-indigo-700 via-violet-600 to-fuchsia-600 px-4 pb-3 pt-3 text-white">
              <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-16 left-10 h-36 w-36 rounded-full bg-fuchsia-300/20 blur-2xl" />
              <div className="relative flex items-center gap-3">
                <div className="-my-2 -ml-2 shrink-0"><AgentRobot state={busy || speaking >= 0 || listening ? 'working' : 'done'} size={52} quiet /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-base font-extrabold tracking-tight">Tender Saathi <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />online</span></div>
                  <div className="text-xs text-white/80">Your tender companion</div>
                </div>
                {canSpeak && <button onClick={toggleSpeak} className={`grid h-8 w-8 place-items-center rounded-full transition ${autoSpeak ? 'bg-white text-violet-700' : 'bg-white/15 hover:bg-white/25'}`} title={autoSpeak ? 'Reading answers aloud: on' : 'Read answers aloud: off'} aria-label="Toggle reading answers aloud"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /></svg></button>}
                {msgs.length > 0 && <button onClick={() => { stopVoice(); setMsgs([]); setErr(''); }} className="grid h-8 w-8 place-items-center rounded-full bg-white/15 transition hover:bg-white/25" title="Clear chat" aria-label="Clear chat"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14" /></svg></button>}
                <button onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-white/15 transition hover:bg-white/25" aria-label="Close"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
              </div>
              <div className="relative mt-2 truncate rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white/90 ring-1 ring-white/20" title={tender.title}>📄 {tender.title}</div>
            </div>

            {/* conversation */}
            <div className="relative flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-slate-50 to-white px-3 py-3">
              {!msgs.length && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
                    <p className="text-sm font-bold text-slate-900">Namaste! 🙏 I am Tender Saathi.</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">Ask me anything about this tender: why you got this result, what a clause means, or what to do next.</p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400">Talk to me in</span>
                      {['English', 'हिन्दी', 'Hinglish'].map((l) => <span key={l} className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700 ring-1 ring-violet-100">{l}</span>)}
                      <span className="text-slate-400">- anything works</span>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Try asking</div>
                    <div className="grid grid-cols-2 gap-2">
                      {chips.map((c) => (
                        <button key={c.text} onClick={() => send(c.text)} className="group flex flex-col items-start gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md hover:shadow-violet-500/10">
                          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-50 to-fuchsia-50 text-base">{c.icon}</span>
                          <span className="text-xs font-semibold leading-snug text-slate-700 group-hover:text-violet-700">{c.text}</span>
                        </button>))}
                    </div>
                  </div>
                </div>)}
              {msgs.map((m, i) => (
                <div key={i} className={`flex items-end gap-2 ${m.role === 'user' ? 'justify-end' : ''}`}>
                  {m.role !== 'user' && <div className="-mb-1 shrink-0"><AgentRobot state="done" size={30} quiet /></div>}
                  <div className={`max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20' : 'rounded-2xl rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm'}`}>
                    {m.role === 'user' ? m.content : <Text t={m.content} />}
                    {m.role !== 'user' && canSpeak && <button type="button" onClick={() => speak(m.content, i)} className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${speaking === i ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-violet-50 hover:text-violet-700'}`}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7" /></svg>{speaking === i ? 'Stop' : 'Listen'}</button>}
                  </div>
                </div>))}
              {busy && (
                <div className="flex items-end gap-2">
                  <div className="-mb-1 shrink-0"><AgentRobot state="working" size={30} quiet /></div>
                  <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 shadow-sm"><span className="text-xs font-medium text-slate-500">Reading the tender</span><Dots /></div>
                </div>)}
              {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{err}</p>}
              <div ref={end} />
            </div>

            {/* voice mode: shown while the microphone is listening */}
            {listening && (
              <div className="absolute inset-0 z-10 flex animate-fade-up flex-col items-center justify-center gap-4 bg-white/90 px-6 text-center backdrop-blur-md">
                <div className="relative grid h-36 w-36 place-items-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-fuchsia-300/40" />
                  <span className="absolute inset-3 animate-pulse rounded-full bg-violet-300/50" />
                  <span className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-xl shadow-violet-500/40">
                    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>
                  </span>
                </div>
                <div className="flex h-8 items-end gap-1">{[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} className="vc-bar w-1.5 rounded-full bg-gradient-to-t from-indigo-500 to-fuchsia-500" style={{ animationDelay: `${i * 0.12}s` }} />)}</div>
                <div>
                  <div className="text-base font-extrabold text-slate-900">Listening…</div>
                  <div className="text-xs text-slate-500">Speak now in {voiceLang === 'en-IN' ? 'English or Hinglish' : 'Hindi'}. I will send it when you stop.</div>
                </div>
                <div className="min-h-[3rem] max-w-xs text-sm font-medium leading-snug text-violet-700">{q ? `“${q}”` : ''}</div>
                <button type="button" onClick={listen} className="rounded-full bg-rose-500 px-5 py-2 text-sm font-bold text-white shadow-lg shadow-rose-500/30 transition hover:bg-rose-600">Stop</button>
              </div>)}
            </div>

            {/* Saathi is reading the answer aloud */}
            {speaking >= 0 && !listening && (
              <div className="flex items-center gap-3 border-t border-violet-100 bg-violet-50 px-4 py-2">
                <div className="flex h-5 items-end gap-0.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="vc-bar w-1 rounded-full bg-violet-500" style={{ animationDelay: `${i * 0.12}s` }} />)}</div>
                <span className="flex-1 text-xs font-semibold text-violet-700">Tender Saathi is speaking…</span>
                <button type="button" onClick={stopVoice} className="rounded-full bg-violet-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-violet-700">Stop</button>
              </div>)}

            {/* input */}
            <form className="border-t border-slate-100 bg-white p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-4 pr-1.5 transition focus-within:border-violet-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-violet-100">
                <input className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} placeholder={listening ? 'Listening… speak now' : 'Ask in English, Hindi or Hinglish…'} autoFocus />
                {SR && (
                  <>
                    <button type="button" onClick={toggleLang} className="shrink-0 rounded-full bg-slate-200/70 px-2 py-1 text-[11px] font-bold text-slate-600 transition hover:bg-violet-100 hover:text-violet-700" title="Voice language: tap to switch between English / Hinglish and Hindi">{voiceLang === 'en-IN' ? 'EN' : 'हि'}</button>
                    <button type="button" onClick={listen} disabled={busy} className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full transition disabled:opacity-40 ${listening ? 'bg-rose-500 text-white' : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:text-violet-700'}`} title={listening ? 'Stop listening' : 'Ask by voice'} aria-label="Ask by voice">
                      {listening && <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/60" />}
                      <svg className="relative" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>
                    </button>
                  </>)}
                <button className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white shadow-md shadow-violet-500/30 transition enabled:hover:scale-105 disabled:opacity-40" disabled={busy || q.trim().length < 2} aria-label="Send">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>
              </div>
            </form>
          </aside>
        </>)}
    </>
  );
}
