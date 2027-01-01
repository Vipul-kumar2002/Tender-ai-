-- The tender details sheet is read when the tender is uploaded (before Analyze).
ALTER TABLE tenders ADD COLUMN IF NOT EXISTS brief jsonb;
ALTER TABLE tenders ADD COLUMN IF NOT EXISTS brief_status text;
ALTER TABLE tenders ADD COLUMN IF NOT EXISTS brief_error text;
