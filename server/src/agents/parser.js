import fs from 'node:fs/promises';
import { PDFParse } from 'pdf-parse';
import { resolveFile } from '../services/files.js';
import { report, setMeta } from '../services/progress.js';
import { profileDocument } from './profile.js';

// Legacy-font Hindi PDFs extract as junk (Latin Extended-B / IPA symbols mixed into Devanagari).
export function isGarbled(text) {
  const letters = (String(text).match(/\p{L}/gu) || []).length;
  if (letters < 40) return false;
  const junk = (String(text).match(/[\u0180-\u02AF\u1E00-\u1EFF]/g) || []).length;
  return junk / letters > 0.03;
}

// Text of every page of the given PDFs (buffers). Garbled legacy-font pages are skipped.
export async function readPagesFromBuffers(items, { skipped } = {}) {
  const parsedPages = [];
  for (const { name, buf } of items) {
    const parser = new PDFParse({ data: new Uint8Array(buf) });
    try {
      const res = await parser.getText();
      for (const p of res.pages) {
        const text = (p.text || '').trim();
        if (!text) continue;
        if (isGarbled(text)) { skipped?.push({ file: name, page: p.num, reason: 'garbled text (legacy-font encoding)' }); continue; }
        parsedPages.push({ file: name, page: p.num, text });
      }
    } finally {
      await parser.destroy?.();
    }
  }
  return parsedPages;
}

export async function readPages(files, { skipped } = {}) {
  const items = [];
  for (const f of files) items.push({ name: f.name, buf: await fs.readFile(resolveFile(f.path)) });
  return readPagesFromBuffers(items, { skipped });
}

export async function parserNode(state) {
  const skipped = [];
  const allPages = await readPages(state.files, { skipped });
  const prof = profileDocument(allPages);
  const parsedPages = prof.keep;
  if (!allPages.length) throw new Error('No readable text found in the uploaded PDFs (scanned images are not supported yet).');
  const total = toChunks(parsedPages).length * 2 + toChunks(parsedPages, 26000).length + toChunks(parsedPages).length + Math.max(2, Math.ceil(toChunks(parsedPages, 26000).length * 1.5));
  await setMeta(state.runId, { total_calls: total, pages: parsedPages.length });
  await report(state.runId, 'parser', { message: `Read ${allPages.length} pages from ${state.files.length} file(s)` });
  if (skipped.length) await report(state.runId, 'parser', { message: `Skipped ${skipped.length} unreadable page(s): ${skipped.map((x) => 'p.' + x.page).join(', ')} (garbled font encoding)` });
  if (prof.dropped.length) await report(state.runId, 'parser', { message: `Ignored ${prof.dropped.length} non-binding page(s) (pre-bid Q&A / table of contents): ${prof.dropped.map((x) => 'p.' + x.page).join(', ')}` });
  return { parsedPages };
}

// Concatenate pages into chunks with [FILE p.N] markers.
export function toChunks(pages, maxChars = 60000) {
  const chunks = [];
  let cur = '';
  for (const p of pages) {
    const block = `\n[${p.file} p.${p.page}]\n${p.text}\n`;
    if (cur.length + block.length > maxChars && cur) { chunks.push(cur); cur = ''; }
    cur += block;
  }
  if (cur) chunks.push(cur);
  return chunks;
}
