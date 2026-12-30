import { useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';

export default function WorkforceForm({ canEdit }) {
  const [row, setRow] = useState(null);
  const [count, setCount] = useState('');
  const [profiles, setProfiles] = useState('[]');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get('/vault/workforce').then(({ data }) => {
      const r = data[0];
      if (r) { setRow(r); setCount(r.total_payroll_1yr_plus ?? ''); setProfiles(JSON.stringify(r.resource_profiles, null, 2)); }
    });
  }, []);

  const save = async (e) => {
    e.preventDefault();
    let rp;
    try { rp = JSON.parse(profiles); } catch { return setMsg('Resource profiles must be valid JSON'); }
    const body = { total_payroll_1yr_plus: count === '' ? null : Number(count), resource_profiles: rp };
    try {
      const { data } = row ? await api.put(`/vault/workforce/${row.id}`, body) : await api.post('/vault/workforce', body);
      setRow(data); setMsg('Saved');
    } catch (x) { setMsg(errMsg(x)); }
  };

  return (
    <form onSubmit={save} className="card p-6 space-y-4">
      <div><label className="label">Employees on payroll for 1+ year</label>
        <input className="input w-48" type="number" min="0" disabled={!canEdit} value={count} onChange={(e) => setCount(e.target.value)} /></div>
      <div><label className="label">Resource profiles (JSON array: name, qualifications, experience_years, certifications)</label>
        <textarea className="input font-mono" rows={12} disabled={!canEdit} value={profiles} onChange={(e) => setProfiles(e.target.value)} /></div>
      {canEdit && <div className="flex items-center gap-3"><button className="btn">Save workforce</button><span className="text-sm text-slate-600">{msg}</span></div>}
    </form>
  );
}
