// One-off migration: makes mr_records.mr_date OPTIONAL on an EXISTING
// database. Needed because Excel imports often don't have an MR Date yet
// — without this, the column's NOT NULL constraint rejects those rows at
// the DB level even after the app-side validation is relaxed.
//
// Run with: npm run db:make-mr-date-optional
// Reads DATABASE_URL from .env.local (same file the app already uses).
require("dotenv").config({ path: ".env.local" });
const { neon } = require("@neondatabase/serverless");

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL not found in .env.local — add your Neon connection string first.");
    process.exit(1);
  }
  const sql = neon(process.env.DATABASE_URL);

  await sql`ALTER TABLE mr_records ALTER COLUMN mr_date DROP NOT NULL`;
  console.log("OK: mr_records.mr_date is now optional.");

  console.log("\n✅ Migration done — your existing MRs, invoices, companies and login data are untouched.");
}

main().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
