import { PDFParse } from 'pdf-parse';
import { structured } from './llm.js';
import { env } from '../config/env.js';
import { tenderMetaSchema } from '../agents/schemas.js';
import { isGarbled } from '../agents/parser.js';
import { classifyPage } from '../agents/profile.js';
import { SAFETY } from './safety.js';

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Tender / RFE / file numbers printed on the first pages. Pure regex, no AI.
export function guessTenderNumber(text) {
  const t = String(text || '');
  const gem = t.match(/\bGEM\/\d{4}\/[A-Z]\/\d{5,}\b/i);
  if (gem) return gem[0].toUpperCase();
  // "RFE No: NICSI/Website and Mobile App Development/2026/11" (a number that contains spaces): take the rest of the line
  const line = t.match(/\b(?:RFE|RFP|RFQ|NIT|Tender|Bid)\s*(?:No\.?|Number)\s*[:\-]\s*([^\n]{5,100})/i);
  if (line) { const c = clean(line[1]).replace(/\s+(?:dated?|for|regarding|issued|published|of the)\b.*$/i, '').replace(/[.,;]+$/, ''); if (/\d/.test(c) && /[/\-]/.test(c)) return c; }
  const labelled = t.matchAll(/\b(?:RFE|RFP|RFQ|NIT|Tender|Bid|Enquiry|Reference|File|Ref)\s*(?:No\.?|Number|ID|#)?\s*[:.\-]?\s*([A-Z0-9][A-Za-z0-9()/\-._]{4,60})/gi);
  for (const m of labelled) {
    const c = m[1].replace(/[.,;]+$/, '');
    if (/\d/.test(c) && /[/\-()]|\d{4}/.test(c) && !/^(no|number)$/i.test(c)) return c;
  }
  const file = t.match(/\bNo\.?\s*([0-9]+\([0-9]+\)\/[0-9]{4}[-\w]*)/);
  return file ? file[1] : null;
}

// A title-like line: "Request for Empanelment ... <subject>".
export function guessTitle(text) {
  const lines = String(text || '').split(/\n+/).map(clean).filter(Boolean);
  const i = lines.findIndex((l) => /^(request for|invitation for|notice inviting|tender for|bid for|empanelment of|selection of)/i.test(l) && l.length > 12);
  if (i >= 0) {
    let t = lines[i];
    if (t.length < 90 && lines[i + 1] && !/^(file|no\.|tender|rfe|date|dated|ref)/i.test(lines[i + 1]) && lines[i + 1].length < 120) t += ` ${lines[i + 1]}`;
    return clean(t).slice(0, 250);
  }
  return null;
}

// Bidder classification suggested from the company's Vault declarations.
export function classificationFromProfile(meta = {}) {
  const e = String(meta.enterprise_type || '').toLowerCase();
  if (/startup|start-up/.test(e) || String(meta.dpiit_no || '').trim()) return 'Startup';
  if (/micro|small|medium|mse/.test(e) || String(meta.udyam_registration_no || '').trim()) return 'MSE';
  if (/large|general/.test(e)) return 'General';
  return '';
}

// First pages of the uploaded PDFs, with garbled pages, Q&A and table-of-contents pages left out.
export async function firstPagesText(buffers, { pages = 8, maxChars = 14000 } = {}) {
  let out = '';
  for (const buf of buffers) {
    const p = new PDFParse({ data: new Uint8Array(buf) });
    try {
      const res = await p.getText();
      for (const pg of res.pages.slice(0, pages + 10)) {
        const text = (pg.text || '').trim();
        if (!text || isGarbled(text) || ['prebid_qa', 'toc'].includes(classifyPage(text))) continue;
        out += `\n[page ${pg.num}]\n${text}\n`;
        if (out.length > maxChars) return out.slice(0, maxChars);
      }
    } finally { await p.destroy?.(); }
  }
  return out;
}

const SYSTEM = `You read the first pages of an Indian government / enterprise tender document and return only its identifying details. Copy values exactly as printed; leave a field out when the text does not state it. title = the subject of the tender (what is being procured or empanelled), not the issuing office. ${SAFETY}`;

export async function extractTenderMeta(buffers) {
  const text = await firstPagesText(buffers);
  const out = { title: guessTitle(text), rfe_number: guessTenderNumber(text), organisation: null, bid_deadline: null, emd: null, source: 'regex' };
  if (!text.trim()) return out;
  if (env.GEMINI_API_KEY || process.env.LLM_MOCK === '1') {
    try {
      const m = await structured(tenderMetaSchema, 'tendermeta', SYSTEM, `<tender_first_pages>${text}</tender_first_pages>`, 2, { node: 'intake' });
      if (m.title) out.title = clean(m.title).slice(0, 250);
      if (m.tender_number) out.rfe_number = clean(m.tender_number).slice(0, 200);
      out.organisation = m.organisation ? clean(m.organisation) : null;
      out.bid_deadline = m.bid_deadline ? clean(m.bid_deadline) : null;
      out.emd = m.emd ? clean(m.emd) : null;
      out.source = 'ai';
    } catch (e) { if (process.env.DEBUG_LLM) console.log('[intake] AI skipped:', String(e.message).slice(0, 120)); }
  }
  return out;
}
