import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { asyncH } from '../middleware/error.js';

const r = Router();
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

r.post('/login', asyncH(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const { rows } = await query('SELECT * FROM users WHERE lower(email)=lower($1)', [email]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json({ token: signToken(u), user: { id: u.id, email: u.email, role: u.role } });
}));

r.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

export default r;
