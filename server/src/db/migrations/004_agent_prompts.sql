CREATE TABLE IF NOT EXISTS agent_prompts (
  agent_key  text PRIMARY KEY,
  prompt     text NOT NULL,
  updated_by integer REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
