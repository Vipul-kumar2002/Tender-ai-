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
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white/80 p-3 ring-1 ring-slate-900/5 backdrop-blur">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /></svg>
      </span>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Company profile</div>
        <select className="input !py-1 min-w-[16rem] font-semibold" value={current} onChange={(e) => onPick(e.target.value)}>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.legal_name || `Company #${c.id} (unnamed)`}</option>)}
        </select>
      </div>
      <span className="pill pill-slate">{companies.length} compan{companies.length === 1 ? 'y' : 'ies'}</span>
      {isAdmin && !adding && <button className="btn-ghost ml-auto" onClick={() => setAdding(true)}>+ Add company</button>}
      {isAdmin && !adding && companies.length > 1 && <button className="btn-ghost !text-rose-600" onClick={del}>Delete</button>}
      {adding && (
        <form onSubmit={add} className="ml-auto flex flex-wrap items-center gap-2">
          <input className="input w-64" autoFocus required minLength={2} placeholder="Legal name of the new company" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />copy address, CIN and declarations (signatory, contacts…) from current</label>
          <button className="btn">Create</button><button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
        </form>)}
      {err && <p className="w-full text-sm text-red-600">{err}</p>}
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
  if (!companies.length) return <div className="app-bg min-h-screen lg:pl-64"><Header /><p className="p-8 text-slate-500">Loading companies…</p></div>;

  return (
    <div className="app-bg min-h-screen lg:pl-64">
      <Header />
      <div className="mx-auto max-w-6xl px-6 pt-6 animate-fade-up">
        <h2 className="text-2xl font-extrabold tracking-tight">Company Vault</h2>
        <p className="text-sm text-slate-500">Each company keeps its own profile, financials, certificates, projects and documents. Pick the company, then choose it again when you create a tender.</p>
        <CompanyBar companies={companies} current={current} onPick={pick} onChanged={loadCompanies} isAdmin={isAdmin} />
        <ImportPanel key={current} isAdmin={isAdmin} onChanged={() => { loadCompanies(); setReload((n) => n + 1); }} />
        <nav className="mt-4 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-white/80 p-1 ring-1 ring-slate-900/5 backdrop-blur">
          {TABS.map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`tab whitespace-nowrap ${tab === k ? 'tab-active' : 'hover:bg-slate-100'}`}>{l}</button>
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
