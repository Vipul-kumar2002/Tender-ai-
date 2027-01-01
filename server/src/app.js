import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import authRoutes from './routes/auth.js';
import vaultRoutes from './routes/vault.js';
import tenderRoutes from './routes/tenders.js';
import agentRoutes from './routes/agents.js';
import usageRoutes from './routes/usage.js';
import ttsRoutes from './routes/tts.js';
import { notFound, errorHandler } from './middleware/error.js';

export const app = express();
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/vault', vaultRoutes);
app.use('/api/tenders', tenderRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/usage', usageRoutes);
app.use('/api/tts', ttsRoutes);
app.use(notFound);
app.use(errorHandler);
