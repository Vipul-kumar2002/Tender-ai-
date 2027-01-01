import { query } from '../db/pool.js';
import { env } from '../config/env.js';
import { SAFETY } from './safety.js';
import { PROJECT_FIELDS } from './vault.js';
import { summarize, STEP_ORDER } from './progress.js';
import { TOOLS, TOOL_BY_KEY } from './tools.js';

// Registry of the agents (LangGraph nodes) in pipeline order. Default prompts live here;
// admins can override the editable part from the UI (stored in agent_prompts).
export const AGENTS = [
  {
    key: 'parser', name: 'Tender Analyzer', step: 1, uses_llm: false, stage: 'read',
    role: 'Reads every page of the uploaded tender PDFs and extracts the text with [file p.N] page markers. Also estimates how many AI calls the run will need.',
    inputs: ['Tender PDF(s)'], outputs: ['Page text', 'Call estimate'],
    notes: 'Rule based. Scanned (image-only) PDFs are not supported yet.', builtin: ['pdf-parse (text)', 'pdf.js (page layout)'],
  },
  {
    key: 'eligibility', name: 'Eligibility Checker', step: 2, uses_llm: true, stage: 'extract',
    role: 'Finds the Pre-Qualification (PQ) and Technical Qualification (TQ) criteria: turnover, net worth, projects, certifications. Converts amounts to INR lakhs and notes which category each applies to.',
    inputs: ['Page text'], outputs: ['PQ / TQ criteria list'],
    tools: ['lakhs_converter', 'search_tender_pdf'], default_tools: ['lakhs_converter'],
    default_prompt: `You extract Pre-Qualification (PQ) and Technical Qualification (TQ) criteria from Indian government / enterprise tender documents (NICSI RFE, GeM, eProcure).
For each requirement choose the best check_type; use 'other' when none fits and 'declaration' for self-declarations. Convert amounts to INR lakhs (1 crore = 100 lakhs). Put category/service-line applicability in applies_to. Fill ONLY the threshold/cert fields that are relevant to the chosen check_type and omit all others. Set section to the heading the criterion appears under in the document (copy it, never invent one; omit if none).`,
  },
  {
    key: 'proofs', name: 'Proof Finder', step: 3, uses_llm: true, stage: 'extract',
    role: 'Finds supporting-document rules: CA certificates with UDIN, ISO/CMMI verification, stamp paper value, GST invoices, work orders, completion certificates and anything that needs a physical signature.',
    inputs: ['Page text'], outputs: ['Proof / document rules'],
    tools: ['search_tender_pdf'], default_tools: [],
    default_prompt: `You extract supporting-document and proof rules from tender documents: CA certificates with UDIN, ISO/CMMI verification screenshots, stamp paper values (e.g. Rs 100 non-judicial), GST invoices, work orders, completion certificates, and anything needing a physical/offline signature.`,
  },
  {
    key: 'summary', name: 'Tender Details Reader', step: 4, uses_llm: true, stage: 'intake',
    role: 'Runs when the PDF is chosen on the New tender form, not during the analysis. One small call on the first pages of the tender: what it is about (scope), who the buyer is, and the tender details sheet (tender ID, participation, dates, pre-bid, value, fee, EMD, submission mode). The result is saved with the tender (and cached by file) and shows as the Tender details overview.',
    inputs: ['First pages of the tender'], outputs: ['Scope summary + headline numbers'],
    tools: [], default_tools: [],
    default_prompt: `You read Indian government tender documents (NICSI RFE, GeM, eProcure, corrigenda) and write a short brief for a busy bid manager. Fill only what the text states:
- buyer: who issues the tender.
- scope: what the bidder must supply or do, in 3 to 5 short plain sentences (no copied legal text).
- deliverables: up to 6 short items.
- contract_period and estimated_value as printed.
- bid_deadline, pre_bid_meeting, emd (with exemptions for MSE / Startup if stated), bid_validity: copy the value exactly as printed.
- tender_id, reference_no, tender_type, participation (Open to all / Limited / Empanelment), category (Works / Services / Goods), form_of_contract.
- location, authority_name, authority_address.
- published_date, pre_bid_meeting (date), prebid_mode (online / offline, place or link), prebid_response (are replies to pre-bid queries published or available; "Not stated" if the text does not say), clarification_end, bid_opening_date.
- tender_fee, fee_mode, emd_mode, emd_exemption, submission_mode, covers, portal_url (only if a web address is printed).
- msme_benefits: every benefit the tender gives to MSE / MSME / Startup bidders (EMD or fee exemption, relaxed eligibility, price or purchase preference, separate ranking or panel seats), at most 6 items; each has benefit (short) and how (how to claim it and the proof needed, e.g. Udyam certificate). Leave the list empty if the tender gives none.
- estimated_value is the tender value; contract_period is the period of work / contract.
- pages: the page number where each field was found, as a list like [{"field":"emd","page":7},{"field":"bid_deadline","page":2}].
If a corrigendum or revised date supersedes an older one, use the latest. Never guess: omit any field the text does not support.`,
  },
  {
    key: 'annexures', name: 'Annexure Reader', step: 5, uses_llm: true, stage: 'extract',
    role: 'Reconstructs every annexure / form as structured blocks (headings, fields, tick-box choices, tables, project columns) and classifies each as fill, reference, financial quote or checklist.',
    inputs: ['Page text'], outputs: ['Annexure blocks (Annexure 1..N)'],
    required_placeholders: ['{{project_fields}}'],
    tools: ['search_tender_pdf'], default_tools: [],
    default_prompt: `You reconstruct every part of an Indian government tender that the bidder must complete or sign as structured blocks, so a program can fill it for a bidder. Whatever the tender calls it (Annexure, Form, Appendix, Format, Proforma, Schedule, Declaration, Undertaking) treat it the same way, put that word in form_label, and use only its number/letter as annexure_no. Body clauses of the tender that have no blanks are NOT forms. Work faithfully: copy ALL fixed wording verbatim (never summarise, shorten or reword legal text).

For each annexure return: annexure_no (just the number/letter, e.g. "14"), title, kind, packet, per_project, requires_manual_signature, source_page, blocks.
- kind: 'fill' = bidder completes it; 'reference' = information only (eligibility tables, rate sheets, templates, code of integrity — nothing for the bidder to type); 'financial_quote' = bidder quotes prices / percentages; 'checklist' = the bid submission checklist.
- packet: 'financial' only for the financial bid / price quote; everything else 'technical'.
- per_project: true when the form says a separate copy is to be submitted for each project.

Blocks, in reading order:
- heading / paragraph: verbatim text. Replace bracket or angle placeholders inside sentences, e.g. [Bidder Name], <Place>, <RFE Number>, [Registered Office Address], with {{snake_case_key}} tokens (same key for the same thing, e.g. bidder_name, registered_address, rfe_number). Blank underscores/dots inside a sentence also become {{key}}.
- field: a labelled blank ("Name of Bidder: ......"). text = the label only; field_key = snake_case. Two-column tables of label | empty cell are fields, not table rows.
- choice: ANY group of checkbox options (☐ ...), inline or inside a table cell. text = the question/label, options = each option text verbatim without the checkbox symbol, field_key = snake_case. Never leave ☐ symbols inside paragraph/cell text.
- table_row: only for real multi-column data tables. cells = the cell texts; use {{key}} inside a blank cell. Header rows are table_rows with plain cells.
  * Rows of a table with columns "Project 1 .. Project 5": repeat='project', cells = only the leading label cells (e.g. ["1","Client Name"]), project_field = one of the allowed list below, project_set = 'website' or 'mobile' when the table is specifically for website or mobile projects, else 'any'. The header row ("S.No | Particulars | Project 1 | ...") is a normal table_row with cells verbatim.
  * Rows for a financial year (Net worth / Net profit tables): fy = "2020-21" (ASCII hyphen), metric = net_worth or net_profit, cells = [serial, fy label, "{{value}}", "{{sign}}"].
  * Checklist rows (kind=checklist): cells = [serial, requirement text verbatim, "{{submitted}}", "{{page}}"]. Section titles are headings.
Allowed project_field values: {{project_fields}}.
Mark requires_manual_signature true when the form needs a signature, seal, stamp paper or CA/CTO certification.`,
  },
  {
    key: 'keyFacts', name: 'Tender Extractor', step: 6, uses_llm: true, stage: 'extract',
    role: 'Pulls out what a bid manager must not miss: deadlines and meeting dates, EMD / security deposit / PBG / fees, bid and contract validity, headline eligibility, how to submit, penalties and contacts. Each fact keeps its page number.',
    inputs: ['Page text'], outputs: ['Key facts list (grouped, with important flags)'],
    tools: ['lakhs_converter', 'search_tender_pdf'], default_tools: [],
    default_prompt: `You read Indian government tender documents (NICSI RFE, GeM, eProcure, corrigenda) and list the KEY FACTS a bid manager must know before bidding. Return short, factual items:
- dates: publication, pre-bid query last date, pre-bid meeting, bid submission deadline, technical/financial opening, any extension.
- money: EMD / bid security (and exemptions for MSE/Startup), performance bank guarantee, security deposit, tender / processing fee, estimated value, payment terms.
- validity: bid validity, empanelment / contract period.
- eligibility: only the headline rules (e.g. minimum turnover, years in business, who may bid, consortium allowed or not).
- submission: portal / mode, number of packets, mandatory formats or stamp paper.
- penalties: liquidated damages, forfeiture, blacklisting, rejection grounds.
- contacts: officer / helpdesk, only if printed.
Copy values exactly as printed (amount, date, days). Set important=true for anything that can get a bid rejected or costs money. If the text says a date or clause is struck out, deleted, cancelled or superseded by a corrigendum, set struck=true or leave it out; when two values conflict, the revised / latest document wins. Never guess a missing value; leave the fact out instead.`,
  },
  {
    key: 'compliance', name: 'Compliance Checker', step: 7, uses_llm: false, stage: 'decide',
    role: 'Checks every criterion against the Company Vault with plain code (no AI), so results are repeatable. Each row becomes READY, MISSING, SHORTFALL or MANUAL_ACTION with the reason.',
    inputs: ['Criteria', 'Company Vault'], outputs: ['Compliance matrix'],
    notes: 'Rule based: turnover, net worth, profit years, payroll, project values, certifications and documents.', builtin: ['Rule engine', 'Company Vault (PostgreSQL)'],
  },
  {
    key: 'annexureFill', name: 'Annexure Filler', step: 8, uses_llm: true, stage: 'fill',
    role: 'Maps each blank field of each annexure to a Company Vault key (the AI only picks keys, it never writes values). Code then fills the values and writes the filled PDF on the original pages plus an editable Word copy.',
    inputs: ['Annexure blocks', 'Vault key catalog'], outputs: ['Filled PDFs', 'Word copies', 'Missing / manual lists'],
    tools: ['vault_lookup'], default_tools: ['vault_lookup'], builtin: ['pdf-lib (fills the original PDF)', 'docx (Word copy)'],
    default_prompt: `You map blank fields of tender annexures to keys of a company data catalog. Return one mapping per field. Use a catalog key ONLY if its description is an exact semantic match for the field (a name is not an address; a PAN is not a GSTIN; a different financial year is not a match). If unsure or nothing matches, vault_key = null. For 'choice' fields the key must hold the value that identifies which option to tick (e.g. a classification or category). Annexure ids in your answer must be the id in square brackets, e.g. A1. Never output values, only keys.`,
  },
  {
    key: 'qa', name: 'QA Auditor', step: 9, uses_llm: false, stage: 'check',
    role: 'Audits the result: flags annexures that look truncated (coverage guard), counts missing fields per form and lists the issues for the bid manager.',
    inputs: ['Annexures', 'Filled outputs'], outputs: ['QA issues'],
    notes: 'Rule based. Re-checked every time you fill missing fields.', builtin: ['Coverage guard', 'Missing-field counter'],
  },
];

const byKey = new Map(AGENTS.map((a) => [a.key, a]));
export const getAgent = (k) => byKey.get(k);

// The safety text is always appended server-side and cannot be edited.
export const SAFETY_TEXT = SAFETY;

const cache = new Map(); // key -> { at, row }
const TTL = 30000;
export const clearPromptCache = () => cache.clear();

async function override(key) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.row;
  let row = null;
  try { row = (await query('SELECT prompt, updated_at FROM agent_prompts WHERE agent_key=$1', [key])).rows[0] || null; } catch { row = null; }
  cache.set(key, { at: Date.now(), row });
  return row;
}

export const fill = (text) => String(text).replaceAll('{{project_fields}}', Object.keys(PROJECT_FIELDS).join(', '));

// Final system prompt used by an agent: (override or default) + locked safety text.
export async function getPrompt(key) {
  const a = byKey.get(key);
  if (!a?.uses_llm) throw new Error(`Agent ${key} has no prompt`);
  const o = await override(key);
  return `${fill(o?.prompt || a.default_prompt)} ${SAFETY_TEXT}`;
}

export async function listAgents() {
  const rows = (await query('SELECT agent_key, prompt, updated_at, updated_by FROM agent_prompts').catch(() => ({ rows: [] }))).rows;
  const ov = new Map(rows.map((r) => [r.agent_key, r]));
  const toolRowsAll = (await query('SELECT agent_key, tool_key, enabled FROM agent_tools').catch(() => ({ rows: [] }))).rows;
  const run = (await query('SELECT progress, status, updated_at FROM tender_runs ORDER BY id DESC LIMIT 1').catch(() => ({ rows: [] }))).rows[0];
  const sum = run ? summarize(run.progress, { rpm: env.GEMINI_RPM, status: run.status }) : null;
  return AGENTS.map((a) => {
    const o = ov.get(a.key);
    const st = sum?.steps?.[a.key];
    const secs = st?.started_at && st?.finished_at ? Math.round((Date.parse(st.finished_at) - Date.parse(st.started_at)) / 1000) : null;
    return {
      key: a.key, name: a.name, step: a.step, stage: a.stage, uses_llm: a.uses_llm, role: a.role, inputs: a.inputs, outputs: a.outputs, notes: a.notes || null,
      model: a.uses_llm ? env.GEMINI_MODEL : null,
      prompt: a.uses_llm ? (o?.prompt ?? a.default_prompt) : null,
      default_prompt: a.uses_llm ? a.default_prompt : null,
      required_placeholders: a.required_placeholders || [],
      tools: (a.tools || []).map((tk) => {
        const t = TOOL_BY_KEY.get(tk); const r = toolRowsAll.find((x) => x.agent_key === a.key && x.tool_key === tk);
        return { key: tk, name: t.name, description: t.description, enabled: r ? r.enabled : (a.default_tools || []).includes(tk), default_enabled: (a.default_tools || []).includes(tk) };
      }),
      builtin: a.builtin || [], tool_calls: st?.tool_calls || 0,
      customised: !!o, updated_at: o?.updated_at || null,
      last_run: st ? { status: st.status, seconds: secs, message: st.message || null } : null,
    };
  });
}

const toolCache = { at: 0, rows: [] };
async function toolRows() {
  if (Date.now() - toolCache.at < TTL) return toolCache.rows;
  let rows = [];
  try { rows = (await query('SELECT agent_key, tool_key, enabled FROM agent_tools')).rows; } catch { rows = []; }
  toolCache.at = Date.now(); toolCache.rows = rows;
  return rows;
}
export const clearToolCache = () => { toolCache.at = 0; };

// Tools an agent may call right now (defaults, overridden by what an admin switched in the UI).
export async function enabledToolKeys(agentKey) {
  const a = byKey.get(agentKey);
  if (!a?.tools) return [];
  const rows = (await toolRows()).filter((r) => r.agent_key === agentKey);
  return a.tools.filter((t) => { const r = rows.find((x) => x.tool_key === t); return r ? r.enabled : (a.default_tools || []).includes(t); });
}

export const STEP_KEYS = STEP_ORDER;
export { TOOLS, TOOL_BY_KEY };
