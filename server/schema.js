export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS communities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  district TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'Ashanti Region',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  population INTEGER NOT NULL DEFAULT 0,
  sensor_device_id TEXT
);

CREATE TABLE IF NOT EXISTS outage_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE RESTRICT,
  started_at TEXT NOT NULL,
  reported_at TEXT NOT NULL,
  is_restored INTEGER NOT NULL DEFAULT 0 CHECK (is_restored IN (0, 1)),
  resolved_at TEXT,
  status TEXT NOT NULL DEFAULT 'Reported'
    CHECK (status IN ('Reported', 'Under investigation', 'Resolved')),
  description TEXT NOT NULL,
  reporter_name TEXT,
  resolution_note TEXT,
  investigation_note TEXT
);

CREATE INDEX IF NOT EXISTS idx_outages_community ON outage_reports(community_id);
CREATE INDEX IF NOT EXISTS idx_outages_status ON outage_reports(status);
CREATE INDEX IF NOT EXISTS idx_outages_started ON outage_reports(started_at);
CREATE INDEX IF NOT EXISTS idx_outages_reported ON outage_reports(reported_at);

CREATE TABLE IF NOT EXISTS voltage_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE RESTRICT,
  voltage REAL NOT NULL CHECK (voltage > 0 AND voltage <= 400),
  measured_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'sensor')),
  device_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_voltage_community ON voltage_readings(community_id);
CREATE INDEX IF NOT EXISTS idx_voltage_measured ON voltage_readings(measured_at);
CREATE INDEX IF NOT EXISTS idx_voltage_source ON voltage_readings(source);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export const DROP_SQL = `
DROP TABLE IF EXISTS voltage_readings;
DROP TABLE IF EXISTS outage_reports;
DROP TABLE IF EXISTS communities;
DROP TABLE IF EXISTS settings;
`;
