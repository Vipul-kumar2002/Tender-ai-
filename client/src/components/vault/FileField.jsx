import { useState } from 'react';
import { api, errMsg } from '../../lib/api';

// Uploads a file to the document vault and stores its relative path in the field.
export default function FileField({ value, onChange, category, label }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const pick = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('doc_category', category || 'other');
    fd.append('doc_name', label);
    fd.append('file', file);
    setBusy(true); setErr('');
    try { const { data } = await api.post('/vault/documents', fd); onChange(data.file_path); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };

  return (
    <div className="text-sm">
      <input type="file" accept=".pdf,.png,.jpg,.jpeg,.docx" onChange={pick} disabled={busy} />
      {value && <p className="text-xs text-green-700 mt-1">Attached: {value}</p>}
      {busy && <p className="text-xs text-slate-500">Uploading…</p>}
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}
