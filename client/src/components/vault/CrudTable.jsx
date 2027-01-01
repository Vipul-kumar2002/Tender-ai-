import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import FileField from './FileField';

const blank = (fields) => Object.fromEntries(fields.map((f) => [f.name, f.type === 'checkbox' ? false : f.type === 'json' ? (f.template || '{}') : '']));

export default function CrudTable({ cfg, canEdit }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null); // {id?, values}
  const [err, setErr] = useState('');

  const load = useCallback(() => api.get(`/vault/${cfg.path}`).then((r) => setRows(r.data)), [cfg.path]);
  useEffect(() => { load(); }, [load]);

  const edit = (row) => {
    const v = blank(cfg.fields);
    for (const f of cfg.fields) {
      const x = row?.[f.name];
      if (x == null) continue;
      v[f.name] = f.type === 'json' ? JSON.stringify(f.template ? { ...JSON.parse(f.template), ...x } : x, null, 2) : f.type === 'date' ? String(x).slice(0, 10) : x;
    }
    setForm({ id: row?.id, values: v }); setErr('');
  };

  const save = async (e) => {
    e.preventDefault();
    const body = {};
    for (const f of cfg.fields) {
      const v = form.values[f.name];
      if (f.type === 'json') { try { body[f.name] = JSON.parse(v || '{}'); } catch { return setErr(`${f.label} is not valid JSON`); } }
      else if (f.type === 'checkbox') body[f.name] = !!v;
      else if (f.type === 'number') body[f.name] = v === '' ? null : Number(v);
      else body[f.name] = v === '' ? null : v;
    }
    try {
      await (form.id ? api.put(`/vault/${cfg.path}/${form.id}`, body) : api.post(`/vault/${cfg.path}`, body));
      setForm(null); load();
    } catch (x) { setErr(errMsg(x)); }
  };

  const del = async (id) => {
    if (!confirm('Delete this record?')) return;
    await api.delete(`/vault/${cfg.path}/${id}`); load();
  };

  const set = (n, v) => setForm({ ...form, values: { ...form.values, [n]: v } });
  const show = (v) => (v === true ? 'Yes' : v === false ? 'No' : v ?? '—');

  return (
    <div className="space-y-4">
      {canEdit && !form && rows.length > 0 && <div className="flex items-center justify-between"><p className="text-sm text-slate-500">{rows.length} record{rows.length === 1 ? '' : 's'}</p><button className="btn" onClick={() => edit(null)}>+ Add {cfg.title.toLowerCase()}</button></div>}
      {form && (
        <form onSubmit={save} className="card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">{form.id ? 'Edit' : 'New'} {cfg.title.toLowerCase()}</h2>
            <button type="button" aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" onClick={() => setForm(null)}>✕</button>
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="grid md:grid-cols-2 gap-4">
            {cfg.fields.map((f) => (
              <div key={f.name} className={f.type === 'json' || f.type === 'textarea' ? 'md:col-span-2' : ''}>
                <label className="label">{f.label}</label>
                {f.type === 'checkbox' ? <input type="checkbox" checked={!!form.values[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
                  : f.type === 'textarea' ? <textarea className="input min-h-[5.5rem] resize-y leading-relaxed" rows={f.rows || 4} required={f.required} value={form.values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
                  : f.type === 'json' ? <textarea className="input font-mono" rows={4} value={form.values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
                  : f.type === 'file' ? <FileField value={form.values[f.name]} category={f.category} label={f.label} onChange={(p) => set(f.name, p)} />
                  : <input className="input" type={f.type || 'text'} step={f.type === 'number' ? 'any' : undefined} required={f.required} value={form.values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />}
              </div>
            ))}
          </div>
          <div className="flex gap-2 border-t border-slate-100 pt-4"><button className="btn px-6">Save</button><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            {cfg.columns.map((c) => <th key={c} className="px-3 py-2 font-medium">{c.replaceAll('_', ' ')}</th>)}
            {canEdit && <th />}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                {cfg.columns.map((c) => <td key={c}>{show(r[c]?.toString?.().match(/^\d{4}-\d\d-\d\dT/) ? r[c].slice(0, 10) : r[c])}</td>)}
                {canEdit && <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button className="btn-ghost mr-2" onClick={() => edit(r)}>Edit</button>
                  <button className="btn-ghost hover:!border-rose-300 hover:!text-rose-600" onClick={() => del(r.id)}>Delete</button></td>}
              </tr>
            ))}
            {!rows.length && <tr><td className="px-3 py-12 text-center" colSpan={cfg.columns.length + 1}>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-2xl ring-1 ring-orange-100">🗂️</div>
              <div className="mt-3 text-sm font-semibold text-slate-700">No {cfg.title.toLowerCase()} records yet</div>
              {canEdit && <button type="button" className="btn mt-3" onClick={() => edit(null)}>+ Add {cfg.title.toLowerCase()}</button>}
            </td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
