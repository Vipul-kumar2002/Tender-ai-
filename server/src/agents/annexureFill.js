import fs from 'node:fs/promises';
import path from 'node:path';
import { loadVault, buildCatalog, pickProjects, PROJECT_FIELDS } from '../services/vault.js';
import { structured } from '../services/llm.js';
import { getPrompt } from '../services/agents.js';
import { fillMapSchema } from './schemas.js';
import { renderAnnexure } from './render.js';
import { resolveFile } from '../services/files.js';
import { report } from '../services/progress.js';
import { loadLayout, annexureRanges } from '../services/pdfLayout.js';
import { overlayAnnexure } from './overlay.js';

// Original tender PDFs: bytes + text geometry (cached per file path).
const layoutCache = new Map();
export async function sourcePdfs(tender) {
  const list = [];
  for (const f of tender?.uploaded_files || []) {
    if (!layoutCache.has(f.path)) {
      const bytes = await fs.readFile(resolveFile(f.path));
      layoutCache.set(f.path, { bytes, pages: await loadLayout(bytes) });
    }
    list.push({ name: f.name, ...layoutCache.get(f.path) });
  }
  return list;
}

const TOKENS = /\{\{([a-z0-9_]+)\}\}/gi;
const RESERVED = new Set(['value', 'sign', 'submitted', 'page']);

function fieldsOf(a) {
  const out = [];
  for (const b of a.blocks) {
    if ((b.type === 'field' || b.type === 'choice') && b.field_key) out.push({ key: b.field_key, label: b.text, options: b.options });
    const cellText = [...(b.cells || []), b.type === 'paragraph' || b.type === 'heading' ? b.text : ''].join(' | ');
    if (b.repeat === 'project' || (b.fy && b.metric) || a.kind === 'checklist') continue;
    for (const m of cellText.matchAll(TOKENS)) if (!RESERVED.has(m[1])) out.push({ key: m[1], label: `(placeholder in text) ${cellText.slice(0, 100)}` });
  }
  const seen = new Set();
  return out.filter((f) => (seen.has(f.key) ? false : seen.add(f.key)));
}

export async function buildFillPlan(annexures, catalog, runId) {
  const SYSTEM = await getPrompt('annexureFill');
  const general = Object.entries(catalog).filter(([k]) => !k.startsWith('project.'));
  const catList = general.map(([k, v]) => `${k} — ${v.description}`).join('\n');
  const projList = Object.entries(PROJECT_FIELDS).map(([k, d]) => `project.N.${k} — ${d}`).join('\n');
  const valid = new Set([...general.map(([k]) => k), ...Object.keys(PROJECT_FIELDS).map((k) => `project.N.${k}`)]);
  const plan = {};
  const todo = annexures.filter((a) => a.kind !== 'reference' && fieldsOf(a).length);
  const groups = Math.ceil(todo.length / 4);
  for (let i = 0; i < todo.length; i += 4) {
    const group = todo.slice(i, i + 4);
    await report(runId, 'annexureFill', { message: `Matching fields to Vault data (group ${i / 4 + 1} of ${groups})`, current: i / 4, total: groups });
    const desc = group.map((a, gi) => {
      const lines = fieldsOf(a).map((f) => `  - ${f.key}: ${f.label}${f.options ? ` [options: ${f.options.join(' | ')}]` : ''}`);
      return `[A${gi + 1}] ${a.title}${a.per_project ? ' (one copy per project: use project.N.* keys)' : ''}\n${lines.join('\n')}`;
    }).join('\n\n');
    const hasProjects = group.some((a) => a.per_project);
    const out = await structured(fillMapSchema, 'fillmap', SYSTEM,
      `<catalog>\n${catList}${hasProjects ? `\n${projList}` : ''}\n</catalog>\n\n<annexure_fields>\n${desc}\n</annexure_fields>`, 5, { runId, node: 'annexureFill', toolCtx: { catalog } });
    for (const m of out.mappings) {
      const a = group[Number(String(m.annexure_no).replace(/\D/g, '')) - 1];
      if (a && m.vault_key && valid.has(m.vault_key)) (plan[a.annexure_no] ||= {})[m.field_key] = m.vault_key;
    }
  }
  return plan;
}

const safeNo = (no) => String(no).replace(/[^a-zA-Z0-9]/g, '_');

// Render docs. `only` = doc_id to regenerate just one; returns outputs for rendered docs only when `only` is set.
export async function writeOutputs(tenderId, runId, annexures, plan, catalog, overrides, tender, vault, only) {
  const dir = path.join('tenders', String(tenderId), `run_${runId}`);
  const abs = resolveFile(dir);
  await fs.mkdir(abs, { recursive: true });
  const projectSets = pickProjects(vault);
  const annexureNos = new Set(annexures.map((a) => String(a.annexure_no).toUpperCase()));
  const outputs = [];
  let pdfs = [];
  try { pdfs = await sourcePdfs(tender); } catch (e) { console.error('pdf layout failed', e.message); }
  const ranges = pdfs.map((p) => annexureRanges(p.pages, annexures));
  for (const a of annexures) {
    const copies = a.per_project ? Math.max(1, projectSets.any.length) : 1;
    for (let c = 1; c <= copies; c++) {
      const projectIndex = a.per_project ? c : undefined;
      const docId = a.per_project ? `${a.annexure_no}#P${c}` : String(a.annexure_no);
      if (only && only !== docId) continue;
      const file = a.per_project ? `Annexure_${safeNo(a.annexure_no)}_P${c}.docx` : `Annexure_${safeNo(a.annexure_no)}.docx`;
      const { buffer, missing, manual } = await renderAnnexure(a, {
        plan: plan[a.annexure_no], catalog, overrides: overrides?.[docId], tender, projectSets, projectIndex, annexureNos, docs: vault.docs,
      });
      await fs.writeFile(path.join(abs, file), buffer);
      // Same form on the ORIGINAL pages (values written on top of the tender PDF).
      let pdf_file; let unplaced = []; let marks;
      const si = pdfs.findIndex((_, k) => ranges[k].has(String(a.annexure_no)));
      if (si >= 0) {
        try {
          const r = ranges[si].get(String(a.annexure_no));
          const pages = pdfs[si].pages.filter((p) => p.num >= r.start && p.num <= r.end);
          const res = await overlayAnnexure(pdfs[si].bytes, pages, a, {
            plan: plan[a.annexure_no], catalog, overrides: overrides?.[docId], tender, projectSets, projectIndex, annexureNos, docs: vault.docs,
          });
          pdf_file = file.replace(/\.docx$/, '.pdf');
          await fs.writeFile(path.join(abs, pdf_file), res.buffer);
          unplaced = res.unplaced; marks = res.marks;
          for (const m of res.manual) if (!manual.includes(m)) manual.push(m);
        } catch (e) { console.error(`overlay failed for annexure ${a.annexure_no}`, e); unplaced = [{ field: '(whole form)', reason: e.message }]; }
      } else unplaced = [{ field: '(whole form)', reason: 'annexure heading not found in the PDF' }];
      outputs.push({
        pdf_file, unplaced, marks,
        doc_id: docId, annexure_no: a.annexure_no, title: a.title + (a.per_project ? ` (Project ${c})` : ''), kind: a.kind, packet: a.packet,
        file, missing, manual, manual_signature: a.requires_manual_signature,
      });
    }
  }
  return { dir, outputs };
}

export async function annexureFillNode(state) {
  const vault = await loadVault(state.tender?.company_id);
  const catalog = buildCatalog(vault, state.tender);
  const fillPlan = await buildFillPlan(state.annexures, catalog, state.runId);
  await report(state.runId, 'annexureFill', { message: 'Writing .docx files' });
  const { dir, outputs } = await writeOutputs(state.tenderId, state.runId, state.annexures, fillPlan, catalog, {}, state.tender, vault);
  return { fillPlan: { map: fillPlan, dir }, outputs };
}

// The untouched tender pages of one annexure, as a standalone PDF (for the side-by-side compare view).
export async function originalPagesPdf(tender, annexures, no) {
  const { PDFDocument } = await import('pdf-lib');
  const pdfs = await sourcePdfs(tender);
  for (const p of pdfs) {
    const r = annexureRanges(p.pages, annexures).get(String(no));
    if (!r) continue;
    const src = await PDFDocument.load(p.bytes, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const idx = []; for (let n = r.start; n <= r.end; n++) idx.push(n - 1);
    (await out.copyPages(src, idx)).forEach((pg) => out.addPage(pg));
    return Buffer.from(await out.save());
  }
  return null;
}
