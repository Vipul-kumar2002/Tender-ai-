import { z } from 'zod';

export const CHECK_TYPES = [
  'min_avg_turnover', 'min_turnover_each_year', 'min_net_worth', 'profit_n_of_m_years',
  'min_payroll', 'min_single_project_value', 'min_total_project_value', 'certification_required',
  'document_required', 'declaration', 'other',
];

export const criterionSchema = z.object({
  id: z.string().describe('Short id like PQ-1 or TQ-3 or the clause number'),
  kind: z.enum(['PQ', 'TQ']),
  section: z.string().optional().describe('The heading this criterion sits under in the document (e.g. Pre-Qualification, Financial Qualification, Technical Criteria), copied from the document; omit if there is no heading'),
  text: z.string().describe('Requirement text, concise'),
  check_type: z.enum(CHECK_TYPES),
  threshold_lakhs: z.number().optional().describe('Money threshold in INR lakhs (1 crore = 100 lakhs), omit if none'),
  threshold_count: z.number().optional().describe('Count threshold (years, employees, projects), else null'),
  years_window: z.number().optional().describe('Look-back window in years (e.g. 5 for "3 of last 5 years"), else null'),
  cert_type: z.string().optional().describe('ISO / CMMI / UDYAM / DPIIT etc if certification, else null'),
  applies_to: z.array(z.string()).describe('Categories / service lines this applies to (General, MSE, Startup, Website, Mobile ...). Empty = all'),
  source_page: z.number().optional(),
  source_file: z.string().optional(),
});
export const eligibilitySchema = z.object({ criteria: z.array(criterionSchema) });

export const proofRuleSchema = z.object({
  id: z.string(),
  text: z.string().describe('Required proof / supporting document rule'),
  proof_kind: z.enum(['udin_screenshot', 'ca_certificate', 'iso_verification', 'stamp_paper', 'gst_invoice', 'work_order', 'completion_certificate', 'signature_required', 'other']),
  stamp_paper_value: z.number().optional(),
  requires_manual_signature: z.boolean(),
  source_page: z.number().optional(),
  source_file: z.string().optional(),
});
export const proofsSchema = z.object({ rules: z.array(proofRuleSchema) });

export const tenderMetaSchema = z.object({
  title: z.string().optional().describe('Subject of the tender, e.g. "Empanelment of agencies for Website and Mobile App Development"'),
  tender_number: z.string().optional().describe('RFE / RFP / tender / bid / file number exactly as printed'),
  organisation: z.string().optional().describe('Issuing organisation / department'),
  bid_deadline: z.string().optional().describe('Last date and time for bid submission, as printed'),
  emd: z.string().optional().describe('EMD / bid security amount, as printed, if stated'),
});

export const FACT_GROUPS = ['dates', 'money', 'validity', 'eligibility', 'submission', 'penalties', 'contacts', 'other'];
export const keyFactSchema = z.object({
  group: z.enum(FACT_GROUPS).describe('dates = deadlines/meeting dates; money = EMD, security deposit, PBG, tender fee, estimated value; validity = bid/contract validity; eligibility = headline eligibility rule; submission = how/where to submit; penalties = LD/blacklisting/forfeiture; contacts = officer/helpdesk; other'),
  label: z.string().describe('Short label, e.g. "Bid submission deadline", "EMD", "Bid validity"'),
  value: z.string().describe('The value exactly as the tender states it, with amount/date/duration and unit'),
  note: z.string().optional().describe('One short clause of context, e.g. condition or exemption; omit if none'),
  important: z.boolean().describe('true if missing it can get the bid rejected or cost money (deadlines, EMD, validity, mandatory conditions)'),
  source_page: z.number().optional(),
  struck: z.boolean().optional().describe('true only if the text clearly says this item is cancelled/deleted/superseded'),
});
export const tenderBriefSchema = z.object({
  buyer: z.string().optional().describe('Who issues the tender (organisation / department), as printed'),
  scope: z.string().optional().describe('What the bidder has to supply or do, in 3-5 short plain sentences. Omit if the text does not describe it'),
  deliverables: z.array(z.string()).max(6).optional().describe('Up to 6 short items the bidder must deliver'),
  contract_period: z.string().optional().describe('Contract / empanelment duration as printed'),
  estimated_value: z.string().optional().describe('Estimated tender value as printed, if stated'),
  bid_deadline: z.string().optional().describe('Last date and time to submit the bid, as printed'),
  pre_bid_meeting: z.string().optional().describe('Pre-bid meeting / query last date, as printed'),
  emd: z.string().optional().describe('EMD / bid security amount (and any exemption), as printed'),
  bid_validity: z.string().optional().describe('Bid validity period, as printed'),
  tender_id: z.string().optional().describe('Tender ID / number the portal gives, as printed'),
  reference_no: z.string().optional().describe('Tender reference / RFE / NIT number, as printed'),
  tender_type: z.string().optional().describe('e.g. Open Tender, Limited Tender, Empanelment, Rate Contract, as printed'),
  participation: z.string().optional().describe('Who may bid: Open to all, Limited / invited bidders, or Empanelment (panel of agencies). Short, as the tender states'),
  category: z.string().optional().describe('Works / Services / Goods / Consultancy, as printed'),
  form_of_contract: z.string().optional().describe('e.g. Lump sum, Item rate, Rate contract, as printed'),
  location: z.string().optional().describe('Place / district / state where the work is done or the buyer is'),
  authority_name: z.string().optional().describe('Name / designation of the inviting authority or contact officer'),
  authority_address: z.string().optional().describe('Address of the inviting authority'),
  published_date: z.string().optional().describe('Date the tender was published / issued, as printed'),
  prebid_mode: z.string().optional().describe('Pre-bid meeting mode and place or link (online / offline), as printed'),
  prebid_response: z.string().optional().describe('Whether replies to pre-bid queries are published or available; say "Not stated" if the text does not say'),
  bid_opening_date: z.string().optional().describe('Technical / bid opening date and time, as printed'),
  clarification_end: z.string().optional().describe('Last date for clarification / queries, as printed'),
  tender_fee: z.string().optional().describe('Tender / document / processing fee amount, as printed'),
  fee_mode: z.string().optional().describe('How the tender fee is paid (online, DD, bank name), as printed'),
  emd_mode: z.string().optional().describe('How the EMD is paid (online, DD, BG, bank), as printed'),
  emd_exemption: z.string().optional().describe('EMD exemption for MSE / Startup etc., as printed'),
  msme_benefits: z.array(z.object({ benefit: z.string().describe('One benefit for MSE / MSME / Startup bidders, e.g. EMD exemption, relaxed eligibility, separate ranking, price preference'), how: z.string().optional().describe('How to claim it and the proof needed, e.g. Udyam certificate, Bid Securing Declaration (Annexure 9)') })).optional().describe('Benefits the tender gives to MSE / MSME / Startup bidders, max 6; empty if the tender gives none'),
  submission_mode: z.string().optional().describe('How bids are submitted (online portal name, offline, number of covers / packets)'),
  covers: z.string().optional().describe('Number and names of covers / packets, as printed'),
  portal_url: z.string().optional().describe('Web address of the portal where the tender is submitted, only if printed'),
  pages: z.array(z.object({ field: z.string().describe('field name, e.g. emd'), page: z.number() })).optional().describe('Page number where each field was found, e.g. [{"field":"emd","page":7}]'),
});
export const keyFactsSchema = z.object({ facts: z.array(keyFactSchema) });
export const briefSchema = z.object({ summary: tenderBriefSchema });

export const annexureBlockSchema = z.object({
  type: z.enum(['heading', 'paragraph', 'field', 'choice', 'table_row']),
  text: z.string().describe('Block text. field: the label before the blank. choice: the question/label. paragraph/heading: the text verbatim'),
  field_key: z.string().optional().describe('snake_case key for field/choice blocks; omit otherwise'),
  options: z.array(z.string()).optional().describe('choice only: every option text exactly as printed after each checkbox, without the checkbox symbol'),
  cells: z.array(z.string()).optional().describe('table_row only: cell texts; use {{key}} inside a cell for a blank'),
  repeat: z.enum(['project']).optional().describe("table_row only: set to 'project' for a row that has Project 1..N value columns (give only the leading label cells in `cells`)"),
  project_field: z.string().optional().describe('table_row with repeat=project: which project attribute this row holds, from the allowed list'),
  project_set: z.enum(['website', 'mobile', 'any']).optional().describe('which projects feed this row: website projects, mobile projects, or any'),
  fy: z.string().optional().describe('table_row for a financial-year row, e.g. 2020-21 (ASCII hyphen)'),
  metric: z.enum(['net_worth', 'net_profit', 'turnover']).optional().describe('with fy: which figure the row holds. Use {{value}} and {{sign}} tokens in cells'),
});
export const annexureSchema = z.object({
  annexure_no: z.string().describe('e.g. "1", "2A", "14"'),
  title: z.string(),
  form_label: z.string().optional().describe('How the tender names this part: Annexure, Form, Appendix, Format, Proforma, Schedule...'),
  kind: z.enum(['fill', 'reference', 'financial_quote', 'checklist']).describe('fill = bidder fills it; reference = informational text/rate table/template, nothing to fill; financial_quote = bidder quotes prices/percentages; checklist = bid submission checklist'),
  packet: z.enum(['technical', 'financial']),
  per_project: z.boolean().describe('true if a separate copy must be submitted for each project (e.g. assignment details)'),
  requires_manual_signature: z.boolean(),
  source_page: z.number().optional(),
  blocks: z.array(annexureBlockSchema),
});
export const annexuresSchema = z.object({ annexures: z.array(annexureSchema) });

export const fillMapSchema = z.object({
  mappings: z.array(z.object({
    annexure_no: z.string(),
    field_key: z.string(),
    vault_key: z.string().optional().describe('One key from the catalog, or null if no catalog key fits'),
  })),
});
