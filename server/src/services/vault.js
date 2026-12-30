import { query } from '../db/pool.js';

// The company used when none is chosen (the oldest one).
export async function defaultCompanyId() {
  return (await query('SELECT id FROM company_profile ORDER BY id LIMIT 1')).rows[0]?.id ?? 1;
}

export const companyName = (p) => p?.legal_name || (p?.id ? `Company #${p.id}` : 'Company');

// Everything the bid needs from ONE company's profile.
export async function loadVault(companyId) {
  const cid = companyId || await defaultCompanyId();
  const [p, f, c, w, pr, d] = await Promise.all([
    query('SELECT * FROM company_profile WHERE id=$1', [cid]),
    query('SELECT * FROM company_financials WHERE company_id=$1 ORDER BY fy_year DESC', [cid]),
    query('SELECT * FROM company_certifications WHERE company_id=$1', [cid]),
    query('SELECT * FROM company_workforce WHERE company_id=$1 ORDER BY id LIMIT 1', [cid]),
    query('SELECT * FROM company_projects WHERE company_id=$1', [cid]),
    query('SELECT * FROM company_document_vault WHERE company_id=$1', [cid]),
  ]);
  return { profile: p.rows[0] || {}, financials: f.rows, certs: c.rows, workforce: w.rows[0] || null, projects: pr.rows, docs: d.rows };
}

const n = (v) => (v == null ? null : Number(v));
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? null : String(v).slice(0, 10));
const dmy = (v) => { const s = iso(v); return s ? s.split('-').reverse().join('-') : null; };
const money = (v) => (v == null ? null : String(Number(v)));

export const MAX_PROJECTS = 5;

// Attributes of a project that annexures can ask for. key -> description (shown to the mapper LLM)
export const PROJECT_FIELDS = {
  client_name: 'Client name',
  client_address: 'Client address',
  client_name_and_address: 'Client name and address together',
  client_type: 'Client type (Government / PSU / Private)',
  project_name: 'Project name',
  project_name_or_description: 'Project name / description',
  description: 'Brief description and scope of the project',
  category_claimed: 'Category claimed (1/2/3)',
  po_wo_no: 'PO / WO number',
  po_wo_no_and_date: 'PO / WO number and date',
  start_date: 'Project start date',
  go_live_date: 'Project go-live date',
  completion_date: 'Project completion date',
  completion_or_status: 'Completion date or current status (Completed / Ongoing)',
  execution_mode: 'Project execution mode (Project Mode / Manpower Deployment Mode)',
  total_wo_value_lakhs: 'Total contract / work order value (INR lakhs)',
  dev_value_lakhs: 'Value of development services executed (INR lakhs)',
  client_contact: 'Client contact person name, designation, phone, email',
  resources_deployed: 'Number of technical resources deployed',
  nature_of_assignment: 'Nature of assignment (website / web portal / mobile application)',
  service_line_and_category: 'Service line and category claimed',
  website_url: 'Website URL or mobile application name/URL',
  financial_year: 'Financial year of undertaking the project',
  'spec.users_onboarded': 'Number of users onboarded',
  'spec.concurrent_users': 'Maximum number of concurrent users',
  'spec.integrations_count': 'Number of system integrations',
  'spec.integration_details': 'Integration details',
  'spec.architecture': 'Architecture adopted',
  'spec.deployment_scale': 'Deployment scale',
  'spec.availability': 'Application availability',
  'spec.modules_count': 'Number of functional modules / components / screens delivered',
  'spec.security_devsecops': 'Security and DevSecOps practices',
  'spec.project_management': 'Project / programme management',
  'spec.tech_stack': 'Technology stack',
  'spec.downloads': 'Total downloads across app stores with store-wise breakup',
  'spec.platform_coverage': 'Mobile platform coverage (Android / iOS / both) and OS versions',
  'spec.advanced_capabilities': 'Advanced mobile capabilities',
};
export const SPEC_KEYS = Object.keys(PROJECT_FIELDS).filter((k) => k.startsWith('spec.')).map((k) => k.slice(5));

const fyOf = (d) => {
  const s = iso(d); if (!s) return null;
  const y = Number(s.slice(0, 4)); const m = Number(s.slice(5, 7));
  const a = m >= 4 ? y : y - 1;
  return `${a}-${String((a + 1) % 100).padStart(2, '0')}`;
};

// A project reduced to display strings keyed by PROJECT_FIELDS.
export function projectView(p) {
  const specs = p.technical_specs || {};
  const v = {
    client_name: p.client_name,
    client_address: p.client_address,
    client_name_and_address: [p.client_name, p.client_address].filter(Boolean).join(', '),
    client_type: p.client_type,
    project_name: p.project_name,
    project_name_or_description: [p.project_name, p.description].filter(Boolean).join(' – '),
    description: p.description,
    category_claimed: p.category_claimed,
    po_wo_no: p.po_wo_no,
    po_wo_no_and_date: [p.po_wo_no, dmy(p.wo_date)].filter(Boolean).join(' dated '),
    start_date: dmy(p.start_date),
    go_live_date: dmy(p.go_live_date),
    completion_date: dmy(p.completion_date),
    completion_or_status: dmy(p.completion_date) || p.status,
    execution_mode: p.execution_mode,
    total_wo_value_lakhs: money(p.total_wo_value_lakhs),
    dev_value_lakhs: money(p.dev_only_executed_value_lakhs),
    client_contact: p.client_contact,
    resources_deployed: p.resources_deployed == null ? null : String(p.resources_deployed),
    nature_of_assignment: p.service_line,
    service_line_and_category: [p.service_line, p.category_claimed && `Category ${String(p.category_claimed).replace(/\D/g, '') || p.category_claimed}`].filter(Boolean).join(' – '),
    website_url: p.website_or_app_url,
    financial_year: fyOf(p.start_date),
  };
  for (const k of SPEC_KEYS) v[`spec.${k}`] = specs[k] == null || specs[k] === '' ? null : String(specs[k]);
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x != null && x !== ''));
}

// Projects eligible for annexures: non-NDA, highest development value first.
export function pickProjects(vault) {
  const list = vault.projects.filter((p) => !p.has_nda)
    .sort((a, b) => (n(b.dev_only_executed_value_lakhs) || 0) - (n(a.dev_only_executed_value_lakhs) || 0))
    .slice(0, MAX_PROJECTS);
  const isMobile = (p) => /mobile/i.test(p.service_line || '');
  return {
    any: list.map(projectView),
    website: list.filter((p) => !isMobile(p)).map(projectView),
    mobile: list.filter(isMobile).map(projectView),
  };
}

export function selectionOf(tender) {
  const s = tender?.selected_category || {};
  const na = (x) => !x || /not applicable/i.test(x);
  const l1 = s.service_line_1_category, l2 = s.service_line_2_category;
  const lines = [!na(l1) && 'Service Line 1', !na(l2) && 'Service Line 2'].filter(Boolean);
  return {
    classification: s.classification || null,
    service_line_1_category: l1 || null,
    service_line_2_category: l2 || null,
    service_lines: lines.length === 2 ? 'Both Service Lines' : lines[0] || null,
    applied_lines: lines,
  };
}

// Flat map of every value the annexures may use: key -> {value, description}
export function buildCatalog(vault, tender) {
  const cat = {};
  const put = (key, value, description) => {
    if (value === null || value === undefined || value === '') return;
    cat[key] = { value: typeof value === 'object' ? JSON.stringify(value) : String(value), description };
  };
  const pf = vault.profile;
  put('company.legal_name', pf.legal_name, 'Legal name of the company / bidder');
  put('company.pan', pf.pan, 'PAN');
  put('company.gstin', pf.gstin, 'GSTIN / GST number');
  put('company.cin', pf.cin, 'CIN / registration number');
  put('company.incorporation_date', dmy(pf.incorporation_date), 'Date of incorporation');
  put('company.registered_address', pf.registered_address, 'Registered office / complete address');
  for (const [k, v] of Object.entries(pf.metadata || {})) put(`meta.${k}`, v, `Company detail/declaration: ${k.replace(/_/g, ' ')}`);
  for (const f of vault.financials) {
    put(`fin.${f.fy_year}.turnover_lakhs`, n(f.turnover_lakhs), `Turnover FY ${f.fy_year} (INR lakhs)`);
    put(`fin.${f.fy_year}.net_worth_lakhs`, n(f.net_worth_lakhs), `Net worth FY ${f.fy_year} (INR lakhs)`);
    put(`fin.${f.fy_year}.net_profit_lakhs`, n(f.net_profit_lakhs), `Net profit FY ${f.fy_year} (INR lakhs)`);
    if (f.net_worth_lakhs != null) put(`fin.${f.fy_year}.net_worth_sign`, n(f.net_worth_lakhs) > 0 ? 'Positive' : 'Negative', `Net worth FY ${f.fy_year} is positive/negative`);
    if (f.net_profit_lakhs != null) put(`fin.${f.fy_year}.net_profit_sign`, n(f.net_profit_lakhs) > 0 ? 'Positive' : 'Negative', `Net profit FY ${f.fy_year} is positive/negative`);
    put(`fin.${f.fy_year}.udin_number`, f.udin_number, `CA UDIN FY ${f.fy_year}`);
  }
  if (vault.workforce) put('workforce.total_payroll', vault.workforce.total_payroll_1yr_plus, 'Total employees on payroll for 1+ year');
  for (const c of vault.certs) {
    put(`cert.${c.cert_type}.level_or_code`, c.level_or_code, `${c.cert_type} certificate number / level`);
    put(`cert.${c.cert_type}.valid_till`, dmy(c.valid_till), `${c.cert_type} valid till`);
  }
  put('tender.rfe_number', tender?.rfe_number, 'RFE / tender number');
  put('tender.title', tender?.title, 'RFE / tender title');
  put('date.today', dmy(new Date()), "Today's date");
  const sel = selectionOf(tender);
  put('selection.classification', sel.classification, 'Bidder classification chosen for this bid: General / MSE / Startup');
  put('selection.service_line_1_category', sel.service_line_1_category, 'Category chosen under Service Line 1 (Website Development)');
  put('selection.service_line_2_category', sel.service_line_2_category, 'Category chosen under Service Line 2 (Mobile Application Development)');
  put('selection.service_lines', sel.service_lines, 'Service line(s) bid for');
  put('selection.is_mse', sel.classification ? (sel.classification === 'MSE' ? 'Yes' : 'No') : null, 'Whether the bidder is a Micro/Small Enterprise (Yes/No)');
  put('selection.is_startup', sel.classification ? (sel.classification === 'Startup' ? 'Yes' : 'No') : null, 'Whether the bidder is a DPIIT recognised start-up (Yes/No)');
  const sets = pickProjects(vault);
  sets.any.forEach((pv, i) => {
    for (const [k, v] of Object.entries(pv)) put(`project.${i + 1}.${k}`, v, `Project ${i + 1}: ${PROJECT_FIELDS[k]}`);
  });
  return cat;
}
