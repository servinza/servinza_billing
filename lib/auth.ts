import crypto from "crypto";

// This file only handles password + OTP hashing — it uses Node's built-in
// `crypto` module, so it's only safe to import from normal (Node runtime)
// API routes, never from middleware.ts (Edge runtime).
//
// Session cookie sign/verify lives in lib/session.ts instead, built with
// the Edge-compatible Web Crypto API, since middleware needs it too.

// ---------------------------------------------------------------------
// Passwords: scrypt (Node's built-in, no extra native dependency).
// We only ever store `salt:hash` in the DB — the plain password never
// touches the database or the session/cookie.
// ---------------------------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

// ---------------------------------------------------------------------
// OTP (6-digit email codes) — also hashed at rest, just like a password,
// so a leaked DB row alone can't be used to log in.
// ---------------------------------------------------------------------
export function generateOtp(): string {
  // 000000-999999, always 6 digits
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtp(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export function verifyOtp(code: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashOtp(code));
  const expected = Buffer.from(storedHash);
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}
