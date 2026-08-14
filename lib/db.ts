import { neon } from "@neondatabase/serverless";

// Set DATABASE_URL in your .env.local (Neon connection string) and in
// Vercel Project Settings -> Environment Variables when you deploy.
if (!process.env.DATABASE_URL) {
  console.warn(
    "[servinza] DATABASE_URL is not set. Add it to .env.local (see README)."
  );
}

export const sql = neon(process.env.DATABASE_URL || "");
