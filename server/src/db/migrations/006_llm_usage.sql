CREATE TABLE IF NOT EXISTS llm_usage (
  id            bigserial PRIMARY KEY,
  at            timestamptz NOT NULL DEFAULT now(),
  run_id        integer REFERENCES tender_runs(id) ON DELETE SET NULL,
  agent         text,
  model         text NOT NULL,
  kind          text NOT NULL DEFAULT 'structured', -- structured | tools
  input_tokens  integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,         -- billable output incl. thinking tokens
  total_tokens  integer NOT NULL DEFAULT 0,
  ms            integer,
  ok            boolean NOT NULL DEFAULT true,
  error         text
);
CREATE INDEX IF NOT EXISTS llm_usage_at_idx ON llm_usage (at DESC);
CREATE INDEX IF NOT EXISTS llm_usage_run_idx ON llm_usage (run_id);
