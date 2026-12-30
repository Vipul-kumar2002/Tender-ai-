import { useEffect, useMemo, useState } from 'react';
import { api, errMsg } from '../../lib/api';

const IDENTITY = [
  ['legal_name', 'Legal name', 'text', 'md:col-span-2'], ['pan', 'PAN', 'text', ''], ['gstin', 'GSTIN', 'text', ''],
  ['cin', 'CIN', 'text', ''], ['incorporation_date', 'Incorporation date', 'date', ''],
];

// Declarations kept in metadata, grouped the way tender forms ask for them.
const GROUPS = [
  ['Authorised signatory', 'Signs the annexures and undertakings', 'from-indigo-500 to-violet-500', 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z', [
    ['signatory_name', 'Name'], ['signatory_designation', 'Designation'], ['signatory_mobile', 'Mobile'], ['signatory_email', 'Email']]],
  ['Primary contact', 'Contact person for the tender', 'from-sky-500 to-cyan-500', 'M3 5a2 2 0 012-2h3l2 5-2.5 1.5a11 11 0 005 5L14 12l5 2v3a2 2 0 01-2 2A14 14 0 013 5z', [
    ['primary_contact_name', 'Name'], ['primary_contact_title', 'Title'], ['primary_contact_phone', 'Phone'], ['primary_contact_email', 'Email']]],
  ['Secondary contact', 'Backup contact person', 'from-slate-500 to-slate-600', 'M17 20h5v-2a4 4 0 00-5-3.9M9 11a4 4 0 100-8 4 4 0 000 8zM2 20v-2a5 5 0 015-5h4a5 5 0 015 5v2', [
    ['secondary_contact_name', 'Name'], ['secondary_contact_phone', 'Phone'], ['secondary_contact_email', 'Email']]],
  ['Registrations', 'Enterprise status and numbers', 'from-emerald-500 to-teal-500', 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', [
    ['enterprise_type', 'Enterprise type (Micro / Small / Medium / Large)'], ['udyam_registration_no', 'Udyam registration no.'], ['dpiit_no', 'DPIIT recognition no.']]],
  ['Declarations', 'Answers used in undertakings', 'from-amber-500 to-orange-500', 'M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z', [
    ['is_blacklisted', 'Blacklisted / debarred? (Yes / No)'], ['litigation_status', 'Litigation status'], ['land_border_country', 'Land border country (if any)']]],
];
const STANDARD = new Set(GROUPS.flatMap((g) => g[4].map((x) => x[0])));
const asText = (v) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v));

const Icon = ({ d, className = 'h-5 w-5' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

export default function ProfileForm({ canEdit, onSaved }) {
  const [f, setF] = useState({});
  const [meta, setMeta] = useState({}); // standard declarations: key -> text
  const [jsonKeys, setJsonKeys] = useState(new Set()); // keys whose stored value is not plain text
  const [custom, setCustom] = useState([]); // [[key, value]] extra declarations
  const [snap, setSnap] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/vault/profile').then(({ data }) => {
      const d = data || {};
      const m = {}; const jk = new Set(); const cu = [];
      for (const [k, v] of Object.entries(d.metadata || {})) {
        if (STANDARD.has(k)) { m[k] = asText(v); if (v != null && typeof v !== 'string') jk.add(k); } else cu.push([k, asText(v)]);
      }
      const ff = { ...d, incorporation_date: d.incorporation_date?.slice(0, 10) || '' };
      setF(ff); setMeta(m); setJsonKeys(jk); setCustom(cu);
      setSnap(JSON.stringify([ff.legal_name, ff.pan, ff.gstin, ff.cin, ff.incorporation_date, ff.registered_address, m, cu]));
    });
  }, []);

  const now = JSON.stringify([f.legal_name, f.pan, f.gstin, f.cin, f.incorporation_date, f.registered_address, meta, custom]);
  const dirty = !!snap && now !== snap;

  const total = IDENTITY.length + 1 + STANDARD.size;
  const filled = useMemo(() => IDENTITY.filter(([k]) => f[k]).length + (f.registered_address ? 1 : 0) + [...STANDARD].filter((k) => meta[k]).length, [f, meta]);
  const pct = Math.round((filled / total) * 100);
  const initials = (f.legal_name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  const save = async (e) => {
    e.preventDefault();
    const metadata = {};
    for (const [k, v] of Object.entries(meta)) {
      if (v === '' || v == null) continue;
      if (jsonKeys.has(k)) { try { metadata[k] = JSON.parse(v); continue; } catch { /* keep as text */ } }
      metadata[k] = v;
    }
    for (const [k, v] of custom) {
      if (!k.trim()) continue;
      try { metadata[k.trim()] = JSON.parse(v); } catch { metadata[k.trim()] = v; }
    }
    const body = { registered_address: f.registered_address ?? '', metadata };
    for (const [k] of IDENTITY) body[k] = f[k] || null;
    setBusy(true); setMsg('');
    try { await api.put('/vault/profile', body); setMsg('Saved'); setSnap(now); onSaved?.(); } catch (x) { setMsg(errMsg(x)); } finally { setBusy(false); }
  };

  const input = (value, onChange, props = {}) => <input className="input" disabled={!canEdit} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />;

  return (
    <form onSubmit={save} className="space-y-5">
      {/* summary */}
      <section className="card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-indigo-500/10 blur-2xl" />
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-extrabold text-white shadow-lg shadow-indigo-500/30">{initials}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xl font-extrabold tracking-tight">{f.legal_name || 'Unnamed company'}</div>
            <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
              {f.pan && <span className="pill pill-slate">PAN {f.pan}</span>}
              {f.gstin && <span className="pill pill-slate">GSTIN {f.gstin}</span>}
              {f.cin && <span className="pill pill-slate">CIN {f.cin}</span>}
            </div>
          </div>
          <div className="w-full sm:w-64">
            <div className="mb-1 flex justify-between text-xs font-semibold text-slate-500"><span>Profile completeness</span><span>{filled}/{total}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-all duration-500 ${pct >= 80 ? 'bg-emerald-500' : pct >= 40 ? 'bg-amber-400' : 'bg-rose-400'}`} style={{ width: `${Math.max(4, pct)}%` }} /></div>
            <p className="mt-1 text-[11px] text-slate-400">Empty fields show as [MISSING] in the annexures.</p>
          </div>
        </div>
      </section>

      {/* identity */}
      <section className="card p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white"><Icon d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /></span>
          <div><h3 className="font-bold">Company identity</h3><p className="text-xs text-slate-500">Legal details printed on every annexure</p></div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {IDENTITY.map(([k, l, t, span]) => (
            <div key={k} className={span}><label className="label">{l}</label>{input(f[k], (v) => setF({ ...f, [k]: v }), { type: t })}</div>))}
          <div className="md:col-span-2"><label className="label">Registered address</label>
            <textarea className="input" rows={2} disabled={!canEdit} value={f.registered_address ?? ''} onChange={(e) => setF({ ...f, registered_address: e.target.value })} /></div>
        </div>
      </section>

      {/* grouped declarations */}
      <div className="grid gap-5 lg:grid-cols-2">
        {GROUPS.map(([title, sub, grad, icon, fields]) => (
          <section key={title} className="card p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${grad} text-white`}><Icon d={icon} /></span>
              <div><h3 className="font-bold">{title}</h3><p className="text-xs text-slate-500">{sub}</p></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map(([k, l], i) => (
                <div key={k} className={fields.length % 2 === 1 && i === fields.length - 1 ? 'sm:col-span-2' : ''}>
                  <label className="label">{l}</label>{input(meta[k], (v) => setMeta({ ...meta, [k]: v }))}
                </div>))}
            </div>
          </section>))}

        {/* custom */}
        <section className="card p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-500 text-white"><Icon d="M12 5v14M5 12h14" /></span>
            <div><h3 className="font-bold">Other details</h3><p className="text-xs text-slate-500">Anything else a tender asks (allied firms, etc.)</p></div>
          </div>
          <div className="space-y-2">
            {custom.map(([k, v], i) => (
              <div key={i} className="flex gap-2">
                <input className="input w-2/5" placeholder="name e.g. allied_firms" disabled={!canEdit} value={k} onChange={(e) => setCustom(custom.map((m, j) => (j === i ? [e.target.value, m[1]] : m)))} />
                <input className="input" placeholder="value" disabled={!canEdit} value={v} onChange={(e) => setCustom(custom.map((m, j) => (j === i ? [m[0], e.target.value] : m)))} />
                {canEdit && <button type="button" className="btn-ghost" aria-label="Remove" onClick={() => setCustom(custom.filter((_, j) => j !== i))}>✕</button>}
              </div>))}
            {!custom.length && <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-400">No extra details yet.</p>}
            {canEdit && <button type="button" className="btn-ghost" onClick={() => setCustom([...custom, ['', '']])}>+ Add detail</button>}
          </div>
        </section>
      </div>

      {canEdit && (
        <div className={`sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur transition ${dirty ? 'border-indigo-200 bg-white/95' : 'border-slate-200 bg-white/80'}`}>
          <span className="text-sm text-slate-600">{msg ? <b className={msg === 'Saved' ? 'text-emerald-600' : 'text-red-600'}>{msg === 'Saved' ? '✓ Saved' : msg}</b> : dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
          <button className="btn" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save profile'}</button>
        </div>)}
    </form>
  );
}
