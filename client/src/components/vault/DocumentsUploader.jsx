import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';

const CATEGORIES = ['letterhead', 'seal', 'signature', 'aoa', 'poa', 'ca_certificate', 'udin', 'certification', 'project', 'other'];

export default function DocumentsUploader({ canEdit }) {
  const [docs, setDocs] = useState([]);
  const [category, setCategory] = useState('other');
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => api.get('/vault/documents').then((r) => setDocs(r.data)), []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('doc_category', category); fd.append('doc_name', name); fd.append('file', file);
    try { await api.post('/vault/documents', fd); setName(''); setFile(null); e.target.reset(); setErr(''); load(); }
    catch (x) { setErr(errMsg(x)); }
  };

  const download = async (d) => {
    const { data } = await api.get(`/vault/documents/${d.id}/download`, { responseType: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data); a.download = d.original_name || d.doc_name; a.click();
    URL.revokeObjectURL(a.href);
  };

  const del = async (id) => { if (confirm('Delete this document?')) { await api.delete(`/vault/documents/${id}`); load(); } };

  return (
    <div className="space-y-4">
      {canEdit && (
        <form onSubmit={submit} className="card p-6 grid md:grid-cols-4 gap-4 items-end">
          {err && <p className="md:col-span-4 text-sm text-red-600">{err}</p>}
          <div><label className="label">Category</label>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label">Document name</label><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label className="label">File (PDF/PNG/JPG/DOCX)</label><input type="file" required accept=".pdf,.png,.jpg,.jpeg,.docx" onChange={(e) => setFile(e.target.files[0])} /></div>
          <button className="btn">Upload</button>
        </form>
      )}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Category</th><th>Name</th><th>File</th><th>Size</th><th /></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id} className="border-t">
                <td>{d.doc_category}</td><td>{d.doc_name}</td>
                <td>{d.original_name}</td><td>{Math.round(d.size_bytes / 1024)} KB</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button className="btn-ghost mr-2" onClick={() => download(d)}>Download</button>
                  {canEdit && <button className="btn-ghost" onClick={() => del(d.id)}>Delete</button>}</td>
              </tr>
            ))}
            {!docs.length && <tr><td className="px-3 py-6 text-center text-slate-400" colSpan={5}>No documents yet</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
