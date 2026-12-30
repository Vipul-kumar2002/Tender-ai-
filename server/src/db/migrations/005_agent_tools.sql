CREATE TABLE IF NOT EXISTS agent_tools (
  agent_key  text NOT NULL,
  tool_key   text NOT NULL,
  enabled    boolean NOT NULL,
  updated_by integer REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_key, tool_key)
);
