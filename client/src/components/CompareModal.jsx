import { useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';

function Pane({ title, tone, url, err }) {
  return (
    <div className="flex min-h-0 flex-1 animate-pop flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
      <div className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold ${tone}`}><span className="h-2 w-2 rounded-full bg-current" />{title}</div>
      <div className="relative min-h-0 flex-1 bg-slate-100">
        {err ? <p className="p-4 text-sm text-red-600">{err}</p>
          : url ? <iframe title={title} src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="h-full w-full" />
            : <div className="skeleton absolute inset-0" />}
      </div>
    </div>
  );
}

// Side by side: the blank tender pages vs. the auto-filled PDF.
export default function CompareModal({ tenderId, out, onClose }) {
  const [urls, setUrls] = useState({});
  const [errs, setErrs] = useState({});
  useEffect(() => {
    let dead = false; const made = [];
    for (const which of ['original', 'filled']) {
      api.get(`/tenders/${tenderId}/annexures/${encodeURIComponent(out.doc_id)}/view`, { params: { which, hl: 1 }, responseType: 'blob' })
        .then((r) => { const u = URL.createObjectURL(r.data); made.push(u); if (!dead) setUrls((c) => ({ ...c, [which]: u })); })
        .catch(async (x) => {
          let m = errMsg(x);
          try { m = JSON.parse(await x.response.data.text()).error || m; } catch { /* keep */ }
          if (!dead) setErrs((c) => ({ ...c, [which]: m }));
        });
    }
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { dead = true; made.forEach(URL.revokeObjectURL); window.removeEventListener('keydown', esc); };
  }, [tenderId, out.doc_id, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in bg-slate-900/60 p-4 backdrop-blur-md" onClick={onClose}>
      <div className="flex h-[92vh] w-full max-w-7xl flex-col gap-3 animate-pop rounded-3xl bg-gradient-to-br from-slate-50 to-indigo-50 p-5 shadow-2xl ring-1 ring-white/60" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div><h3 className="text-lg font-bold">Annexure {out.annexure_no}: {out.title}</h3>
            <p className="text-xs text-slate-500">Left: original tender pages · Right: auto-filled by TenderAuto AI</p></div>
          <button className="btn-ghost" onClick={onClose}>Close ✕</button>
        </div>
        {(() => {
          const filled = out.marks ? out.marks.filter((m) => !m.miss).length : null;
          const need = out.marks ? out.marks.filter((m) => m.miss).length : null;
          if (out.kind === 'reference' && !filled) return <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-800"><b>Information only.</b> This section has nothing for the bidder to fill, so both sides are the same. It is kept for reference.</p>;
          if (out.marks === undefined) return <p className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">Re-run the analysis to see highlights of what was filled.</p>;
          return (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm">
              <span className="inline-flex items-center gap-2"><span className="h-3 w-5 rounded-sm bg-yellow-300 ring-1 ring-yellow-500" /><b>{filled}</b> value(s) filled in</span>
              <span className="inline-flex items-center gap-2"><span className="h-3 w-5 rounded-sm bg-orange-400 ring-1 ring-orange-600" /><b>{need}</b> need data / manual</span>
              {!filled && !need && <span className="text-slate-500">Nothing was written on these pages.</span>}
              {out.unplaced?.length > 0 && <span className="text-amber-700">{out.unplaced.length} item(s) could not be placed (see the Word copy)</span>}
            </div>);
        })()}
        <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
          <Pane title="Original · blank tender pages" tone="bg-slate-100 text-slate-700" url={urls.original} err={errs.original} />
          <Pane title="Auto-filled by TenderAuto AI" tone="bg-emerald-50 text-emerald-700" url={urls.filled} err={errs.filled} />
        </div>
      </div>
    </div>
  );
}
