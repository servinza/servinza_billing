// Run once to create tables: `npm run db:init`
// Reads DATABASE_URL from .env.local
require("dotenv").config({ path: ".env.local" });
const fs = require("fs");
const path = require("path");
const { neon } = require("@neondatabase/serverless");

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL not found in .env.local — add your Neon connection string first.");
    process.exit(1);
  }
  const sql = neon(process.env.DATABASE_URL);
  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");

  // Split on semicolons that end a statement (schema.sql has no semicolons inside strings)
  const statements = schema
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    await sql(stmt);
    console.log("OK:", stmt.slice(0, 60).replace(/\n/g, " ") + "...");
  }
  console.log("\n✅ Database initialized successfully.");
}

main().catch((err) => {
  console.error("❌ DB init failed:", err);
  process.exit(1);
});
