import { z } from 'zod';
import { tool } from '@langchain/core/tools';

// LangChain tools that the Gemini agents can call. Every tool is deterministic code, read-only and
// returns small, bounded results. Which agent may use which tool is configured in services/agents.js
// (and switched on/off from the AI Agents page).

// "Rs. 5 crore", "₹ 50,00,000", "2.5 cr", "75 lakh" -> INR lakhs
export function toLakhs(text) {
  const t = String(text || '').toLowerCase().replace(/,/g, '').replace(/₹|rs\.?|inr/g, ' ');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|lakh|million|mn\b|thousand|k\b)?/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2] || '';
  if (/^(crore|cr)/.test(unit)) return n * 100;
  if (/^(lakh|lac)/.test(unit)) return n;
  if (/^(million|mn)/.test(unit)) return n * 10;
  if (/^(thousand|k)/.test(unit)) return n / 100;
  return n >= 100000 ? n / 100000 : n; // bare rupees (>= 1 lakh) -> lakhs; small bare numbers assumed already lakhs
}

export function searchPages(pages, q, max = 5) {
  const terms = String(q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (!terms.length) return [];
  const scored = [];
  for (const p of pages || []) {
    const low = p.text.toLowerCase();
    const hits = terms.filter((w) => low.includes(w)).length;
    if (!hits) continue;
    const at = low.indexOf(terms.find((w) => low.includes(w)));
    scored.push({ hits, file: p.file, page: p.page, snippet: p.text.slice(Math.max(0, at - 120), at + 260).replace(/\s+/g, ' ').trim() });
  }
  return scored.sort((a, b) => b.hits - a.hits).slice(0, max);
}

export function lookupCatalog(catalog, q, max = 8) {
  const terms = String(q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!terms.length) return [];
  return Object.entries(catalog || {})
    .filter(([k]) => !k.startsWith('project.'))
    .map(([k, v]) => ({ key: k, description: v.description, has_value: v.value != null && v.value !== '', hits: terms.filter((w) => `${k} ${v.description}`.toLowerCase().includes(w)).length }))
    .filter((x) => x.hits)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, max)
    .map(({ hits, ...r }) => r); // values are never sent to the model, only whether one exists
}

export const TOOLS = [
  {
    key: 'lakhs_converter', name: 'Amount to lakhs converter',
    description: 'Converts amounts written as "Rs. 5 crore", "50,00,000" or "75 lakh" into INR lakhs, so the model never does currency maths itself.',
    build: () => tool(async ({ amount_text }) => {
      const v = toLakhs(amount_text);
      return v == null ? 'Could not read an amount from that text.' : `${amount_text} = ${v} lakhs`;
    }, { name: 'lakhs_converter', description: 'Convert an Indian rupee amount (crore / lakh / plain rupees) to INR lakhs.', schema: z.object({ amount_text: z.string().describe('amount text as printed, e.g. "Rs. 5 Crore"') }) }),
  },
  {
    key: 'search_tender_pdf', name: 'Tender PDF search',
    description: 'Searches the uploaded tender pages by keywords and returns short snippets with page numbers, to double-check a clause before answering.',
    build: (ctx) => tool(async ({ query }) => {
      const r = searchPages(ctx.pages, query);
      return r.length ? r.map((x) => `[${x.file} p.${x.page}] ${x.snippet}`).join('\n') : 'No matching pages.';
    }, { name: 'search_tender_pdf', description: 'Search the tender document text by keywords. Returns snippets with page numbers.', schema: z.object({ query: z.string().describe('keywords to look for') }) }),
  },
  {
    key: 'vault_lookup', name: 'Company Vault lookup',
    description: 'Searches the Company Vault key catalog for the best matching key for a form field. Returns key, description and whether data exists. Values are never shared with the AI.',
    build: (ctx) => tool(async ({ query }) => {
      const r = lookupCatalog(ctx.catalog, query);
      return r.length ? r.map((x) => `${x.key} - ${x.description} (data: ${x.has_value ? 'yes' : 'no'})`).join('\n') : 'No matching Vault key.';
    }, { name: 'vault_lookup', description: 'Find Company Vault keys matching a field name or description.', schema: z.object({ query: z.string().describe('what the form field asks for') }) }),
  },
];
export const TOOL_BY_KEY = new Map(TOOLS.map((t) => [t.key, t]));
