-- Several company profiles (company master). Existing data stays on company 1.
INSERT INTO company_profile(id) VALUES (1) ON CONFLICT DO NOTHING;
SELECT setval(pg_get_serial_sequence('company_profile', 'id'), GREATEST((SELECT COALESCE(max(id), 1) FROM company_profile), 1));

ALTER TABLE company_financials     ADD COLUMN company_id integer NOT NULL DEFAULT 1 REFERENCES company_profile(id) ON DELETE CASCADE;
ALTER TABLE company_certifications ADD COLUMN company_id integer NOT NULL DEFAULT 1 REFERENCES company_profile(id) ON DELETE CASCADE;
ALTER TABLE company_workforce      ADD COLUMN company_id integer NOT NULL DEFAULT 1 REFERENCES company_profile(id) ON DELETE CASCADE;
ALTER TABLE company_projects       ADD COLUMN company_id integer NOT NULL DEFAULT 1 REFERENCES company_profile(id) ON DELETE CASCADE;
ALTER TABLE company_document_vault ADD COLUMN company_id integer NOT NULL DEFAULT 1 REFERENCES company_profile(id) ON DELETE CASCADE;

-- fy_year was unique for the whole database; it is now unique per company
ALTER TABLE company_financials DROP CONSTRAINT IF EXISTS company_financials_fy_year_key;
ALTER TABLE company_financials ADD CONSTRAINT company_financials_company_fy_key UNIQUE (company_id, fy_year);

CREATE INDEX company_certifications_company_idx ON company_certifications(company_id);
CREATE INDEX company_projects_company_idx ON company_projects(company_id);
CREATE INDEX company_document_vault_company_idx ON company_document_vault(company_id);

ALTER TABLE tenders     ADD COLUMN company_id integer REFERENCES company_profile(id);
ALTER TABLE tender_runs ADD COLUMN company_id integer REFERENCES company_profile(id);
UPDATE tenders SET company_id = 1 WHERE company_id IS NULL;
UPDATE tender_runs SET company_id = 1 WHERE company_id IS NULL;
