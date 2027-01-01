-- Values the user types into the "Tender details" sheet (portal URL, tender id ...). They win over what the AI found.
ALTER TABLE tenders ADD COLUMN IF NOT EXISTS manual_details jsonb NOT NULL DEFAULT '{}'::jsonb;
