import { z } from 'zod';

const num = z.coerce.number().finite().nullable().optional();
const str = z.string().trim().max(500).nullable().optional();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').nullable().optional().or(z.literal('').transform(() => null));
const json = z.record(z.any());

export const profileSchema = z.object({
  legal_name: str,
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Invalid PAN').nullable().optional().or(z.literal('').transform(() => null)),
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN').nullable().optional().or(z.literal('').transform(() => null)),
  cin: str,
  incorporation_date: date,
  registered_address: z.string().trim().max(2000).nullable().optional(),
  metadata: json.optional(),
}).strict();

export const financialSchema = z.object({
  fy_year: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use format 2023-24'),
  turnover_lakhs: num,
  net_worth_lakhs: num,
  net_profit_lakhs: num,
  ca_cert_path: str,
  udin_number: str,
  udin_screenshot_path: str,
}).strict();

export const certificationSchema = z.object({
  cert_type: z.string().trim().min(1).max(100),
  level_or_code: str,
  valid_till: date,
  cert_file_path: str,
  verification_screenshot_path: str,
}).strict();

export const workforceSchema = z.object({
  total_payroll_1yr_plus: z.coerce.number().int().min(0).nullable().optional(),
  resource_profiles: z.array(z.record(z.any())).optional(),
}).strict();

export const projectSchema = z.object({
  client_name: z.string().trim().min(1).max(300),
  service_line: str,
  po_wo_no: str,
  total_wo_value_lakhs: num,
  dev_only_executed_value_lakhs: num,
  has_nda: z.boolean().optional(),
  technical_specs: json.optional(),
  project_name: str,
  description: z.string().trim().max(3000).nullable().optional(),
  start_date: date,
  go_live_date: date,
  completion_date: date,
  status: str,
  execution_mode: str,
  category_claimed: str,
  wo_date: date,
  client_type: str,
  client_address: z.string().trim().max(1000).nullable().optional(),
  client_contact: z.string().trim().max(1000).nullable().optional(),
  resources_deployed: z.coerce.number().int().min(0).nullable().optional(),
  website_or_app_url: str,
  wo_path: str,
  completion_path: str,
  gst_invoice_path: str,
  agreement_path: str,
}).strict();

export const documentMetaSchema = z.object({
  doc_category: z.string().trim().min(1).max(100),
  doc_name: z.string().trim().min(1).max(300),
  metadata: z.string().optional().transform((s, ctx) => {
    if (!s) return {};
    try { const v = JSON.parse(s); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* fallthrough */ }
    ctx.addIssue({ code: 'custom', message: 'metadata must be a JSON object' });
    return z.NEVER;
  }),
});

export const companyCreateSchema = z.object({
  legal_name: z.string().trim().min(2).max(200),
  copy_from: z.coerce.number().int().positive().optional(),
}).strict();

// ---- Document category master ----
export const slugCode = (label) => String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
export const categoryCreateSchema = z.object({
  label: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).nullable().optional(),
  sort_order: z.coerce.number().int().min(0).max(100000).optional(),
}).strict();
export const categoryUpdateSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  sort_order: z.coerce.number().int().min(0).max(100000).optional(),
  active: z.boolean().optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Nothing to update' });
