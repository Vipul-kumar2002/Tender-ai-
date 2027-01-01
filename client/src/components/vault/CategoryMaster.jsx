import { useState } from 'react';
import { api, errMsg } from '../../lib/api';

// Admin panel: the master list of document categories (add, rename, hide, remove).
export default function CategoryMaster({ cats, onChanged }) {
  const [label, setLabel] = useState('');
  const [desc, setDesc] = useState('');
  const [edit, setEdit] = useState(null); // { id, label, description }
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setBusy(true); setErr('');
    try { await fn(); await onChanged(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const add = (e) => { e.preventDefault(); run(async () => { await api.post('/vault/document-categories', { label, description: desc || null }); setLabel(''); setDesc(''); }); };
  const save = () => run(async () => { await api.put(`/vault/document-categories/${edit.id}`, { label: edit.label, description: edit.description || null }); setEdit(null); });
  const toggle = (c) => run(() => api.put(`/vault/document-categories/${c.id}`, { active: !c.active }));
  const remove = (c) => { if (window.confirm(`Remove the category "${c.label}"?`)) run(() => api.delete(`/vault/document-categories/${c.id}`)); };

  return (
    <div className="card animate-fade-up space-y-4 p-6">
      <div>
        <h3 className="text-lg font-bold text-slate-900">Document categories</h3>
        <p className="text-sm text-slate-500">This list fills the Category box when you upload. Hide a category to stop using it (old documents keep it). Remove works only when no document uses it.</p>
      </div>
      {err && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      <form onSubmit={add} className="grid items-end gap-3 md:grid-cols-[1fr_1.4fr_auto]">
        <div><label className="label">New category name</label><input className="input" required minLength={2} maxLength={80} placeholder="e.g. GST certificate" value={label} onChange={(e) => setLabel(e.target.value)} /></div>
        <div><label className="label">What it is for (optional)</label><input className="input" maxLength={300} placeholder="e.g. GST registration certificate" value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        <button className="btn" disabled={busy}>+ Add category</button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="tbl">
          <thead><tr><th>Category</th><th>Description</th><th>Documents</th><th>Status</th><th /></tr></thead>
          <tbody>
            {cats.map((c) => (
              <tr key={c.id} className={`border-t ${c.active ? '' : 'bg-slate-50 text-slate-400'}`}>
                {edit?.id === c.id ? (<>
                  <td><input className="input" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></td>
                  <td><input className="input" value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></td>
                  <td>{c.used}</td><td />
                  <td className="whitespace-nowrap px-3 py-2 text-right"><button className="btn !px-3 !py-1.5" disabled={busy} onClick={save}>Save</button> <button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></td>
                </>) : (<>
                  <td className="font-medium text-slate-800"><span className={c.active ? '' : 'text-slate-400'}>{c.label}</span><span className="ml-2 text-xs font-normal text-slate-400">{c.code}</span></td>
                  <td className="text-sm">{c.description}</td>
                  <td>{c.used}</td>
                  <td><span className={`pill ${c.active ? 'pill-green' : 'pill-slate'}`}>{c.active ? 'In use' : 'Hidden'}</span></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button className="btn-ghost mr-1" onClick={() => setEdit({ id: c.id, label: c.label, description: c.description })}>Edit</button>
                    {c.code !== 'other' && <button className="btn-ghost mr-1" disabled={busy} onClick={() => toggle(c)}>{c.active ? 'Hide' : 'Show again'}</button>}
                    {c.code !== 'other' && <button className="btn-ghost !text-red-600" disabled={busy || c.used > 0} title={c.used > 0 ? 'Documents use this category. Hide it instead.' : 'Remove'} onClick={() => remove(c)}>Remove</button>}
                  </td>
                </>)}
              </tr>))}
            {!cats.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">No categories yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
