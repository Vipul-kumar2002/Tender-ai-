import path from 'node:path';
import fs from 'node:fs';
import { ZipArchive } from 'archiver';
import ExcelJS from 'exceljs';
import { resolveFile } from './files.js';

export async function buildChecklist(run, tender) {
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet('Compliance');
  s1.columns = [
    { header: 'ID', key: 'id', width: 10 }, { header: 'Type', key: 'kind', width: 8 }, { header: 'Requirement', key: 'text', width: 70 },
    { header: 'Status', key: 'status', width: 16 }, { header: 'Detail', key: 'detail', width: 60 }, { header: 'Source file', key: 'source_file', width: 24 }, { header: 'Page', key: 'source_page', width: 8 },
  ];
  const colors = { READY: 'FFC6EFCE', MISSING: 'FFFFC7CE', SHORTFALL: 'FFFFEB9C', MANUAL_ACTION: 'FFBDD7EE' };
  for (const r of run.compliance_matrix?.rows || []) {
    const row = s1.addRow(r);
    row.getCell('status').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors[r.status] || 'FFFFFFFF' } };
  }
  s1.getRow(1).font = { bold: true };
  const s2 = wb.addWorksheet('Annexures');
  s2.columns = [{ header: 'No', key: 'doc_id', width: 10 }, { header: 'Title', key: 'title', width: 50 }, { header: 'Packet', key: 'packet', width: 12 }, { header: 'Missing fields', key: 'missing', width: 60 }, { header: 'Manual signature', key: 'manual_signature', width: 16 }];
  for (const o of run.compliance_matrix?.outputs || []) s2.addRow({ ...o, missing: o.missing.join(', ') || '—', manual_signature: o.manual_signature ? 'Yes' : 'No' });
  s2.getRow(1).font = { bold: true };
  const s2b = wb.addWorksheet('Manual actions');
  s2b.columns = [{ header: 'Annexure', key: 'doc_id', width: 12 }, { header: 'Title', key: 'title', width: 50 }, { header: 'To be done by you (sign / seal / stamp / date)', key: 'item', width: 70 }];
  for (const o of run.compliance_matrix?.outputs || []) for (const m of o.manual || []) s2b.addRow({ doc_id: o.doc_id, title: o.title, item: m });
  s2b.getRow(1).font = { bold: true };
  const s3 = wb.addWorksheet('QA issues');
  s3.columns = [{ header: 'Severity', key: 'severity', width: 10 }, { header: 'Issue', key: 'message', width: 110 }];
  for (const q of run.qa_issues || []) s3.addRow(q);
  s3.getRow(1).font = { bold: true };
  const s0 = wb.addWorksheet('Tender', { state: 'visible' });
  s0.addRows([['Title', tender.title], ['RFE number', tender.rfe_number], ['Category', JSON.stringify(tender.selected_category)]]);
  return wb.xlsx.writeBuffer();
}

export async function streamZip(res, run, tender) {
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (e) => { throw e; });
  archive.pipe(res);
  const dir = resolveFile(run.output_dir);
  // Reference-only annexures go into the pack only if the checklist asks for them.
  const checklist = (run.extracted_blueprint?.annexures || []).filter((a) => a.kind === 'checklist');
  const asked = new Set(checklist.flatMap((a) => a.blocks.flatMap((b) => [b.text, ...(b.cells || [])])).join(' ').match(/annexure[-\s]*(\d+[a-z]?)/gi)?.map((x) => x.replace(/\D*(\d+[a-z]?)/i, '$1').toUpperCase()) || []);
  for (const o of run.compliance_matrix?.outputs || []) {
    const folder = o.packet === 'financial' ? 'Packet_2_Financial_Bid'
      : o.kind === 'reference' && !asked.has(String(o.annexure_no).toUpperCase()) ? 'Reference_Do_Not_Submit' : 'Packet_1_Technical_Bid';
    const pdf = o.pdf_file && path.join(dir, o.pdf_file);
    const p = path.join(dir, o.file);
    if (pdf && fs.existsSync(pdf)) {
      archive.file(pdf, { name: `${folder}/${o.pdf_file}` });
      if (fs.existsSync(p)) archive.file(p, { name: `Editable_Word/${o.file}` });
    } else if (fs.existsSync(p)) archive.file(p, { name: `${folder}/${o.file}` });
  }
  archive.append(Buffer.from(await buildChecklist(run, tender)), { name: 'Master_Checklist.xlsx' });
  await archive.finalize();
}
