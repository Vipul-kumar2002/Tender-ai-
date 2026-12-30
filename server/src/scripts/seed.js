import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';

const hash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
await pool.query(
  `INSERT INTO users(email,password_hash,role) VALUES ($1,$2,'admin')
   ON CONFLICT (email) DO NOTHING`,
  [env.ADMIN_EMAIL, hash],
);
await pool.query(`INSERT INTO company_profile(id) VALUES (1) ON CONFLICT DO NOTHING`);
console.log('seeded admin', env.ADMIN_EMAIL);
await pool.end();
