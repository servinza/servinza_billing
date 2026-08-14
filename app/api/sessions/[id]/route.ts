import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { removeSession } from "@/lib/sessions";

// DELETE /api/sessions/:id — manually cut a single device's session.
// Scoped to the caller's own userId inside removeSession, so no one can
// remove another user's session by guessing an id.
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ error: "Login required." }, { status: 401 });
  }

  const sessionId = Number(params.id);
  if (!Number.isInteger(sessionId)) {
    return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  }

  const removedSid = await removeSession(session.userId, sessionId);
  if (!removedSid) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const res = NextResponse.json({ ok: true, removedOwnDevice: removedSid === session.sid });

  // If the person removed the very device they're browsing from, kick
  // them straight out on this device too instead of leaving a cookie
  // pointing at a session row that no longer exists.
  if (removedSid === session.sid) {
    res.cookies.set(SESSION_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  }

  return res;
}
