import multer from 'multer';
import path from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from './error.js';

const ALLOWED = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const opts = {
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[ext] || ALLOWED[ext] !== file.mimetype) {
      return cb(new HttpError(400, 'Only PDF, PNG, JPG and DOCX files are allowed'));
    }
    cb(null, true);
  },
};

export const upload = multer(opts);
export const uploadMany = multer({ ...opts, limits: { ...opts.limits, files: 6 } });
