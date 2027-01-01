-- What the AI read from a set of tender PDFs, keyed by the content hash of the files,
-- so choosing the same PDF again costs no Gemini tokens.
CREATE TABLE IF NOT EXISTS tender_read_cache (
  files_hash text PRIMARY KEY,
  meta jsonb,
  brief jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
