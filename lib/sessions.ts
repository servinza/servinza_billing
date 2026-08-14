import { sql } from "@/lib/db";

// Multi-session login control — max MAX_ACTIVE_SESSIONS active logins per
// user. Every successful login (verify OTP / reset-password) inserts a row
// here; middleware checks the row still exists on every request, so
// deleting a row (manually via /sessions, or automatically when the 5th
// login pushes out the oldest) logs that device out immediately, without
// waiting for the JWT to expire.
export const MAX_ACTIVE_SESSIONS = 4;

export interface UserSessionRow {
  id: number;
  sid: string;
  user_id: number;
  device_label: string | null;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
}

// Small, dependency-free User-Agent -> "Browser on OS" label. Doesn't aim
// to be exhaustive (that's what user_agent keeps the raw string for) — just
// readable at a glance on the /sessions page.
export function parseDeviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent || "";
  if (!ua) return "Unknown device";

  let os = "Unknown OS";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "Unknown browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/CriOS\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && /Version\//i.test(ua)) browser = "Safari";

  return `${browser} on ${os}`;
}

// Best-effort client IP from standard proxy headers (works behind Vercel /
// most reverse proxies). Falls back to null rather than guessing.
export function getClientIp(req: Request): string | null {
  const headers = req.headers;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  return null;
}

// Records a fresh login and enforces the 4-session cap by removing the
// oldest session(s) beyond the limit. Called right after a session cookie
// is issued (verify / reset-password), never touching any other table.
export async function registerSession(
  userId: number,
  sid: string,
  userAgent: string | null,
  ipAddress: string | null
): Promise<void> {
  const deviceLabel = parseDeviceLabel(userAgent);

  await sql`
    INSERT INTO user_sessions (sid, user_id, device_label, user_agent, ip_address)
    VALUES (${sid}, ${userId}, ${deviceLabel}, ${userAgent}, ${ipAddress})
  `;

  const rows = await sql`
    SELECT id FROM user_sessions
    WHERE user_id = ${userId}
    ORDER BY created_at ASC, id ASC
  `;

  if (rows.length > MAX_ACTIVE_SESSIONS) {
    const overflowIds = rows
      .slice(0, rows.length - MAX_ACTIVE_SESSIONS)
      .map((r: any) => r.id);
    await sql`DELETE FROM user_sessions WHERE id = ANY(${overflowIds})`;
  }
}

export async function listSessions(userId: number): Promise<UserSessionRow[]> {
  const rows = await sql`
    SELECT id, sid, user_id, device_label, user_agent, ip_address, created_at
    FROM user_sessions
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
  `;
  return rows as unknown as UserSessionRow[];
}

// True if this sid still has a live row — used by middleware to cut a
// device off the moment its session row is removed, even though the JWT
// cookie itself is still cryptographically valid.
export async function sessionExists(sid: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM user_sessions WHERE sid = ${sid} LIMIT 1`;
  return rows.length > 0;
}

// Removes one session row, scoped to the owning user so nobody can remove
// someone else's session by guessing an id. Returns the removed row's sid
// (or null if nothing matched) so the caller can tell whether the caller's
// own device was the one just logged out.
export async function removeSession(userId: number, sessionId: number): Promise<string | null> {
  const rows = await sql`
    DELETE FROM user_sessions
    WHERE id = ${sessionId} AND user_id = ${userId}
    RETURNING sid
  `;
  return rows.length > 0 ? (rows[0] as any).sid : null;
}

// Deletes a session row by sid (used by /api/auth/logout so a normal
// logout also frees up a slot instead of lingering until the cap evicts
// it).
export async function removeSessionBySid(sid: string): Promise<void> {
  await sql`DELETE FROM user_sessions WHERE sid = ${sid}`;
}
