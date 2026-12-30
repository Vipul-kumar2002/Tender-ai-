CREATE TABLE users (
  id serial PRIMARY KEY,
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','bid_manager')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_profile (
  id serial PRIMARY KEY,
  legal_name text,
  pan text,
  gstin text,
  cin text,
  incorporation_date date,
  registered_address text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_financials (
  id serial PRIMARY KEY,
  fy_year text UNIQUE NOT NULL,
  turnover_lakhs numeric(14,2),
  net_worth_lakhs numeric(14,2),
  net_profit_lakhs numeric(14,2),
  ca_cert_path text,
  udin_number text,
  udin_screenshot_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_certifications (
  id serial PRIMARY KEY,
  cert_type text NOT NULL,
  level_or_code text,
  valid_till date,
  cert_file_path text,
  verification_screenshot_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_workforce (
  id serial PRIMARY KEY,
  total_payroll_1yr_plus integer,
  resource_profiles jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_projects (
  id serial PRIMARY KEY,
  client_name text NOT NULL,
  service_line text,
  po_wo_no text,
  total_wo_value_lakhs numeric(14,2),
  dev_only_executed_value_lakhs numeric(14,2),
  has_nda boolean NOT NULL DEFAULT false,
  technical_specs jsonb NOT NULL DEFAULT '{}'::jsonb,
  wo_path text,
  completion_path text,
  gst_invoice_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE company_document_vault (
  id serial PRIMARY KEY,
  doc_category text NOT NULL,
  doc_name text NOT NULL,
  file_path text NOT NULL,
  original_name text,
  mime_type text,
  size_bytes integer,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenders (
  id serial PRIMARY KEY,
  title text,
  rfe_number text,
  selected_category jsonb NOT NULL DEFAULT '{}'::jsonb,
  uploaded_files jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tender_runs (
  id serial PRIMARY KEY,
  tender_id integer NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
  extracted_blueprint jsonb,
  compliance_matrix jsonb,
  generated_pack_path text,
  qa_issues jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
