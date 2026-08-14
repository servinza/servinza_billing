// One-off migration: adds the "user_sessions" table (multi-session login
// control — max 4 active logins/user) to an EXISTING database without
// touching any data you already have.
//
// Run with: npm run db:add-sessions
// Reads DATABASE_URL from .env.local (same file the app already uses).
require("dotenv").config({ path: ".env.local" });
const { neon } = require("@neondatabase/serverless");

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL not found in .env.local — add your Neon connection string first.");
    process.exit(1);
  }
  const sql = neon(process.env.DATABASE_URL);

  await sql`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id SERIAL PRIMARY KEY,
      sid TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_label TEXT,
      user_agent TEXT,
      ip_address TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  console.log("OK: user_sessions table ready.");

  await sql`CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_user_sessions_sid ON user_sessions(sid)`;
  console.log("OK: indexes ready.");

  console.log("\n✅ Migration done — your existing MRs, invoices, companies and login data are untouched.");
}

main().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
