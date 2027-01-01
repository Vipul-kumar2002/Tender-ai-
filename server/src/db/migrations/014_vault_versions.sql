-- A saved copy of one company's vault (profile, financials, certificates, workforce, projects).
-- Taken after every import from a details PDF, and before a restore, so any older state can be chosen again.
CREATE TABLE IF NOT EXISTS vault_versions (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES company_profile(id) ON DELETE CASCADE,
  label text NOT NULL,
  source_file text,
  source_path text,
  snapshot jsonb NOT NULL,
  created_by integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vault_versions_company_idx ON vault_versions(company_id, id DESC);
