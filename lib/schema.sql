-- DOW Billing Management System — Schema
-- Run once against your Neon Postgres database (see README for instructions).

CREATE TABLE IF NOT EXISTS mr_records (
  id SERIAL PRIMARY KEY,

  -- Core MR info (typed once, reused everywhere)
  mr_no TEXT NOT NULL,
  mr_date DATE, -- optional: Excel imports often don't have this yet
  ref_no TEXT,                 -- e.g. DUHS/OJHA/WS/2026/S.No
  location TEXT,               -- department / site, used in email tracker

  -- how many particulars this MR has
  particular_mode TEXT NOT NULL DEFAULT 'single', -- 'single' | 'multiple'

  -- Header description used at the TOP of Satisfactory / Comparative
  -- (only really distinct from particulars when particular_mode = 'multiple')
  header_description TEXT,

  -- Downstream numbers (filled in manually as the file physically moves)
  pr_no TEXT,
  po_no TEXT,
  po_date DATE,
  satisfactory_date DATE,
  invoice_no TEXT,
  invoice_date DATE,
  quotation_no TEXT,

  -- Company doing the work
  company TEXT NOT NULL DEFAULT 'waqar', -- 'waqar' (more companies later)

  -- Status pipeline
  status TEXT NOT NULL DEFAULT 'mr_received',
  -- mr_received -> satisfactory_done -> po_received -> invoice_generated -> paid

  -- money
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Belt-and-suspenders for databases created before mr_date was made
-- optional: harmless no-op if the column is already nullable (e.g. on a
-- fresh install from the CREATE TABLE above).
ALTER TABLE mr_records ALTER COLUMN mr_date DROP NOT NULL;

-- One row per line-item / particular under an MR
CREATE TABLE IF NOT EXISTS mr_particulars (
  id SERIAL PRIMARY KEY,
  mr_id INTEGER NOT NULL REFERENCES mr_records(id) ON DELETE CASCADE,
  sr_no INTEGER NOT NULL DEFAULT 1,
  description TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'Each.',
  qty NUMERIC(12,2) NOT NULL DEFAULT 1,
  rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  amount NUMERIC(14,2) GENERATED ALWAYS AS (qty * rate) STORED
);

-- Competitor quotes entered manually for the comparative statement
CREATE TABLE IF NOT EXISTS competitor_quotes (
  id SERIAL PRIMARY KEY,
  mr_id INTEGER NOT NULL REFERENCES mr_records(id) ON DELETE CASCADE,
  vendor_name TEXT NOT NULL,
  quote_no TEXT,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  slot INTEGER NOT NULL DEFAULT 2 -- 2 = "II", 3 = "III" column on comparative
);

-- Per-particular rate that a competitor quoted, used only when the MR has
-- particular_mode = 'multiple' (so each comparative quotation letter can
-- list every description with its own rate/amount, same as our own
-- Quotation/Invoice, instead of one collapsed lump-sum row).
CREATE TABLE IF NOT EXISTS competitor_items (
  id SERIAL PRIMARY KEY,
  competitor_id INTEGER NOT NULL REFERENCES competitor_quotes(id) ON DELETE CASCADE,
  particular_id INTEGER NOT NULL REFERENCES mr_particulars(id) ON DELETE CASCADE,
  rate NUMERIC(14,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_particulars_mr ON mr_particulars(mr_id);
CREATE INDEX IF NOT EXISTS idx_quotes_mr ON competitor_quotes(mr_id);
CREATE INDEX IF NOT EXISTS idx_competitor_items_competitor ON competitor_items(competitor_id);
CREATE INDEX IF NOT EXISTS idx_mr_status ON mr_records(status);

-- =========================================================
-- Auth: users + email OTP codes (signup verification & login 2FA)
-- =========================================================
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,   -- salt:hash (scrypt), never the plain password
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,       -- OTP is hashed at rest too
  purpose TEXT NOT NULL,         -- 'signup' | 'login' | 'reset'
  expires_at TIMESTAMPTZ NOT NULL,
  consumed BOOLEAN NOT NULL DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otp_user ON otp_codes(user_id);

-- =========================================================
-- Multi-session login control (max 4 active logins/user).
-- One row per active login. The session cookie's signed JWT carries a
-- random `sid` that must match a row here — deleting the row (manually,
-- or automatically when the 5th login pushes out the oldest) is what
-- actually logs that device out, on its very next request.
-- =========================================================
CREATE TABLE IF NOT EXISTS user_sessions (
  id SERIAL PRIMARY KEY,
  sid TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_label TEXT,     -- e.g. "Chrome on Windows", "Safari on iPhone"
  user_agent TEXT,        -- raw User-Agent header, kept for reference
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_sid ON user_sessions(sid);
