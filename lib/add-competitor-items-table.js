// One-off migration: adds the "competitor_items" table (per-particular
// rates for the two comparative-quotation vendors) to an EXISTING database
// without touching any data you already have.
//
// Run with: npm run db:add-competitor-items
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
    CREATE TABLE IF NOT EXISTS competitor_items (
      id SERIAL PRIMARY KEY,
      competitor_id INTEGER NOT NULL REFERENCES competitor_quotes(id) ON DELETE CASCADE,
      particular_id INTEGER NOT NULL REFERENCES mr_particulars(id) ON DELETE CASCADE,
      rate NUMERIC(14,2) NOT NULL DEFAULT 0
    )
  `;
  console.log("OK: competitor_items table ready.");

  await sql`
    CREATE INDEX IF NOT EXISTS idx_competitor_items_competitor ON competitor_items(competitor_id)
  `;
  console.log("OK: index ready.");

  console.log("\n✅ Migration done — your existing MRs, rates and competitor data are untouched.");
}

main().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
