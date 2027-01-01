import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 chars'),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().default(25),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  ADMIN_EMAIL: z.string().default('admin@example.com'),
  ADMIN_PASSWORD: z.string().default('ChangeMe123!'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash'),
  GEMINI_CHAT_MODEL: z.string().optional(), // cheaper model for the tender chat; defaults to GEMINI_MODEL
  GEMINI_THINKING: z.enum(['OFF', 'LOW', 'MEDIUM', 'HIGH']).default('LOW'), // Gemini 3 'thinking' level; LOW is much faster for extraction
  GEMINI_CALL_TIMEOUT_S: z.coerce.number().default(180),
  // Price per 1M tokens in USD (check your Gemini plan). Cost is shown on the Usage page; tokens are always recorded.
  GEMINI_PRICE_INPUT_PER_M: z.coerce.number().default(0),
  GEMINI_PRICE_OUTPUT_PER_M: z.coerce.number().default(0),
  USD_INR: z.coerce.number().default(0), // optional: show rupees too
  GEMINI_RPM: z.coerce.number().default(5), // requests per minute allowed by your Gemini plan (free tier = 5)
});

export const env = schema.parse(process.env);
