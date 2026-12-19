-- Telecom Site Management & DG Fuel Monitoring
-- Migration 0001: additive schema only. Existing fuel tables are not modified.
-- Apply to the existing Cloudflare D1 database after taking a backup.

PRAGMA foreign_keys = ON;

-- Site master/profile. Kept separate from the legacy `sites` fuel-calculator
-- table because that table has legacy NOT NULL fields (model, etc.).
CREATE TABLE IF NOT EXISTS site_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL UNIQUE,
  site_name TEXT NOT NULL,
  network_type TEXT NOT NULL CHECK (network_type IN ('4G', '5G', 'BOTH')),
  address TEXT,
  latitude REAL,
  longitude REAL,
  landowner_name TEXT,
  landowner_phone TEXT,

  -- Equipment sections are JSON objects. The application validates their
  -- structure and numeric values before saving.
  battery_json TEXT,
  rectifier_json TEXT,
  smps_json TEXT,
  dg_json TEXT,
  solar_json TEXT,

  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by TEXT,
  updated_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_site_profiles_name
  ON site_profiles(site_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_site_profiles_active
  ON site_profiles(is_active);

-- One submission may contain several proposed field changes.
-- Submitter identity is optional because employees do not log in.
CREATE TABLE IF NOT EXISTS site_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL,
  employee_name TEXT,
  employee_id TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'partially_reviewed', 'completed')),
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT,
  FOREIGN KEY (site_id) REFERENCES site_profiles(site_id)
);

CREATE INDEX IF NOT EXISTS idx_site_change_requests_status
  ON site_change_requests(status, submitted_at);
CREATE INDEX IF NOT EXISTS idx_site_change_requests_site
  ON site_change_requests(site_id, submitted_at);

-- One row per proposed field, so admins can approve/reject fields separately.
CREATE TABLE IF NOT EXISTS site_change_request_fields (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  field_path TEXT NOT NULL,
  old_value_json TEXT,
  proposed_value_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_at TEXT,
  reviewed_by TEXT,
  rejection_reason TEXT,
  FOREIGN KEY (request_id) REFERENCES site_change_requests(id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_site_change_fields_request
  ON site_change_request_fields(request_id, status);

-- Permanent audit record for each accepted/rejected field decision.
CREATE TABLE IF NOT EXISTS site_change_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL,
  request_id INTEGER NOT NULL,
  field_path TEXT NOT NULL,
  old_value_json TEXT,
  new_value_json TEXT,
  action TEXT NOT NULL CHECK (action IN ('approved', 'rejected')),
  employee_name TEXT,
  employee_id TEXT,
  reviewed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_site_change_history_site
  ON site_change_history(site_id, changed_at);
CREATE INDEX IF NOT EXISTS idx_site_change_history_request
  ON site_change_history(request_id);
