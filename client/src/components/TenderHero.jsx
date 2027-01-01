const STATUS = {
  none: ['Not analyzed yet', 'bg-slate-100 text-slate-600 ring-slate-200', 'bg-slate-400'],
  running: ['Analysis running', 'bg-indigo-50 text-indigo-700 ring-indigo-200', 'bg-indigo-500 animate-pulse'],
  checkpoint: ['Eligibility checked · waiting for your response', 'bg-violet-50 text-violet-700 ring-violet-200', 'bg-violet-500'],
  done: ['Analysis done', 'bg-emerald-50 text-emerald-700 ring-emerald-200', 'bg-emerald-500'],
  failed: ['Analysis failed', 'bg-rose-50 text-rose-700 ring-rose-200', 'bg-rose-500'],
  cancelled: ['Stopped', 'bg-amber-50 text-amber-700 ring-amber-200', 'bg-amber-500'],
};
const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

export default function TenderHero({ tender, run, company, companies, onCompany, onAnalyze, onDownload }) {
  const st = STATUS[run ? (STATUS[run.status] ? run.status : 'failed') : 'none'];
  const sc = tender.selected_category || {};
  const files = tender.uploaded_files || [];
  const cats = [sc.classification, sc.service_line_1_category && `Website: ${sc.service_line_1_category}`, sc.service_line_2_category && `Mobile: ${sc.service_line_2_category}`].filter(Boolean);
  const running = run?.status === 'running';
  const empty = company && !company.gstin && !company.cin;
  return (
    <div className="card relative overflow-hidden p-0">
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-violet-500/10 blur-3xl" />
      <div className={`relative grid gap-6 p-6 ${run ? 'lg:grid-cols-[1fr_auto]' : ''}`}>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${st[1]}`}><span className={`h-1.5 w-1.5 rounded-full ${st[2]}`} />{st[0]}</span>
            {tender.rfe_number && <span className="rounded-md bg-slate-900 px-2 py-1 font-mono text-[11px] text-white">{tender.rfe_number}</span>}
            {tender.created_at && <span className="text-xs text-slate-400">Added {new Date(tender.created_at).toLocaleDateString()}</span>}
          </div>
          <h2 className="line-clamp-2 text-2xl font-extrabold leading-tight tracking-tight text-slate-900">{tender.title}</h2>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {files.map((f) => <span key={f.name} className="pill pill-slate">📄 {f.name}</span>)}
            {cats.length ? cats.map((c) => <span key={c} className="pill pill-blue">{c}</span>) : <span className="pill pill-slate">Category: suggested after analysis</span>}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/70 p-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-extrabold text-white shadow">{initials(company?.name)}</div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Bidding as</div>
              <div className="truncate font-bold text-slate-800">{company?.name || 'No company selected'}</div>
              <div className="text-xs text-slate-500">{company?.gstin ? `GSTIN ${company.gstin}` : 'GSTIN not set'}</div>
            </div>
            <select className="input !w-auto !py-1.5 text-sm font-semibold" value={tender.company_id || ''} disabled={running} onChange={(e) => onCompany(e.target.value)} aria-label="Change company">
              {!company && <option value="">Select company…</option>}
              {companies.map((c) => <option key={c.id} value={c.id}>{c.legal_name || `Company #${c.id} (unnamed)`}</option>)}
            </select>
          </div>
          {empty && <p className="mt-2 text-xs text-amber-700">⚠ This company has little data in the Vault, so most fields will be marked [MISSING].</p>}
        </div>
        {run && run.status !== 'checkpoint' && <div className="flex flex-col items-stretch justify-center gap-2 lg:w-56">
          <button className="btn !py-3 text-base" onClick={onAnalyze} disabled={running}>↻ Re-run analysis</button>
          {run.status === 'done' && <button className="btn-ghost" onClick={onDownload}>⬇ Download Bid Pack (ZIP)</button>}
        </div>}
      </div>
    </div>
  );
}
