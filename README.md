# TenderAuto AI – Phase 1 (Company Vault)

## Setup
1. Create a PostgreSQL database: `createdb tenderauto` (or via pgAdmin).
2. `cd server && cp .env.example .env` and set `DATABASE_URL` (your Postgres user/password) and a long `JWT_SECRET`; optionally `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. `npm install && npm run migrate && npm run seed && npm run dev`  (API on :4000)
4. `cd ../client && npm install && npm run dev`  (UI on :5174, proxies /api to :4000)
5. Sign in with the seeded admin. Tests: `cd server && npm test`.

Roles: `admin` can edit the vault; `bid_manager` is read-only.
