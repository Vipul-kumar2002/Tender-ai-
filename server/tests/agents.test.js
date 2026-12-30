import { describe, it, expect } from 'vitest';

process.env.DATABASE_URL = 'postgres://x:x@localhost:5432/none';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

const { evaluate } = await import('../src/agents/compliance.js');
const { renderAnnexure } = await import('../src/agents/render.js');
const { toChunks } = await import('../src/agents/parser.js');

const fin = (fy, t, np, proof = true) => ({ fy_year: fy, turnover_lakhs: t, net_profit_lakhs: np, net_worth_lakhs: 100, ca_cert_path: proof ? 'a' : null, udin_number: proof ? 'U' : null, udin_screenshot_path: proof ? 's' : null });
const crit = (o) => ({ id: 'PQ-1', kind: 'PQ', text: 't', threshold_lakhs: null, threshold_count: null, years_window: null, cert_type: null, applies_to: [], ...o });

describe('compliance', () => {
  const v = { financials: [fin('2023-24', 300, 10), fin('2022-23', 200, -5), fin('2021-22', 250, 7)], certs: [], projects: [], docs: [], workforce: { total_payroll_1yr_plus: 40 } };
  it('avg turnover ready / shortfall', () => {
    expect(evaluate(crit({ check_type: 'min_avg_turnover', threshold_lakhs: 200, years_window: 3 }), v).status).toBe('READY');
    expect(evaluate(crit({ check_type: 'min_avg_turnover', threshold_lakhs: 500, years_window: 3 }), v).status).toBe('SHORTFALL');
  });
  it('missing proof makes it MISSING', () => {
    const v2 = { ...v, financials: [fin('2023-24', 300, 10, false)] };
    expect(evaluate(crit({ check_type: 'min_avg_turnover', threshold_lakhs: 100, years_window: 1 }), v2).status).toBe('MISSING');
  });
  it('profit n of m', () => {
    expect(evaluate(crit({ check_type: 'profit_n_of_m_years', threshold_count: 2, years_window: 3 }), v).status).toBe('READY');
    expect(evaluate(crit({ check_type: 'profit_n_of_m_years', threshold_count: 3, years_window: 3 }), v).status).toBe('SHORTFALL');
  });
  it('payroll and projects exclude NDA', () => {
    expect(evaluate(crit({ check_type: 'min_payroll', threshold_count: 50 }), v).status).toBe('SHORTFALL');
    const v3 = { ...v, projects: [{ client_name: 'A', has_nda: true, dev_only_executed_value_lakhs: 999, wo_path: 'x' }] };
    expect(evaluate(crit({ check_type: 'min_single_project_value', threshold_lakhs: 100 }), v3).status).toBe('SHORTFALL');
  });
  it('declaration needs manual action', () => {
    expect(evaluate(crit({ check_type: 'declaration' }), v).status).toBe('MANUAL_ACTION');
  });
});

describe('annexure render', () => {
  it('fills known values and tags missing ones', async () => {
    const a = { annexure_no: '1', title: 'Bid form', packet: 'technical', requires_manual_signature: true, blocks: [
      { type: 'field', text: 'Name of bidder', field_key: 'bidder', cells: null },
      { type: 'field', text: 'PAN', field_key: 'pan', cells: null },
      { type: 'paragraph', text: 'We confirm.', field_key: null, cells: null },
    ] };
    const catalog = { 'company.legal_name': { value: 'Acme Pvt Ltd' } };
    const { buffer, missing } = await renderAnnexure(a, { plan: { bidder: 'company.legal_name' }, catalog, overrides: {}, tender: { rfe_number: 'RFE-1' } });
    expect(missing).toEqual(['pan']);
    expect(buffer.length).toBeGreaterThan(1000);
  });
  it('chunks pages with markers', () => {
    const c = toChunks([{ file: 'a.pdf', page: 1, text: 'x' }, { file: 'a.pdf', page: 2, text: 'y' }]);
    expect(c[0]).toContain('[a.pdf p.2]');
  });
});

describe('new annexure features', async () => {
  const { isManual } = await import('../src/agents/render.js');
  const { coverage } = await import('../src/agents/qa.js');
  const { buildCatalog, projectView, pickProjects } = await import('../src/services/vault.js');

  const unzipText = async (buf) => {
    const zip = await (await import('jszip')).default.loadAsync(buf);
    return zip.file('word/document.xml').async('string');
  };

  it('detects signature/seal/date items as manual, not names', () => {
    expect(isManual('Authorized Signature [In full and initials]')).toBe(true);
    expect(isManual('Date')).toBe(true);
    expect(isManual('Company Seal')).toBe(true);
    expect(isManual('Date of Incorporation')).toBe(false);
    expect(isManual('Name of Authorised Signatory')).toBe(false);
  });

  const vault = {
    profile: { legal_name: 'Acme Pvt Ltd', metadata: {} },
    financials: [
      { fy_year: '2023-24', net_worth_lakhs: 500, net_profit_lakhs: -10, turnover_lakhs: 900 },
      { fy_year: '2022-23', net_worth_lakhs: 400, net_profit_lakhs: 20, turnover_lakhs: 700 },
    ],
    certs: [], workforce: null, docs: [],
    projects: [
      { client_name: 'Web Client', service_line: 'Website Development', dev_only_executed_value_lakhs: 300, has_nda: false, technical_specs: { users_onboarded: '5000' }, start_date: '2023-06-10' },
      { client_name: 'Mobile Client', service_line: 'Mobile Application Development', dev_only_executed_value_lakhs: 200, has_nda: false, technical_specs: {} },
      { client_name: 'Secret NDA', service_line: 'Website', dev_only_executed_value_lakhs: 999, has_nda: true, technical_specs: {} },
    ],
  };
  const tender = { rfe_number: 'R-9', selected_category: { classification: 'MSE', service_line_1_category: 'Category 2', service_line_2_category: 'Not Applicable' } };
  const catalog = buildCatalog(vault, tender);

  it('catalog has signs, selection, and excludes NDA projects', () => {
    expect(catalog['fin.2023-24.net_profit_sign'].value).toBe('Negative');
    expect(catalog['fin.2022-23.net_worth_sign'].value).toBe('Positive');
    expect(catalog['selection.classification'].value).toBe('MSE');
    expect(catalog['selection.service_lines'].value).toBe('Service Line 1');
    expect(catalog['project.1.client_name'].value).toBe('Web Client');
    expect(Object.values(catalog).some((v) => v.value === 'Secret NDA')).toBe(false);
    expect(projectView(vault.projects[0])['spec.users_onboarded']).toBe('5000');
    expect(projectView(vault.projects[0]).financial_year).toBe('2023-24');
    expect(pickProjects(vault).mobile).toHaveLength(1);
  });

  it('ticks choices, expands project columns and FY rows', async () => {
    const a = { annexure_no: '4', title: 'T', kind: 'fill', packet: 'technical', per_project: false, requires_manual_signature: false, blocks: [
      { type: 'choice', text: 'Classification', field_key: 'cls', options: ['General', 'MSE', 'Startup'] },
      { type: 'table_row', cells: ['1', 'Client Name'], repeat: 'project', project_field: 'client_name', project_set: 'website' },
      { type: 'table_row', cells: ['1', '2023-24', '{{value}}', '{{sign}}'], fy: '2023-24', metric: 'net_profit' },
    ] };
    const { buffer, missing } = await renderAnnexure(a, { plan: { cls: 'selection.classification' }, catalog, overrides: {}, tender, projectSets: pickProjects(vault) });
    const xml = await unzipText(buffer);
    expect(xml).toContain('☐ General');
    expect(xml).toContain('☒ MSE');
    expect(xml).toContain('Web Client');
    expect(xml).toContain('☒ Negative');
    expect(missing).toEqual([]);
  });

  it('truncation guard flags missing text', () => {
    const src = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey xray yankee zulu apple banana cherry dragon elephant';
    const pages = [{ file: 'a', page: 1, text: src }];
    expect(coverage({ source_page: 1, blocks: [{ type: 'paragraph', text: src }] }, null, pages)).toBeGreaterThan(0.95);
    expect(coverage({ source_page: 1, blocks: [{ type: 'paragraph', text: 'alpha bravo charlie' }] }, null, pages)).toBeLessThan(0.3);
  });
});

import { summarize, estimate } from '../src/services/progress.js';
import { isStale } from '../src/routes/tenders.js';

describe('progress', () => {
  const at = (s) => new Date(1700000000000 + s * 1000).toISOString();
  it('estimates time left from remaining calls', () => {
    expect(estimate(10, 4, 5)).toBe(Math.round(6 * 12.5));
    expect(estimate(3, 9, 5)).toBe(0);
  });
  it('folds entries into steps, percent and notice', () => {
    const p = [
      { node: 'parser', status: 'running', at: at(0) },
      { node: '_meta', status: 'meta', total_calls: 9, pages: 40, at: at(1) },
      { node: 'parser', status: 'done', at: at(2) },
      { node: 'annexures', status: 'running', at: at(3) },
      { node: 'annexures', status: 'update', message: 'Reading part 2 of 3', current: 1, total: 3, at: at(4) },
      { node: 'annexures', status: 'call_done', at: at(5) },
      { node: '_notice', status: 'notice', message: 'Waiting 10s', level: 'info', at: at(6) },
    ];
    const s = summarize(p, { rpm: 5, now: 1700000010000 });
    expect(s.steps.parser.status).toBe('done');
    expect(s.steps.annexures).toMatchObject({ status: 'running', message: 'Reading part 2 of 3', current: 1, total: 3 });
    expect(s.meta).toMatchObject({ total_calls: 9, done_calls: 1, pages: 40 });
    expect(s.percent).toBe(10);
    expect(estimate(10, 4, 60, 30000, 3)).toBe(60);
    expect(s.notice.message).toBe('Waiting 10s');
    expect(s.eta_seconds).toBeNull(); // not enough timed calls yet
    const timed = [...p, { node: 'eligibility', status: 'call_done', ms: 30000, at: at(7) }, { node: 'eligibility', status: 'call_done', ms: 30000, at: at(8) }];
    expect(summarize(timed, { rpm: 5 }).eta_seconds).toBeGreaterThan(30);
    expect(summarize(p, { status: 'done' }).percent).toBe(100);
    expect(summarize([...p, { node: '_notice', status: 'notice', message: '', at: at(7) }]).notice).toBeNull();
  });
  it('detects stale runs', () => {
    const now = Date.now();
    expect(isStale({ status: 'running', updated_at: new Date(now - 4 * 60000) }, now)).toBe(true);
    expect(isStale({ status: 'running', updated_at: new Date(now - 30000) }, now)).toBe(false);
    expect(isStale({ status: 'done', updated_at: new Date(now - 9e6) }, now)).toBe(false);
  });
});
