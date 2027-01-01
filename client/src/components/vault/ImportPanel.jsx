import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errMsg } from '../../lib/api';

const BADGE = {
  new: ['New', 'bg-emerald-100 text-emerald-700'],
  fill: ['Fills missing', 'bg-sky-100 text-sky-700'],
  changed: ['Changed', 'bg-amber-100 text-amber-800'],
  same: ['Same', 'bg-slate-100 text-slate-500'],
};
const show = (v) => (v == null || v === '' ? '—' : String(v));

// "Import from PDF" + "Versions" for the Company Vault page. Nothing is saved until the user ticks and applies.
export default function ImportPanel({ isAdmin, onChanged }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState(null); // { extracted, items, summary }
  const [ticked, setTicked] = useState({});
  const [showSame, setShowSame] = useState(false);
  const [versions, setVersions] = useState(null); // null = closed
  const [loadingV, setLoadingV] = useState(false);

  const loadVersions = useCallback(async () => {
    setLoadingV(true);
    try { const { data } = await api.get('/vault/versions'); setVersions(data); } catch (x) { setErr(errMsg(x)); } finally { setLoadingV(false); }
  }, []);
  useEffect(() => { if (versions) loadVersions(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setFile(f); setErr(''); setMsg(''); setPreview(null); setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', f);
      const { data } = await api.post('/vault/import/preview', fd);
      setPreview(data);
      setTicked(Object.fromEntries(data.items.filter((i) => i.status !== 'same').map((i) => [i.id, true])));
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };

  const apply = async () => {
    const ids = Object.keys(ticked).filter((k) => ticked[k]);
    if (!ids.length) return;
    setBusy(true); setErr('');
    try {
      const fd = new FormData();
      fd.append('file', file); fd.append('extracted', JSON.stringify(preview.extracted)); fd.append('ids', JSON.stringify(ids));
      const { data } = await api.post('/vault/import/apply', fd);
      setMsg(`Saved ${data.applied} item${data.applied === 1 ? '' : 's'} from ${file.name}. An earlier copy is kept under Versions.`);
      setPreview(null); setFile(null);
      onChanged?.();
      if (versions) loadVersions();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };

  const restore = async (v) => {
    if (!confirm(`Go back to "${v.label}" (${new Date(v.created_at).toLocaleString()})?\n\nThe vault is set to that version. What you have now is saved as a new version first, so you can come back.`)) return;
    setBusy(true); setErr('');
    try { await api.post(`/vault/versions/${v.id}/restore`); setMsg(`Vault restored to "${v.label}".`); onChanged?.(); await loadVersions(); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const download = async (v) => {
    try {
      const { data } = await api.get(`/vault/versions/${v.id}/download`, { responseType: 'blob' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = v.source_file || 'company-details.pdf'; a.click();
    } catch (x) { setErr(errMsg(x)); }
  };

  const items = preview?.items || [];
  const visible = items.filter((i) => showSame || i.status !== 'same');
  const chosen = Object.values(ticked).filter(Boolean).length;

  return (
    <div className="mt-4 rounded-2xl border border-dashed border-orange-300/70 bg-orange-50/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-100 to-amber-50 text-xl ring-1 ring-orange-200/60">✨</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-800">Fill the vault from a company details PDF</div>
          <div className="text-xs text-slate-500">Upload one PDF with the company details. You review what will be added or changed before anything is saved, and every import is kept as a version.</div>
        </div>
        {isAdmin && <>
          <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={pick} />
          <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>{busy && !preview ? 'Reading the PDF…' : '⬆ Import from PDF'}</button>
        </>}
        <button type="button" className="btn-ghost" onClick={() => (versions ? setVersions(null) : loadVersions())}>{versions ? 'Hide versions' : 'Versions'}</button>
      </div>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      {msg && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}

      {preview && (
        <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="text-sm font-bold text-slate-900">Review what {file?.name} will change</div>
            <span className="pill pill-green">{preview.summary.new} new</span>
            <span className="pill pill-blue">{preview.summary.fill} fill missing</span>
            <span className="pill pill-slate">{preview.summary.changed} changed</span>
            {preview.summary.same > 0 && <button type="button" className="ml-auto text-xs text-slate-500 underline" onClick={() => setShowSame((x) => !x)}>{showSame ? 'Hide' : 'Show'} {preview.summary.same} unchanged</button>}
          </div>
          {!items.length && <p className="text-sm text-slate-600">Nothing usable was found in this PDF.</p>}
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {visible.map((it) => (
              <label key={it.id} className={`block rounded-lg bg-white p-3 ring-1 ring-slate-900/5 ${it.status === 'same' ? 'opacity-60' : 'cursor-pointer'}`}>
                <div className="flex items-center gap-2">
                  {it.status !== 'same' && <input type="checkbox" checked={!!ticked[it.id]} onChange={(e) => setTicked({ ...ticked, [it.id]: e.target.checked })} />}
                  <span className="text-sm font-semibold text-slate-800">{it.title}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[it.status][1]}`}>{BADGE[it.status][0]}</span>
                </div>
                {it.changes.length > 0 && (
                  <ul className="mt-2 space-y-1 pl-6 text-xs text-slate-600">
                    {it.changes.map((c) => (
                      <li key={c.field} className="flex flex-wrap gap-x-2"><span className="w-40 shrink-0 text-slate-400">{c.label}</span>
                        {c.kind === 'changed' ? <span><s className="text-rose-500">{show(c.old)}</s> → <b className="text-slate-900">{show(c.new)}</b></span> : <b className="text-slate-900">{show(c.new)}</b>}</li>))}
                  </ul>)}
              </label>))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn" disabled={busy || !chosen} onClick={apply}>{busy ? 'Saving…' : `Save ${chosen} selected`}</button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setPreview(null); setFile(null); }}>Cancel</button>
            <span className="text-xs text-slate-500">Values the PDF does not state are never erased. The AI can misread, so check the numbers.</span>
          </div>
        </div>
      )}

      {versions && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="mb-2 text-sm font-bold text-slate-800">Versions</div>
          {loadingV && <p className="text-sm text-slate-400">Loading…</p>}
          {!loadingV && !versions.length && <p className="text-sm text-slate-500">No versions yet. One is saved every time you import a PDF.</p>}
          <ul className="divide-y divide-slate-100">
            {versions.map((v, i) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 py-2">
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{v.label}{i === 0 && <span className="ml-2 pill pill-green">latest</span>}</div><div className="text-xs text-slate-400">{new Date(v.created_at).toLocaleString()}</div></div>
                {v.source_file && <button type="button" className="btn-ghost !py-1" onClick={() => download(v)}>PDF</button>}
                {isAdmin && i > 0 && <button type="button" className="btn-ghost !py-1" disabled={busy} onClick={() => restore(v)}>Use this version</button>}
              </li>))}
          </ul>
        </div>
      )}
    </div>
  );
}
