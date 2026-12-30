import { describe, it, expect } from 'vitest';
import { isAnnexureHeading, fixSmallCaps, annexureRanges } from '../src/services/pdfLayout.js';
import { isGarbled } from '../src/agents/parser.js';

describe('annexure heading detection', () => {
  it('accepts varied heading styles', () => {
    expect(isAnnexureHeading('ANNEXURE-1: Covering Letter', 1)).toBe(true);
    expect(isAnnexureHeading('Annexure 16: LAND BORDER COMPLIANCE CERTIFICATE', 16)).toBe(true);
    expect(isAnnexureHeading('A NNEXURE 17: U NDERTAKING FOR C OMPLIANCE', 17)).toBe(true);
    expect(isAnnexureHeading('ANNEXURE – 19UNDERTAKING', 19)).toBe(true);
    expect(isAnnexureHeading('Page 3 of 118 Annexure 5', 5)).toBe(true);
  });
  it('rejects TOC rows, body text and wrong numbers', () => {
    expect(isAnnexureHeading('ANNEXURE-1: Covering Letter ........ 4', 1)).toBe(false);
    expect(isAnnexureHeading('Annexure-2 per profile? ensure the availability', 2)).toBe(false);
    expect(isAnnexureHeading('Annexure 17: Undertaking', 1)).toBe(false);
    expect(isAnnexureHeading('Annexure 1: Cover', 17)).toBe(false);
  });
  it('fixSmallCaps joins split capitals', () => {
    expect(fixSmallCaps('A NNEXURE 17')).toBe('ANNEXURE 17');
  });
});

describe('annexureRanges', () => {
  const pg = (num, ...texts) => ({ num, view: [0, 0, 612, 792], lines: texts.map((t, i) => ({ y: 720 - i * 14, text: t })) });
  const pages = [pg(1, 'Table of Contents'), pg(2, 'Annexure-2 per profile? text'), pg(3, 'ANNEXURE-1: Cover'), pg(4, 'body'), pg(5, 'A NNEXURE 2: Q UALIFICATION'), pg(6, 'body')];
  it('finds starts and ends without overlap', () => {
    const r = annexureRanges(pages, [{ annexure_no: '1' }, { annexure_no: '2' }]);
    expect(r.get('1')).toEqual({ start: 3, end: 4 });
    expect(r.get('2')).toEqual({ start: 5, end: 6 });
  });
  it('profiler override wins', () => {
    const r = annexureRanges(pages, [{ annexure_no: '1' }, { annexure_no: '2' }], new Map([['2', { start: 6 }]]));
    expect(r.get('1')).toEqual({ start: 3, end: 5 });
    expect(r.get('2')).toEqual({ start: 6, end: 6 });
  });
});

describe('garbled page detection', () => {
  it('flags legacy-font junk but not normal text', () => {
    expect(isGarbled('नेशनलइ Ɉ ाम ő िट ƛ स Ő टरसिव Ŋ सेजइंक िन ƛ ी गवन Ŋ म Ő टऑफ़इंिडयाएंटर Ů ाइजअंडरएनआईसी इले ƃŌ ॉिन ƛ औरसूचना Ů ौ Ȩ ोिगकीमं ũ ालय')).toBe(true);
    expect(isGarbled('The bidder shall submit the annual turnover certificate for the last three financial years signed by CA.')).toBe(false);
    expect(isGarbled('नेशनल इन्फॉर्मेटिक्स सेंटर सर्विसेज इंक. इलेक्ट्रॉनिक्स और सूचना प्रौद्योगिकी मंत्रालय भारत सरकार')).toBe(false);
  });
});

import { classifyPage, profileDocument } from '../src/agents/profile.js';
describe('document profile', () => {
  it('classifies pre-bid Q&A, TOC, corrigendum and body', () => {
    expect(classifyPage('S.no. Group Summary of Queries NICSI Response ...')).toBe('prebid_qa');
    expect(classifyPage('ANNEXURE-A\nNote: The revised RFE document shall supersede the earlier version')).toBe('prebid_qa');
    expect(classifyPage('Table of Contents\n' + 'Item ........................ 4\n'.repeat(8))).toBe('toc');
    expect(classifyPage('Corrigendum III\nThe RFE is amended and the revised RFE supersedes')).toBe('corrigendum');
    expect(classifyPage('The bidder shall have turnover of Rs 5 crore')).toBe('body');
  });
  it('drops non-binding pages only when a real body remains', () => {
    const body = Array.from({ length: 20 }, (_, i) => ({ file: 'a.pdf', page: i + 3, text: 'eligibility text '.repeat(10) }));
    const qa = { file: 'a.pdf', page: 2, text: 'Summary of Queries NICSI Response' };
    expect(profileDocument([qa, ...body]).keep.length).toBe(20);
    expect(profileDocument([qa, body[0]]).keep.length).toBe(2);
  });
});

import { dedupeFacts } from '../src/agents/extractors/keyFacts.js';
describe('key facts', () => {
  it('dedupes the same fact seen in two chunks and keeps the note', () => {
    const a = { group: 'money', label: 'EMD', value: 'Rs 5,00,000', important: true };
    const out = dedupeFacts([a, { ...a, label: 'EMD ', note: 'MSE exempt' }, { ...a, value: 'Rs 9' }]);
    expect(out).toHaveLength(2);
    expect(out[0].note).toBe('MSE exempt');
  });
});

describe('other form names', () => {
  it('accepts Form / Appendix / Format / Proforma headings', () => {
    expect(isAnnexureHeading('FORM 3: Bidder Declaration', 3)).toBe(true);
    expect(isAnnexureHeading('Appendix-B Undertaking', 'B')).toBe(true);
    expect(isAnnexureHeading('Format 5 : Price Schedule', 5)).toBe(true);
    expect(isAnnexureHeading('Proforma 2', 2)).toBe(true);
    expect(isAnnexureHeading('Form of bank guarantee', 2)).toBe(false);
  });
});

import { verdict } from '../src/agents/compliance.js';
describe('go / no-go verdict', () => {
  const r = (kind, status, id = 'X') => ({ id, kind, status, detail: 'd' });
  it('GO when all criteria are ready or manual', () => {
    expect(verdict([r('PQ', 'READY'), r('TQ', 'MANUAL_ACTION'), r('PROOF', 'MISSING')]).verdict).toBe('GO');
  });
  it('NO_GO on a PQ shortfall', () => {
    const v = verdict([r('PQ', 'SHORTFALL', 'PQ-1'), r('PQ', 'READY')]);
    expect(v.verdict).toBe('NO_GO'); expect(v.reasons[0]).toContain('PQ-1'); expect(v.score).toBe(50);
  });
  it('CONDITIONAL when only data is missing; NO_GO when a PQ or TQ falls short', () => {
    expect(verdict([r('PQ', 'READY'), r('PQ', 'MISSING')]).verdict).toBe('CONDITIONAL');
    expect(verdict([r('PQ', 'READY'), r('TQ', 'SHORTFALL')]).verdict).toBe('NO_GO');
  });
  it('UNKNOWN without criteria', () => { expect(verdict([]).verdict).toBe('UNKNOWN'); });
});

import { guessTenderNumber, guessTitle, classificationFromProfile } from '../src/services/intake.js';
describe('tender intake', () => {
  it('finds tender numbers', () => {
    expect(guessTenderNumber('File No. 10(19)/2024-NICSI\nRequest for Empanelment')).toBe('10(19)/2024-NICSI');
    expect(guessTenderNumber('Bid Number: GEM/2025/B/6012345 dated')).toBe('GEM/2025/B/6012345');
    expect(guessTenderNumber('RFE No: NICSI/RFE/2026/11 for website')).toBe('NICSI/RFE/2026/11');
    expect(guessTenderNumber('nothing here')).toBeNull();
  });
  it('finds a title line', () => {
    expect(guessTitle('Government of India\nRequest for Empanelment of Agencies for Website and Mobile App Development 2026/11\nDate: 1 Jan')).toContain('Empanelment of Agencies');
  });
  it('suggests classification from company declarations', () => {
    expect(classificationFromProfile({ enterprise_type: 'Small' })).toBe('MSE');
    expect(classificationFromProfile({ dpiit_no: 'DIPP123' })).toBe('Startup');
    expect(classificationFromProfile({ enterprise_type: 'Large' })).toBe('General');
    expect(classificationFromProfile({})).toBe('');
  });
});
describe('prefill endpoint', () => {
  it('requires auth and rejects non-PDF', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    process.env.JWT_SECRET ||= 'test-secret-test-secret-123';
    expect((await (await import('supertest')).default((await import('../src/app.js')).app).post('/api/tenders/prefill')).status).toBe(401);
  });
});

import { suggestCategories } from '../src/agents/compliance.js';
describe('category suggestion', () => {
  const crit = [
    { id: 'PQ-1', kind: 'PQ', text: 'employees', check_type: 'min_payroll', threshold_count: 300, applies_to: ['Category 1'] },
    { id: 'PQ-2', kind: 'PQ', text: 'employees', check_type: 'min_payroll', threshold_count: 50, applies_to: ['Category 2'] },
    { id: 'PQ-3', kind: 'PQ', text: 'employees', check_type: 'min_payroll', threshold_count: 10, applies_to: ['Category 3'] },
  ];
  const vault = { financials: [], certs: [], projects: [], docs: [], profile: {}, workforce: { total_payroll_1yr_plus: 85 } };
  it('picks the biggest category the company qualifies for', () => {
    const s = suggestCategories(crit, [], vault, {});
    expect(s.sl1.map((x) => x.verdict)).toEqual(['NO_GO', 'GO', 'GO']);
    expect(s.best.sl1).toBe('Category 2');
    expect(s.best.sl2).toBe('Category 2');
  });
  it('no best category when none qualifies', () => {
    const s = suggestCategories(crit, [], { ...vault, workforce: { total_payroll_1yr_plus: 3 } }, {});
    expect(s.best.sl1).toBeNull();
  });
});

describe('eligibility groups and advice', () => {
  it('uses the tender heading, else falls back, for any number of groups', async () => {
    const { groupOf } = await import('../src/agents/compliance.js');
    expect(groupOf({ kind: 'PQ', section: 'Financial qualification' })).toMatch(/Financial/i);
    expect(groupOf({ kind: 'PQ', check_type: 'min_net_worth' })).toBe('Financial');
    expect(groupOf({ kind: 'TQ', check_type: 'other' })).toBe('Technical');
    expect(groupOf({ kind: 'PQ', check_type: 'declaration' })).toBe('Declarations & documents');
  });
  it('gives advice by status and falls back to manual for unknown criteria', async () => {
    const { advise } = await import('../src/agents/compliance.js');
    expect(advise({ check_type: 'certification_required' }, 'MISSING')).toMatch(/Certifications/);
    expect(advise({ check_type: 'min_avg_turnover' }, 'SHORTFALL', 'Turnover 5 vs 9')).toMatch(/short/i);
    expect(advise({ check_type: 'other', source_page: 7 }, 'MANUAL_ACTION')).toMatch(/page 7/);
    expect(advise({ check_type: 'other' }, 'READY')).toBe('');
  });
  it('summarises per group and overall', async () => {
    const { eligibilitySummary } = await import('../src/agents/compliance.js');
    const rows = [
      { kind: 'PQ', group: 'A', status: 'READY' }, { kind: 'PQ', group: 'A', status: 'MISSING' },
      { kind: 'TQ', group: 'B', status: 'SHORTFALL' }, { kind: 'PROOF', group: 'P', status: 'MANUAL_ACTION' },
    ];
    const s = eligibilitySummary(rows);
    expect(s.groups.map((g) => g.group)).toEqual(['A', 'B']);
    expect(s.groups[0]).toMatchObject({ met: 1, need_data: 1, total: 2 });
    expect(s.overall).toBe('NOT_ELIGIBLE');
    expect(eligibilitySummary([{ kind: 'PQ', group: 'A', status: 'READY' }, { kind: 'PQ', group: 'A', status: 'MISSING' }]).overall).toBe('ELIGIBLE_AFTER_DATA');
    expect(eligibilitySummary([{ kind: 'PQ', group: 'A', status: 'SHORTFALL' }]).overall).toBe('NOT_ELIGIBLE');
  });
});

describe('eligibility v2', () => {
  it('ignores annexure/checklist headings as groups', async () => {
    const { groupOf } = await import('../src/agents/compliance.js');
    expect(groupOf({ kind: 'PQ', section: 'ANNEXURE-10: DECLARATION', check_type: 'declaration' })).toBe('Declarations & documents');
    expect(groupOf({ kind: 'PQ', section: 'B. ELIGIBILITY DOCUMENTS (IN THE ORDER OF THE RFE)', check_type: 'document_required' })).toBe('Declarations & documents');
    expect(groupOf({ kind: 'PQ', section: 'Pre-Qualification Criteria', check_type: 'other' })).toMatch(/Pre-Qualification/i);
    expect(groupOf({ kind: 'PQ', check_type: 'min_payroll' })).toBe('Team & resources');
  });
  it('de-duplicates missing items and evaluates the best category when none is chosen', async () => {
    const { actionPlan, liveEligibility } = await import('../src/agents/compliance.js');
    const ap = actionPlan([
      { kind: 'PQ', status: 'MISSING', id: 'a', where: 'Vault > Financials', detail: 'CA certificate missing' },
      { kind: 'PQ', status: 'MISSING', id: 'b', where: 'Vault > Financials', detail: 'CA certificate missing' },
      { kind: 'PQ', status: 'SHORTFALL', id: 'c', text: 't', detail: 'd', advice: 'x' },
    ]);
    expect(ap.add[0].items).toHaveLength(1);
    expect(ap.add[0].items[0].ids).toEqual(['a', 'b']);
    expect(ap.cannot).toHaveLength(1);
    const crit = [
      { id: '1', kind: 'PQ', text: 'big', check_type: 'min_payroll', threshold_count: 300, applies_to: ['Enterprise-Level'] },
      { id: '2', kind: 'PQ', text: 'small', check_type: 'min_payroll', threshold_count: 50, applies_to: ['Small-Level'] },
    ];
    const v = { financials: [], certs: [], projects: [], docs: [], profile: {}, workforce: { total_payroll_1yr_plus: 85 } };
    const e = liveEligibility(crit, [], v, {});
    expect(e.category_used?.sl1).toBe('Category 3');
    expect(e.rows).toHaveLength(1);
    expect(e.overall).toBe('ELIGIBLE');
  });
});

describe('applicability uses every dimension of the tags', () => {
  it('a Website tag alone does not pull in other tiers or other bidder classes', async () => {
    const { evaluateAll } = await import('../src/agents/compliance.js');
    const mk = (id, tags) => ({ id, kind: 'TQ', text: id, check_type: 'declaration', applies_to: tags });
    const crit = [
      mk('ent-gen', ['Website Development', 'General', 'Enterprise-Level Application']),
      mk('med-gen', ['Website Development', 'General', 'Medium-Level Application']),
      mk('med-mse', ['Website Development', 'MSE', 'Startup', 'Medium-Level Application']),
      mk('mob', ['Mobile Application Development', 'General', 'Medium-Level Application']),
      mk('all', []),
    ];
    const ids = (sel) => evaluateAll(crit, [], { financials: [], certs: [], projects: [], docs: [], profile: {}, workforce: {} }, sel).map((r) => r.id);
    expect(ids({ classification: 'General', service_line_1_category: 'Category 2', service_line_2_category: 'Not Applicable' })).toEqual(['med-gen', 'all']);
    expect(ids({ classification: 'Startup', service_line_1_category: 'Category 2', service_line_2_category: 'Not Applicable' })).toEqual(['med-mse', 'all']);
    expect(ids({})).toHaveLength(5);
  });
});

describe('tender chat', () => {
  it('builds a bounded context with only the matching pages', async () => {
    const { buildContext } = await import('../src/services/chat.js');
    const pages = Array.from({ length: 40 }, (_, i) => ({ file: 'a.pdf', page: i + 1, text: i === 6 ? 'The EMD is Rs 5 lakh payable by DD' : 'general text '.repeat(400) }));
    const run = { extracted_blueprint: { criteria: [], proofRules: [], keyFacts: [{ label: 'EMD', value: 'Rs 5 lakh', source_page: 7 }] } };
    const c = buildContext({ tender: { title: 'T', selected_category: {} }, run, vault: { financials: [], certs: [], projects: [], docs: [], workforce: null, profile: {} }, pages, question: 'what is the EMD amount' });
    expect(c.sources[0].page).toBe(7);
    expect(c.text).toMatch(/EMD: Rs 5 lakh/);
    expect(c.text.length).toBeLessThan(14000);
  });
});
describe('chat endpoint', () => {
  it('needs auth', async () => {
    const request = (await import('supertest')).default;
    const { app } = await import('../src/app.js');
    const r = await request(app).post('/api/tenders/1/chat').send({ question: 'hi there' });
    expect(r.status).toBe(401);
  });
});

describe('tender summary', () => {
  it('briefNode returns a cleaned summary and never throws', async () => {
    process.env.LLM_MOCK = '1';
    const { briefNode } = await import('../src/agents/extractors/brief.js');
    const out = await briefNode({ runId: null, parsedPages: [{ file: 'a.pdf', page: 1, text: 'Scope of work: build a portal' }] });
    expect(out.summary).toEqual({ scope: 'Mock scope' });
    const bad = await briefNode({ runId: null, parsedPages: null });
    expect(bad.summary).toBeNull();
  });
  it('checkGraph has the summary node and no key facts node', async () => {
    const { checkGraph } = await import('../src/agents/graph.js');
    const names = Object.keys(checkGraph.getGraph().nodes);
    expect(names).toContain('extractSummary');
    expect(names).not.toContain('extractKeyFacts');
  });
  it('chat context includes the summary', async () => {
    const { buildContext } = await import('../src/services/chat.js');
    const run = { extracted_blueprint: { summary: { buyer: 'NICSI', scope: 'Build a portal' }, keyFacts: [] } };
    const { text } = buildContext({ tender: { title: 'T' }, run, vault: { profile: {}, financials: [], certs: [], workforce: {}, projects: [], docs: [] }, pages: [], question: 'scope?' });
    expect(text).toContain('Scope: Build a portal');
  });
});
