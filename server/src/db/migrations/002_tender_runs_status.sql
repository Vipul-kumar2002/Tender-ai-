ALTER TABLE tender_runs
  ADD COLUMN status text NOT NULL DEFAULT 'queued',
  ADD COLUMN error text,
  ADD COLUMN progress jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN fill_plan jsonb,
  ADD COLUMN overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN output_dir text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
