import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';

process.env.DATABASE_URL = 'postgres://x:x@localhost:5432/none';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

const { loadLayout, annexureRanges } = await import('../src/services/pdfLayout.js');
const { overlayAnnexure } = await import('../src/agents/overlay.js');

async function samplePdf() {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  const p = d.addPage([612, 792]);
  const t = (s, x, y) => p.drawText(s, { x, y, size: 10, font: f });
  t('ANNEXURE-3: Bidders Profile', 72, 740);
  t('Name of the Bidder: ................................', 72, 700);
  t('PAN No', 72, 670);
  t('Constitution of Bidder:', 72, 640);
  t('[] General', 72, 620); t('[] MSE', 160, 620);
  return d.save();
}

describe('overlay', () => {
  it('writes values next to labels and finds page ranges', async () => {
    const bytes = Buffer.from(await samplePdf());
    const pages = await loadLayout(bytes);
    const a = {
      annexure_no: '3', kind: 'fill', blocks: [
        { type: 'heading', text: 'ANNEXURE-3: Bidders Profile' },
        { type: 'field', text: 'Name of the Bidder:', field_key: 'bidder_name' },
        { type: 'field', text: 'PAN No', field_key: 'pan' },
      ],
    };
    expect(annexureRanges(pages, [a]).get('3')).toEqual({ start: 1, end: 1 });
    const catalog = { 'company.legal_name': { value: 'ABC Pvt Ltd' } };
    const res = await overlayAnnexure(bytes, pages, a, { plan: { bidder_name: 'company.legal_name' }, catalog, overrides: {}, tender: {} });
    expect(res.unplaced).toEqual([]);
    expect(res.missing).toEqual(['pan']);
    const out = await loadLayout(res.buffer);
    const texts = out[0].items.map((i) => i.str).join(' ');
    expect(texts).toContain('ABC Pvt Ltd');
    expect(texts).toContain('[MISSING: PAN No]');
    const v = out[0].items.find((i) => i.str === 'ABC Pvt Ltd');
    expect(Math.abs(v.y - 700)).toBeLessThan(3); // same baseline as the label
    expect(v.x).toBeGreaterThan(150); // after the label, not over it
  });

  it('reports labels it cannot find instead of guessing', async () => {
    const bytes = Buffer.from(await samplePdf());
    const pages = await loadLayout(bytes);
    const a = { annexure_no: '3', kind: 'fill', blocks: [{ type: 'field', text: 'Completely different label', field_key: 'x' }] };
    const res = await overlayAnnexure(bytes, pages, a, { plan: {}, catalog: {}, overrides: {}, tender: {} });
    expect(res.unplaced[0].field).toBe('Completely different label');
  });
});
