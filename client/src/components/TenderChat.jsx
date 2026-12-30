import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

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
  const end = useRef(null);
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(msgs.slice(-40))); end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy, key]);

  const ans = { ELIGIBLE: 'YES', ELIGIBLE_AFTER_DATA: 'NOT YET', NOT_ELIGIBLE: 'NO' }[eligibility?.overall];
  const chips = [ans && `Why is the result ${ans}?`, 'What should I do first?', "Explain the 'do by hand' items", 'Key dates and EMD?'].filter(Boolean);

  const send = async (text) => {
    const question = (text ?? q).trim();
    if (!question || busy) return;
    setErr(''); setQ(''); setBusy(true);
    const history = msgs.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: 'user', content: question }]);
    try {
      const { data } = await api.post(`/tenders/${tender.id}/chat`, { question, history });
      setMsgs((m) => [...m, { role: 'assistant', content: data.answer, sources: data.sources }]);
    } catch (x) { setErr(x.response?.data?.error || x.message); } finally { setBusy(false); }
  };

  return (
    <>
      {!open && <button onClick={() => setOpen(true)} className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-bold text-white shadow-2xl shadow-indigo-500/40 transition hover:scale-105">✨ Ask AI about this tender</button>}
      {open && (
        <aside className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-md animate-fade-up flex-col border-l border-slate-200 bg-white shadow-2xl">
          <div className="flex items-start gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 p-4 text-white">
            <div className="min-w-0 flex-1"><div className="text-xs font-semibold uppercase tracking-widest opacity-80">Ask AI</div><div className="line-clamp-2 text-sm font-bold leading-snug">{tender.title}</div>
              <div className="mt-1 text-[11px] opacity-80">Answers use this tender, your eligibility result and your Vault. Uses a little Gemini quota.</div></div>
            <button onClick={() => setOpen(false)} className="rounded-lg bg-white/15 px-2.5 py-1 text-sm font-bold hover:bg-white/25" aria-label="Close">✕</button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {!msgs.length && (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">Ask me anything: why you got this result, what a clause means, or what to do next. Try one of these:</p>
                <div className="flex flex-wrap gap-2">{chips.map((c) => <button key={c} onClick={() => send(c)} className="rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">{c}</button>)}</div>
              </div>)}
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm ${m.role === 'user' ? 'rounded-br-sm bg-indigo-600 text-white' : 'rounded-bl-sm bg-white text-slate-800 shadow-sm ring-1 ring-slate-200'}`}>
                  {m.role === 'user' ? m.content : <Text t={m.content} />}
                </div>
              </div>))}
            {busy && <div className="flex"><div className="rounded-2xl rounded-bl-sm bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200"><Dots /></div></div>}
            {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
            <div ref={end} />
          </div>
          <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input className="input flex-1" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question…" autoFocus />
            <button className="btn" disabled={busy || q.trim().length < 2}>Send</button>
          </form>
          {msgs.length > 0 && <button className="border-t border-slate-100 py-1.5 text-xs text-slate-400 hover:text-rose-600" onClick={() => { setMsgs([]); setErr(''); }}>Clear chat</button>}
        </aside>)}
    </>
  );
}
