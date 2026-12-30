import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncH } from '../middleware/error.js';
import { usageSummary, recentCalls } from '../services/usage.js';

const r = Router();
r.use(requireAuth);
r.get('/summary', asyncH(async (req, res) => {
  const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
  res.json(await usageSummary(days));
}));
r.get('/recent', asyncH(async (req, res) => {
  res.json({ calls: await recentCalls(Math.min(200, Math.max(1, Number(req.query.limit) || 50))) });
}));
export default r;
