const STEPS = [
  ['📖', 'Parser', 'Reads every page, skips junk'],
  ['🎯', 'Eligibility', 'Finds PQ / TQ criteria'],
  ['📎', 'Proofs', 'Lists documents to attach'],
  ['📝', 'Annexures', 'Finds forms to fill'],
  ['🔑', 'Key facts', 'Dates, money, penalties'],
  ['⚖️', 'Compliance', 'Checks your Vault'],
  ['✍️', 'Auto-fill', 'Fills the original PDF'],
  ['🛡️', 'QA audit', 'Flags what needs review'],
];
const GET = [
  ['🚦', 'Go / No-Go verdict', 'and which category you can bid in'],
  ['🔑', 'Key facts', 'deadlines, EMD, validity, penalties'],
  ['✅', 'Compliance matrix', 'ready, missing, shortfall per criterion'],
  ['📄', 'Filled annexures', 'on the original PDF + editable Word'],
  ['📦', 'Bid packets', 'Technical and Financial ZIP + Master_Checklist.xlsx'],
];

export default function PreRun({ onAnalyze, companyName }) {
  return (
    <div className="grid animate-fade-up gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section className="card p-6">
        <h3 className="text-lg font-bold text-slate-800">Ready to analyze</h3>
        <p className="mb-5 text-sm text-slate-500">8 AI agents will read this document one after another.</p>
        <ol className="grid gap-3 sm:grid-cols-2">
          {STEPS.map(([ico, name, job], i) => (
            <li key={name} className="flex animate-fade-up items-center gap-3 rounded-xl border border-slate-200 bg-white p-3" style={{ animationDelay: `${i * 60}ms` }}>
              <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-xl">{ico}
                <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-indigo-600 text-[9px] font-bold text-white">{i + 1}</span></div>
              <div className="min-w-0"><div className="text-sm font-bold text-slate-800">{name}</div><div className="truncate text-xs text-slate-500">{job}</div></div>
            </li>))}
        </ol>
      </section>
      <section className="card flex flex-col p-6">
        <h3 className="mb-3 text-lg font-bold text-slate-800">What you will get</h3>
        <ul className="flex-1 space-y-3">
          {GET.map(([ico, t, s]) => <li key={t} className="flex gap-3"><span className="text-xl">{ico}</span><div><div className="text-sm font-semibold text-slate-800">{t}</div><div className="text-xs text-slate-500">{s}</div></div></li>)}
        </ul>
        <button className="btn mt-5 !py-3 text-base" onClick={onAnalyze}>✨ Analyze for {companyName || 'this company'}</button>
        <p className="mt-2 text-center text-xs text-slate-400">Takes about 2-4 minutes · uses Gemini (cost appears in AI Usage)</p>
      </section>
    </div>
  );
}
