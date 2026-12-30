import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

const root = path.resolve(env.UPLOAD_DIR);

const safe = (s) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'misc';

// Returns a path relative to the upload root (stored in DB).
export async function saveFile(category, file) {
  const ext = path.extname(file.originalname).toLowerCase();
  const rel = path.join(safe(category), `${crypto.randomUUID()}${ext}`);
  const abs = path.join(root, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, file.buffer);
  return rel.split(path.sep).join('/');
}

export function resolveFile(rel) {
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(root + path.sep)) throw new Error('Invalid path');
  return abs;
}

export async function removeFile(rel) {
  try { await fs.unlink(resolveFile(rel)); } catch { /* already gone */ }
}
