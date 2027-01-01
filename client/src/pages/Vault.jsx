import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { getCompanyId, setCompanyId } from '../lib/company';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import ProfileForm from '../components/vault/ProfileForm';
import CrudTable from '../components/vault/CrudTable';
import WorkforceForm from '../components/vault/WorkforceForm';
import DocumentsUploader from '../components/vault/DocumentsUploader';
import ImportPanel from '../components/vault/ImportPanel';

const SPEC_TEMPLATE = JSON.stringify({
  users_onboarded: '', concurrent_users: '', integrations_count: '', integration_details: '', architecture: '', deployment_scale: '',
  availability: '', modules_count: '', security_devsecops: '', project_management: '', tech_stack: '', downloads: '',
  platform_coverage: '', advanced_capabilities: '',
}, null, 2);

const financials = {
  path: 'financials', title: 'Financial year',
  columns: ['fy_year', 'turnover_lakhs', 'net_worth_lakhs', 'net_profit_lakhs', 'udin_number'],
  fields: [
    { name: 'fy_year', label: 'FY (e.g. 2023-24)', required: true },
    { name: 'turnover_lakhs', label: 'Turnover (₹ lakhs)', type: 'number' },
    { name: 'net_worth_lakhs', label: 'Net worth (₹ lakhs)', type: 'number' },
    { name: 'net_profit_lakhs', label: 'Net profit (₹ lakhs)', type: 'number' },
    { name: 'udin_number', label: 'UDIN number' },
    { name: 'ca_cert_path', label: 'CA certificate', type: 'file', category: 'ca_certificate' },
    { name: 'udin_screenshot_path', label: 'UDIN screenshot', type: 'file', category: 'udin' },
  ],
};
const certifications = {
  path: 'certifications', title: 'Certification',
  columns: ['cert_type', 'level_or_code', 'valid_till'],
  fields: [
    { name: 'cert_type', label: 'Type (ISO/CMMI/UDYAM/DPIIT)', required: true },
    { name: 'level_or_code', label: 'Level / code' },
    { name: 'valid_till', label: 'Valid till', type: 'date' },
    { name: 'cert_file_path', label: 'Certificate file', type: 'file', category: 'certification' },
    { name: 'verification_screenshot_path', label: 'Verification screenshot', type: 'file', category: 'certification' },
  ],
};
const projects = {
  path: 'projects', title: 'Project',
  columns: ['client_name', 'service_line', 'po_wo_no', 'total_wo_value_lakhs', 'dev_only_executed_value_lakhs', 'has_nda'],
  fields: [
    { name: 'client_name', label: 'Client name', required: true },
    { name: 'project_name', label: 'Project name' },
    { name: 'description', label: 'Brief description / scope', type: 'textarea', rows: 3 },
    { name: 'service_line', label: 'Service line (Website / Mobile Application)' },
    { name: 'client_type', label: 'Client type (Government / PSU / SPSU / Private)' },
    { name: 'client_address', label: 'Client address' },
    { name: 'client_contact', label: 'Client contact (name, designation, phone, email)' },
    { name: 'po_wo_no', label: 'PO / WO no.' },
    { name: 'wo_date', label: 'PO / WO date', type: 'date' },
    { name: 'start_date', label: 'Project start date', type: 'date' },
    { name: 'go_live_date', label: 'Go-live date', type: 'date' },
    { name: 'completion_date', label: 'Completion date', type: 'date' },
    { name: 'status', label: 'Status (Completed / Ongoing)' },
    { name: 'execution_mode', label: 'Execution mode (Project Mode / Manpower Deployment Mode)' },
    { name: 'resources_deployed', label: 'Technical resources deployed', type: 'number' },
    { name: 'website_or_app_url', label: 'Website URL / app name' },
    { name: 'total_wo_value_lakhs', label: 'Total WO value (₹ lakhs)', type: 'number' },
    { name: 'dev_only_executed_value_lakhs', label: 'Dev-only executed value (₹ lakhs)', type: 'number' },
    { name: 'has_nda', label: 'Under NDA', type: 'checkbox' },
    { name: 'technical_specs', label: 'Technical details (JSON: fill the values)', type: 'json', template: SPEC_TEMPLATE },
    { name: 'wo_path', label: 'Work order', type: 'file', category: 'project' },
    { name: 'completion_path', label: 'Completion certificate', type: 'file', category: 'project' },
    { name: 'gst_invoice_path', label: 'GST invoice', type: 'file', category: 'project' },
    { name: 'agreement_path', label: 'Agreement copy', type: 'file', category: 'project' },
  ],
};

const TABS = [
  ['profile', 'Profile'], ['financials', 'Financials'], ['certifications', 'Certifications'],
  ['workforce', 'Workforce'], ['projects', 'Projects'], ['documents', 'Company Document'],
];
const TAB_ICON = {
  profile: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6',
  financials: 'M4 20V10m6 10V4m6 16v-7m4 7H2',
  certifications: 'M9 12l2 2 4-4m5.6-1.4a9 9 0 11-12.7-4.4M12 3l2 2-2 2',
  workforce: 'M17 20h5v-2a4 4 0 00-5-3.9M9 11a4 4 0 100-8 4 4 0 000 8zM2 20v-2a5 5 0 015-5h4a5 5 0 015 5v2',
  projects: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z',
};
const initialsOf = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function CompanyBar({ companies, current, onPick, onChanged, isAdmin }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [copy, setCopy] = useState(false);
  const [err, setErr] = useState('');
  const add = async (e) => {
    e.preventDefault(); setErr('');
    try {
      const { data } = await api.post('/vault/companies', { legal_name: name, ...(copy ? { copy_from: Number(current) } : {}) });
      setName(''); setAdding(false); setCopy(false); await onChanged(); onPick(String(data.id));
    } catch (x) { setErr(errMsg(x)); }
  };
  const del = async () => {
    const c = companies.find((x) => String(x.id) === String(current));
    if (!confirm(`Delete "${c?.legal_name || 'this company'}" and ALL its financials, certificates, projects and documents?`)) return;
    try { await api.delete(`/vault/companies/${current}`); setCompanyId(''); await onChanged(); } catch (x) { setErr(errMsg(x)); }
  };
  const cur = companies.find((x) => String(x.id) === String(current));
  return (
    <div className="mt-5 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5" style={{ boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 10px 28px -16px rgba(15,23,42,.18)' }}>
      <div className="flex flex-wrap items-center gap-4 p-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-lg font-extrabold text-white shadow-lg shadow-orange-500/30" style={{ backgroundImage: 'linear-gradient(135deg,#ea580c,#f59e0b)' }}>{initialsOf(cur?.legal_name)}</span>
        <div className="min-w-0 flex-1 basis-64">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Working on</div>
          <select className="input !border-0 !bg-transparent !px-0 !py-0.5 !text-xl !font-extrabold !tracking-tight !shadow-none focus:!ring-0" value={current} onChange={(e) => onPick(e.target.value)}>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.legal_name || `Company #${c.id} (unnamed)`}</option>)}
          </select>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="pill pill-slate">{companies.length} compan{companies.length === 1 ? 'y' : 'ies'}</span>
            {cur && <span>{cur.tenders} tender{cur.tenders === 1 ? '' : 's'}</span>}
            {cur?.pan && <span>· PAN {cur.pan}</span>}
          </div>
        </div>
        {isAdmin && !adding && (
          <div className="flex gap-2">
            <button className="btn" onClick={() => setAdding(true)}>+ Add company</button>
            {companies.length > 1 && <button className="btn-ghost hover:!border-rose-300 hover:!text-rose-600" onClick={del}>Delete</button>}
          </div>)}
      </div>
      {adding && (
        <form onSubmit={add} className="flex flex-wrap items-center gap-3 border-t border-slate-100 bg-orange-50/40 px-4 py-3">
          <input className="input w-72" autoFocus required minLength={2} placeholder="Legal name of the new company" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />copy address, CIN and declarations (signatory, contacts…) from current</label>
          <div className="ml-auto flex gap-2"><button className="btn">Create</button><button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button></div>
        </form>)}
      {err && <p className="border-t border-slate-100 px-4 py-2 text-sm text-red-600">{err}</p>}
    </div>
  );
}

export default function Vault() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState('profile');
  const [companies, setCompanies] = useState([]);
  const [current, setCurrent] = useState(getCompanyId());
  const [reload, setReload] = useState(0); // bumped after an import / restore so the tabs load the new data

  const loadCompanies = useCallback(async () => {
    const { data } = await api.get('/vault/companies');
    setCompanies(data);
    setCurrent((cur) => (data.some((c) => String(c.id) === String(cur)) ? cur : String(data[0]?.id || '')));
  }, []);
  useEffect(() => { loadCompanies(); }, [loadCompanies]);
  const pick = (id) => setCurrent(String(id));
  // Must be in place BEFORE the tabs below mount and fetch (their requests read it). Idempotent.
  if (current) setCompanyId(current);
  if (!companies.length) return <div className="app-bg min-h-screen sb-pad"><Header /><p className="p-8 text-slate-500">Loading companies…</p></div>;

  return (
    <div className="app-bg min-h-screen sb-pad">
      <Header />
      <div className="mx-auto max-w-6xl px-6 pt-6 animate-fade-up">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Company Vault</h1>
        <p className="mt-0.5 max-w-2xl text-sm text-slate-500">Each company keeps its own profile, financials, certificates, projects and documents. Tenders are checked and forms are filled from here.</p>
        <CompanyBar companies={companies} current={current} onPick={pick} onChanged={loadCompanies} isAdmin={isAdmin} />
        <ImportPanel key={current} isAdmin={isAdmin} onChanged={() => { loadCompanies(); setReload((n) => n + 1); }} />
        <nav className="mt-5 flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 ring-1 ring-slate-900/5" style={{ boxShadow: '0 1px 2px rgba(15,23,42,.04)' }}>
          {TABS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === k ? 'text-white shadow-md shadow-orange-500/30' : 'text-slate-600 hover:bg-slate-100'}`} style={tab === k ? { backgroundImage: 'linear-gradient(135deg,#ea580c,#f59e0b)' } : undefined}>
              <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={TAB_ICON[k]} /></svg>{l}
            </button>
          ))}
        </nav>
      </div>
      <main key={`${current}-${tab}-${reload}`} className="mx-auto max-w-6xl animate-fade-up p-6">
        {!isAdmin && <p className="mb-4 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded px-3 py-2">Read-only: only administrators can edit the vault.</p>}
        {tab === 'profile' && <ProfileForm canEdit={isAdmin} onSaved={loadCompanies} />}
        {tab === 'financials' && <CrudTable key="f" cfg={financials} canEdit={isAdmin} />}
        {tab === 'certifications' && <CrudTable key="c" cfg={certifications} canEdit={isAdmin} />}
        {tab === 'workforce' && <WorkforceForm canEdit={isAdmin} />}
        {tab === 'projects' && <CrudTable key="p" cfg={projects} canEdit={isAdmin} />}
        {tab === 'documents' && <DocumentsUploader canEdit={isAdmin} />}
      </main>
    </div>
  );
}
