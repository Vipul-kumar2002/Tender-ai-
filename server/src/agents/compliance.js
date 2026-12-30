import { loadVault } from '../services/vault.js';

const num = (v) => (v == null ? null : Number(v));
const lc = (s) => String(s || '').toLowerCase();

// A criterion's applies_to tags describe up to three independent things: the tier (Enterprise / Medium / Small or
// Category N), the service line (Website / Mobile / Service Line 1 / 2) and the bidder class (General / MSE / Startup).
// A criterion applies only when EVERY dimension it mentions matches the user's selection (tags inside one dimension are alternatives).
const TIER = { 1: 'enterprise', 2: 'medium', 3: 'small' };
const tierOfCat = (x) => { const m = /category\s*(\d)/i.exec(x || ''); return m ? TIER[m[1]] : null; };
function tagDims(tags) {
  const d = { tier: new Set(), line: new Set(), cls: new Set() };
  for (const raw of tags) {
    const t = lc(raw);
    const cat = tierOfCat(t);
    if (cat) d.tier.add(cat);
    for (const k of ['enterprise', 'medium', 'small']) if (t.includes(k)) d.tier.add(k);
    if (/website|service line 1|\bsl1\b/.test(t)) d.line.add('sl1');
    if (/mobile|service line 2|\bsl2\b/.test(t)) d.line.add('sl2');
    if (/\bgeneral\b/.test(t)) d.cls.add('general');
    if (/\bmse\b/.test(t)) d.cls.add('mse');
    if (/startup|start-up/.test(t)) d.cls.add('startup');
  }
  return d;
}
function applies(c, sel) {
  if (!c.applies_to?.length) return true;
  const s = sel || {};
  const on = (x) => (x && !/not applicable/i.test(x) ? x : null);
  const cat = { sl1: on(s.service_line_1_category), sl2: on(s.service_line_2_category) };
  const cls = lc(s.classification);
  if (!cat.sl1 && !cat.sl2 && !cls) return true; // nothing selected: keep everything
  const d = tagDims(c.applies_to);
  const picked = cat.sl1 || cat.sl2;
  if (picked && d.line.size && ![...d.line].some((l) => cat[l])) return false;
  if (picked && d.tier.size) {
    const lines = d.line.size ? [...d.line].filter((l) => cat[l]) : ['sl1', 'sl2'].filter((l) => cat[l]);
    if (!lines.some((l) => d.tier.has(tierOfCat(cat[l])))) return false;
  }
  if (cls && d.cls.size && !d.cls.has(cls)) return false;
  return true;
}

const FIN = ['min_avg_turnover', 'min_turnover_each_year', 'min_net_worth', 'profit_n_of_m_years'];
const tidy = (t) => {
  const x = String(t).replace(/\s+/g, ' ').trim();
  return x === x.toUpperCase() ? x.toLowerCase().replace(/(^|[\s\-(])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : x;
};

// Which group a criterion belongs to. The tender's own heading is used only when it is a real qualification heading
// (not an annexure / checklist title), otherwise the group says what is being checked. Works for any tender.
const FORMISH = /^(annexure|appendix|form|format|proforma|schedule|attachment|exhibit|enclosure|checklist|[a-z]\.\s)|checklist|annexure|\bforms?\b|\bsheet\b/i;
export function groupOf(c) {
  const sec = c.section && String(c.section).trim();
  if (sec && /qualif|eligib|criteria/i.test(sec) && !FORMISH.test(sec) && sec.length <= 60) return tidy(sec);
  if (FIN.includes(c.check_type)) return 'Financial';
  if (c.check_type === 'certification_required') return 'Certifications';
  if (['min_single_project_value', 'min_total_project_value'].includes(c.check_type)) return 'Experience & projects';
  if (c.check_type === 'min_payroll') return 'Team & resources';
  if (['declaration', 'document_required'].includes(c.check_type)) return 'Declarations & documents';
  if (c.kind === 'TQ') return 'Technical';
  return 'Other conditions';
}

// What the bidder should do. Built only from status + check_type, never from tender-specific wording.
const WHERE = { document_required: 'Vault > Documents', certification_required: 'Vault > Certifications', min_payroll: 'Vault > Profile (employee count)', min_single_project_value: 'Vault > Projects', min_total_project_value: 'Vault > Projects' };
const whereOf = (c) => (FIN.includes(c.check_type) ? 'Vault > Financials' : WHERE[c.check_type] || 'the Company Vault');
export function advise(c, status, detail = '') {
  const ct = c.check_type;
  const where = whereOf(c);
  if (status === 'READY') return '';
  if (status === 'MANUAL_ACTION') return 'Do this by hand: check the clause on the tender page' + (c.source_page ? ` ${c.source_page}` : '') + ' and prepare it yourself.';
  if (status === 'MISSING') return `Add the missing data or proof in ${where}, then re-run the analysis.`;
  if (status === 'SHORTFALL') {
    if (/expired/i.test(detail)) return 'Renew it and update the validity date in the Vault.';
    const o = ['check whether another financial year or another category of this tender fits'];
    if (FIN.includes(ct) || ct === 'min_payroll') o.push('see if the tender gives a relaxation to MSE / Startup bidders and you qualify');
    o.push('if none fits, you cannot meet this criterion');
    return 'You are short on this: ' + o.join('; ') + '.';
  }
  return '';
}

const row = (c, status, detail, extra = {}) => ({
  id: c.id, kind: c.kind || 'PROOF', text: c.text, status, detail,
  group: c.kind === 'PQ' || c.kind === 'TQ' ? groupOf(c) : 'Proofs & signatures',
  advice: advise(c, status, detail), where: whereOf(c),
  source_page: c.source_page ?? null, source_file: c.source_file ?? null, ...extra,
});

function lastYears(fins, n) {
  return fins.slice(0, n || 3); // already DESC by fy_year
}
function proofGap(f) {
  const g = [];
  if (!f.ca_cert_path) g.push('CA certificate');
  if (!f.udin_number) g.push('UDIN number');
  if (!f.udin_screenshot_path) g.push('UDIN screenshot');
  return g;
}

export function evaluate(c, v) {
  const t = c.threshold_lakhs ?? 0;
  switch (c.check_type) {
    case 'min_avg_turnover':
    case 'min_turnover_each_year': {
      const yrs = lastYears(v.financials.filter((f) => f.turnover_lakhs != null), c.years_window || c.threshold_count || 3);
      const need = c.years_window || c.threshold_count || 3;
      if (!yrs.length) return row(c, 'MISSING', 'No financial years with turnover in the Vault');
      if (yrs.length < need) return row(c, 'MISSING', `Need ${need} financial years, Vault has ${yrs.length}`);
      const vals = yrs.map((f) => num(f.turnover_lakhs));
      const ok = c.check_type === 'min_avg_turnover' ? vals.reduce((a, b) => a + b, 0) / vals.length >= t : vals.every((x) => x >= t);
      const shown = c.check_type === 'min_avg_turnover' ? `avg ${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)}` : vals.join(', ');
      if (!ok) return row(c, 'SHORTFALL', `Turnover ${shown} lakhs vs required ${t} lakhs`);
      const gaps = yrs.flatMap((f) => proofGap(f).map((g) => `${g} (${f.fy_year})`));
      return gaps.length ? row(c, 'MISSING', `Meets threshold (${shown} lakhs) but proof missing: ${gaps.join(', ')}`) : row(c, 'READY', `Turnover ${shown} lakhs >= ${t} lakhs`);
    }
    case 'min_net_worth': {
      const f = v.financials.find((x) => x.net_worth_lakhs != null);
      if (!f) return row(c, 'MISSING', 'No net worth in the Vault');
      const nw = num(f.net_worth_lakhs);
      if (nw < (t ?? 0.0000001)) return row(c, 'SHORTFALL', `Net worth ${nw} lakhs (FY ${f.fy_year}) vs required ${t ?? 'positive'}`);
      const g = proofGap(f);
      return g.length ? row(c, 'MISSING', `Net worth ok (${nw} lakhs) but missing: ${g.join(', ')} (${f.fy_year})`) : row(c, 'READY', `Net worth ${nw} lakhs (FY ${f.fy_year})`);
    }
    case 'profit_n_of_m_years': {
      const m = c.years_window || 5; const nn = c.threshold_count || 3;
      const yrs = lastYears(v.financials.filter((f) => f.net_profit_lakhs != null), m);
      if (yrs.length < m) return row(c, 'MISSING', `Need ${m} years of profit data, Vault has ${yrs.length}`);
      const k = yrs.filter((f) => num(f.net_profit_lakhs) > 0).length;
      if (k < nn) return row(c, 'SHORTFALL', `Profitable in ${k} of last ${m} years, need ${nn}`);
      const gaps = yrs.flatMap((f) => proofGap(f).map((x) => `${x} (${f.fy_year})`));
      return gaps.length ? row(c, 'MISSING', `Profitable ${k}/${m} but proof missing: ${gaps.join(', ')}`) : row(c, 'READY', `Profitable in ${k} of last ${m} years`);
    }
    case 'min_payroll': {
      const p = v.workforce?.total_payroll_1yr_plus;
      if (p == null) return row(c, 'MISSING', 'Payroll count not in the Vault');
      return p >= (c.threshold_count || 0) ? row(c, 'READY', c.threshold_count ? `${p} employees >= ${c.threshold_count}` : `${p} employees on payroll`) : row(c, 'SHORTFALL', `${p} employees vs required ${c.threshold_count}`);
    }
    case 'min_single_project_value':
    case 'min_total_project_value': {
      const ps = v.projects.filter((p) => !p.has_nda && p.dev_only_executed_value_lakhs != null);
      if (!v.projects.length) return row(c, 'MISSING', 'No projects in the Vault');
      if (c.check_type === 'min_total_project_value') {
        const sum = ps.reduce((a, p) => a + num(p.dev_only_executed_value_lakhs), 0);
        return sum >= t ? row(c, 'READY', `Dev-only non-NDA value ${sum.toFixed(2)} lakhs >= ${t}`) : row(c, 'SHORTFALL', `Dev-only non-NDA value ${sum.toFixed(2)} lakhs vs required ${t}`);
      }
      const need = c.threshold_count || 1;
      const ok = ps.filter((p) => num(p.dev_only_executed_value_lakhs) >= t);
      if (ok.length < need) return row(c, 'SHORTFALL', `${ok.length} qualifying non-NDA project(s) (>= ${t} lakhs dev-only), need ${need}`);
      const noWo = ok.filter((p) => !p.wo_path).map((p) => p.client_name);
      return noWo.length ? row(c, 'MISSING', `Qualifies, but work order file missing for: ${noWo.join(', ')}`) : row(c, 'READY', `${ok.length} qualifying project(s)`);
    }
    case 'certification_required': {
      const want = lc(c.cert_type);
      const cert = v.certs.find((x) => want && lc(x.cert_type).includes(want));
      if (!cert) return row(c, 'MISSING', `${c.cert_type || 'Certification'} not in the Vault`);
      if (cert.valid_till && new Date(cert.valid_till) < new Date()) return row(c, 'SHORTFALL', `${cert.cert_type} expired on ${String(cert.valid_till).slice(0, 10)}`);
      const g = [!cert.cert_file_path && 'certificate file', !cert.verification_screenshot_path && 'verification screenshot'].filter(Boolean);
      return g.length ? row(c, 'MISSING', `${cert.cert_type} found, missing: ${g.join(', ')}`) : row(c, 'READY', `${cert.cert_type} ${cert.level_or_code || ''} valid`);
    }
    case 'document_required': {
      const words = lc(c.text).split(/\W+/).filter((w) => w.length > 3);
      const hit = v.docs.find((d) => words.some((w) => lc(`${d.doc_category} ${d.doc_name}`).includes(w)));
      return hit ? row(c, 'READY', `Vault document: ${hit.doc_name}`) : row(c, 'MISSING', 'No matching document in the Vault');
    }
    default:
      return row(c, 'MANUAL_ACTION', 'Needs manual review / declaration by the bidder');
  }
}

// Go / No-Go from the compliance rows.
//   NO_GO       = any PQ or TQ criterion is a SHORTFALL (the company does not meet it)
//   CONDITIONAL = nothing is failed outright but data/proof is missing, or only a TQ criterion falls short
//   GO          = every PQ/TQ criterion is READY (or needs only a manual step)
export function verdict(rows) {
  const crit = rows.filter((r) => r.kind === 'PQ' || r.kind === 'TQ');
  const count = (s, k) => crit.filter((r) => r.status === s && (!k || r.kind === k)).length;
  const c = { ready: count('READY'), missing: count('MISSING'), shortfall: count('SHORTFALL'), manual: count('MANUAL_ACTION'), total: crit.length };
  let v = 'GO';
  if (!crit.length) v = 'UNKNOWN';
  else if (c.shortfall > 0) v = 'NO_GO'; // any criterion not met (PQ or TQ) means not eligible
  else if (c.missing || c.shortfall) v = 'CONDITIONAL';
  const reasons = crit.filter((r) => r.status === 'SHORTFALL' || r.status === 'MISSING').sort((a, b) => (a.status === b.status ? 0 : a.status === 'SHORTFALL' ? -1 : 1)).slice(0, 4).map((r) => `${r.id}: ${r.detail}`);
  return { verdict: v, counts: c, score: c.total - c.manual > 0 ? Math.round((c.ready / (c.total - c.manual)) * 100) : (c.total ? 100 : 0), reasons };
}

// Per group: how many criteria match / do not match / need data, plus one overall line.
export function eligibilitySummary(rows) {
  const crit = rows.filter((r) => r.kind === 'PQ' || r.kind === 'TQ');
  const groups = {};
  for (const r of crit) {
    const g = (groups[r.group || r.kind] ||= { group: r.group || r.kind, met: 0, not_met: 0, need_data: 0, manual: 0, total: 0 });
    g.total++;
    if (r.status === 'READY') g.met++; else if (r.status === 'SHORTFALL') g.not_met++; else if (r.status === 'MISSING') g.need_data++; else g.manual++;
  }
  const v = verdict(rows);
  // Eligibility is stricter than Go/No-Go: any criterion that is not met (PQ or TQ) means not eligible in this category.
  const overall = v.verdict === 'UNKNOWN' ? 'UNKNOWN' : v.counts.shortfall > 0 ? 'NOT_ELIGIBLE' : v.counts.missing > 0 ? 'ELIGIBLE_AFTER_DATA' : 'ELIGIBLE';
  return { overall, groups: Object.values(groups), counts: v.counts };
}

// "How do I become eligible": every open item, de-duplicated, in the order the user should act.
export function actionPlan(rows) {
  const crit = rows.filter((r) => r.kind === 'PQ' || r.kind === 'TQ');
  const add = {};
  for (const r of crit.filter((x) => x.status === 'MISSING')) {
    const place = r.where || 'the Company Vault';
    const list = (add[place] ||= []);
    const key = (r.detail || r.text).toLowerCase();
    const hit = list.find((i) => i.key === key);
    if (hit) hit.ids.push(r.id); else list.push({ key, ids: [r.id], text: r.detail || r.text });
  }
  return {
    add: Object.entries(add).map(([where, items]) => ({ where, items: items.map(({ ids, text }) => ({ ids, text })) })),
    cannot: crit.filter((r) => r.status === 'SHORTFALL').map((r) => ({ id: r.id, text: r.text, detail: r.detail, advice: r.advice, source_page: r.source_page })),
    manual: rows.filter((r, i, all) => r.status === 'MANUAL_ACTION' && all.findIndex((x) => x.status === 'MANUAL_ACTION' && String(x.text).slice(0, 60) === String(r.text).slice(0, 60)) === i).map((r) => ({ id: r.id, text: r.text, advice: r.advice, source_page: r.source_page })),
  };
}

// Live eligibility for a tender + company: evaluated for the chosen category (or the best-fit one when none is chosen),
// so it changes the moment the category or the Vault changes, with no AI call.
export function liveEligibility(criteria, proofRules, vault, selected = {}) {
  const sug = suggestCategories(criteria, proofRules, vault, selected);
  const none = !selected.service_line_1_category && !selected.service_line_2_category;
  let sel = selected, used = null;
  const pickC = (k) => sug.best[k] || sug.closest?.[k] || null;
  if (none && (pickC('sl1') || pickC('sl2'))) {
    sel = { ...selected, service_line_1_category: pickC('sl1') || 'Not Applicable', service_line_2_category: pickC('sl2') || 'Not Applicable' };
    used = { sl1: pickC('sl1'), sl2: pickC('sl2'), auto: true, closest: !sug.best.sl1 && !sug.best.sl2 };
  } else if (!none) used = { sl1: selected.service_line_1_category || null, sl2: selected.service_line_2_category || null, auto: false };
  const rows = evaluateAll(criteria, proofRules, vault, sel);
  const switchTo = ['sl1', 'sl2'].map((k) => sug[k].find((x) => x.counts.shortfall === 0 && x.counts.total > 0 && x.category !== (k === 'sl1' ? sel.service_line_1_category : sel.service_line_2_category))?.category || null);
  // What-if: every item that is only MISSING data gets filled in the Vault. Unmet criteria stay unmet.
  const sum = eligibilitySummary(rows);
  const after = { overall: sum.counts.total === 0 ? 'UNKNOWN' : sum.counts.shortfall > 0 ? 'NOT_ELIGIBLE' : 'ELIGIBLE', fixed: sum.counts.missing, still_unmet: sum.counts.shortfall };
  return { ...sum, after_data: after, rows, actions: actionPlan(rows), category_used: used, categories: sug, switch_to: { sl1: switchTo[0], sl2: switchTo[1] } };
}

// Same rules for any company: used by the pipeline and by the "which company fits" ranking.
export function evaluateAll(criteria, proofRules, v, sel) {
  const rows = criteria.filter((c) => applies(c, sel)).map((c) => evaluate(c, v));
  for (const r of proofRules || []) {
    if (r.requires_manual_signature || r.proof_kind === 'stamp_paper' || r.proof_kind === 'signature_required') {
      rows.push(row({ ...r, kind: 'PROOF' }, 'MANUAL_ACTION', r.stamp_paper_value ? `Stamp paper Rs ${r.stamp_paper_value} / offline signature required` : 'Offline signature / execution required'));
    }
  }
  return rows;
}

// Which category (1/2/3) of each service line can this company bid in? Same rules, run once per category.
// Category 1 is the biggest tier, so the best fit is the lowest number that is GO; otherwise the lowest that is CONDITIONAL.
export function suggestCategories(criteria, proofRules, v, selected = {}) {
  const base = { classification: selected.classification || null };
  const out = { sl1: [], sl2: [], best: { sl1: null, sl2: null } };
  for (const [key, field, other] of [['sl1', 'service_line_1_category', 'service_line_2_category'], ['sl2', 'service_line_2_category', 'service_line_1_category']]) {
    for (const n of [1, 2, 3]) {
      const sel = { ...base, [field]: `Category ${n}`, [other]: 'Not Applicable' };
      const rows = evaluateAll(criteria, proofRules, v, sel);
      out[key].push({ category: `Category ${n}`, criteria: rows.filter((r) => r.kind === 'PQ' || r.kind === 'TQ').length, ...verdict(rows) });
    }
    // best = a category with no unmet criterion; closest = the category with the fewest unmet criteria (used when none is clean)
    const clean = out[key].filter((x) => x.counts.shortfall === 0 && x.counts.total > 0);
    out.best[key] = (clean.find((x) => x.verdict === 'GO') || clean.find((x) => x.score > 0))?.category || null;
    const live = out[key].filter((x) => x.counts.total > 0).sort((a, b) => a.counts.shortfall - b.counts.shortfall || b.score - a.score);
    (out.closest ||= {})[key] = live[0]?.category || null;
  }
  return out;
}

export async function complianceNode(state) {
  const v = await loadVault(state.tender?.company_id);
  const sel = state.tender?.selected_category;
  const rows = state.criteria.filter((c) => applies(c, sel)).map((c) => evaluate(c, v));
  for (const r of state.proofRules) {
    if (r.requires_manual_signature || r.proof_kind === 'stamp_paper' || r.proof_kind === 'signature_required') {
      rows.push(row({ ...r, kind: 'PROOF' }, 'MANUAL_ACTION', r.stamp_paper_value ? `Stamp paper Rs ${r.stamp_paper_value} / offline signature required` : 'Offline signature / execution required'));
    }
  }
  return { compliance: rows };
}
