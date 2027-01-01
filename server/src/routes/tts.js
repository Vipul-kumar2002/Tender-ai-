import { Router } from 'express';
import { z } from 'zod';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { requireAuth } from '../middleware/auth.js';
import { asyncH, HttpError } from '../middleware/error.js';

// Free natural voice for Tender Saathi (Microsoft Edge "Read Aloud" voices, no API key, no Gemini tokens).
// The browser falls back to its own voice if this fails.
const VOICES = { en: 'en-IN-NeerjaNeural', hi: 'hi-IN-SwaraNeural' };
const bodySchema = z.object({ text: z.string().trim().min(1).max(2500), lang: z.enum(['en', 'hi']).default('en') });
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const synth = (text, lang) => new Promise((resolve, reject) => {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 30000 });
  const chunks = [];
  tts.setMetadata(VOICES[lang], OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3)
    .then(() => {
      const { audioStream } = tts.toStream(esc(text), { rate: 0.95 });
      audioStream.on('data', (d) => chunks.push(d));
      audioStream.on('error', reject);
      audioStream.on('close', () => (chunks.length ? resolve(Buffer.concat(chunks)) : reject(new Error('No audio'))));
    })
    .catch(reject);
});

const r = Router();
r.use(requireAuth);
r.post('/', asyncH(async (req, res) => {
  const { text, lang } = bodySchema.parse(req.body);
  let audio;
  try { audio = await synth(text, lang); } catch (e) { throw new HttpError(502, 'Voice service is not available right now'); }
  res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600' }).send(audio);
}));
export default r;
