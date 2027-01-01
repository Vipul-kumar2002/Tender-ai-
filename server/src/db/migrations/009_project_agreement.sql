-- Agreement copy for a project (next to work order, completion certificate and GST invoice)
ALTER TABLE company_projects ADD COLUMN IF NOT EXISTS agreement_path text;
