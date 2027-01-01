-- Master list of document categories for the Company Vault (documents keep the code in doc_category).
CREATE TABLE IF NOT EXISTS document_categories (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  label text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 100,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO document_categories(code, label, description, sort_order) VALUES
  ('letterhead', 'Letterhead', 'Company letterhead used for printing forms', 10),
  ('seal', 'Company seal', 'Stamp / seal image', 20),
  ('signature', 'Authorised signature', 'Signature of the authorised signatory', 30),
  ('aoa', 'AoA / MoA', 'Articles / Memorandum of Association', 40),
  ('poa', 'Power of Attorney', 'Authorisation for the signatory', 50),
  ('ca_certificate', 'CA certificate', 'Turnover / net worth certificate by a Chartered Accountant', 60),
  ('udin', 'UDIN', 'UDIN verification proof', 70),
  ('certification', 'Certification', 'ISO, CMMI and other certificates', 80),
  ('project', 'Project proof', 'Work order, completion certificate, invoice', 90),
  ('other', 'Other', 'Anything that does not fit above', 1000)
ON CONFLICT (code) DO NOTHING;

-- Categories already used by uploaded documents but not in the list keep working.
INSERT INTO document_categories(code, label, sort_order)
  SELECT DISTINCT doc_category, initcap(replace(doc_category, '_', ' ')), 500 FROM company_document_vault
  ON CONFLICT (code) DO NOTHING;
