import { useRef, useState } from 'react';
import { api, errMsg } from '../../lib/api';

const baseName = (p) => String(p || '').split(/[\\/]/).pop();
const ext = (n) => (String(n).split('.').pop() || '').toUpperCase().slice(0, 4);

// Uploads a file to the document vault and stores its relative path in the field.
// Drop a file on the box or click it; once attached it shows the file name with Replace / Remove.
export default function FileField({ value, onChange, category, label }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [drag, setDrag] = useState(false);
  const [name, setName] = useState('');

  const upload = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('doc_category', category || 'other');
    fd.append('doc_name', label);
    fd.append('file', file);
    setBusy(true); setErr('');
    try { const { data } = await api.post('/vault/documents', fd); setName(data.original_name || file.name); onChange(data.file_path); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const pick = (e) => { upload(e.target.files[0]); e.target.value = ''; };
  const drop = (e) => { e.preventDefault(); setDrag(false); if (!busy) upload(e.dataTransfer.files[0]); };
  const remove = () => { setName(''); onChange(''); };

  const shown = name || baseName(value);
  return (
    <div>
      <input ref={input} type="file" accept=".pdf,.png,.jpg,.jpeg,.docx" className="sr-only" onChange={pick} disabled={busy} />
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-200">{ext(shown) || 'FILE'}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-slate-800" title={shown}>{shown}</div>
            <div className="text-xs font-medium text-emerald-700">{busy ? 'Uploading…' : '✓ Attached'}</div>
          </div>
          <button type="button" className="btn-ghost !py-1" disabled={busy} onClick={() => input.current?.click()}>Replace</button>
          <button type="button" aria-label="Remove file" title="Remove" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" disabled={busy} onClick={remove}>✕</button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={drop}
          className={`flex w-full items-center gap-3 rounded-xl border-2 border-dashed px-4 py-4 text-left transition ${drag ? 'border-orange-400 bg-orange-50' : 'border-slate-300 bg-slate-50/60 hover:border-orange-300 hover:bg-orange-50/50'} ${busy ? 'opacity-70' : ''}`}>
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-orange-600 shadow-sm ring-1 ring-slate-200 ${busy ? 'animate-pulse' : ''}`}>
            {busy
              ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-orange-200 border-t-orange-500" />
              : <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0L8 8m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" /></svg>}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-700">{busy ? 'Uploading…' : 'Click to upload, or drop a file here'}</span>
            <span className="block text-xs text-slate-400">PDF, PNG, JPG or DOCX</span>
          </span>
        </button>
      )}
      {err && <p className="mt-1.5 text-xs text-red-600">{err}</p>}
    </div>
  );
}
