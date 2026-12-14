// Idempotent PostgreSQL DDL bootstrap used for zero-config embedded PGlite mode.
// Mirrors src/db/schema.ts so local dev and single-container demos need no external Postgres.
export const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'analyst',
  disabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  user_id INTEGER,
  reason TEXT NOT NULL DEFAULT 'logout',
  revoked_at TIMESTAMP NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  first_seen DOUBLE PRECISION NOT NULL,
  kind TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS transactions (
  id BIGINT PRIMARY KEY,
  sender TEXT NOT NULL,
  receiver TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  ts DOUBLE PRECISION NOT NULL,
  attack_id INTEGER,
  attack_type TEXT,
  role TEXT
);
CREATE INDEX IF NOT EXISTS tx_ts_idx ON transactions (ts);
CREATE INDEX IF NOT EXISTS tx_sender_idx ON transactions (sender);
CREATE INDEX IF NOT EXISTS tx_receiver_idx ON transactions (receiver);

CREATE TABLE IF NOT EXISTS rings (
  ring_id TEXT PRIMARY KEY,
  hub TEXT NOT NULL,
  members JSONB NOT NULL,
  size INTEGER NOT NULL DEFAULT 1,
  risk DOUBLE PRECISION NOT NULL DEFAULT 0,
  hub_conc DOUBLE PRECISION NOT NULL DEFAULT 0,
  first_t DOUBLE PRECISION NOT NULL,
  last_t DOUBLE PRECISION NOT NULL,
  snapshot JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS alerts (
  id SERIAL PRIMARY KEY,
  account TEXT NOT NULL,
  ring_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  kind TEXT NOT NULL DEFAULT 'primary',
  confidence TEXT NOT NULL DEFAULT 'low',
  score DOUBLE PRECISION NOT NULL,
  gdi DOUBLE PRECISION,
  ring_risk DOUBLE PRECISION,
  scale INTEGER,
  hub_id TEXT,
  created_t DOUBLE PRECISION NOT NULL,
  updated_t DOUBLE PRECISION NOT NULL,
  escalations INTEGER NOT NULL DEFAULT 0,
  reviewer TEXT,
  explanation JSONB,
  feature_vec JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS alerts_status_idx ON alerts (status);
CREATE INDEX IF NOT EXISTS alerts_ring_idx ON alerts (ring_id);
CREATE INDEX IF NOT EXISTS alerts_account_idx ON alerts (account);

CREATE TABLE IF NOT EXISTS alert_events (
  id SERIAL PRIMARY KEY,
  alert_id INTEGER,
  ring_id TEXT,
  event TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  actor TEXT NOT NULL DEFAULT 'system',
  detail JSONB,
  t DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_alert_idx ON alert_events (alert_id);
CREATE INDEX IF NOT EXISTS events_ring_idx ON alert_events (ring_id);

CREATE TABLE IF NOT EXISTS account_score_history (
  id BIGSERIAL PRIMARY KEY,
  account TEXT NOT NULL,
  t DOUBLE PRECISION NOT NULL,
  gdi DOUBLE PRECISION,
  ring_risk DOUBLE PRECISION,
  fused DOUBLE PRECISION,
  scale INTEGER
);
CREATE INDEX IF NOT EXISTS hist_account_idx ON account_score_history (account);

CREATE TABLE IF NOT EXISTS labels (
  id SERIAL PRIMARY KEY,
  alert_id INTEGER,
  account TEXT NOT NULL,
  label TEXT NOT NULL,
  features JSONB,
  gdi DOUBLE PRECISION,
  ring_risk DOUBLE PRECISION,
  fused DOUBLE PRECISION,
  analyst TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'analyst',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS calibration_state (
  id INTEGER PRIMARY KEY,
  state JSONB NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS fuzz_runs (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  progress DOUBLE PRECISION NOT NULL DEFAULT 0,
  params JSONB,
  result JSONB,
  fixtures JSONB,
  created_by TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMP
);
`;
