import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { listSessions } from "@/lib/sessions";

// GET /api/sessions — list the current user's active logins for the new
// /sessions page. Doesn't touch or read anything outside user_sessions.
export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const rows = await listSessions(session.userId);
  const sessions = rows.map((r) => ({
    id: r.id,
    deviceLabel: r.device_label || "Unknown device",
    ipAddress: r.ip_address,
    createdAt: r.created_at,
    isCurrent: r.sid === session.sid,
  }));

  return NextResponse.json({ sessions });
}
