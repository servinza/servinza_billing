import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { sql } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_MAX_AGE_SEC,
} from "@/lib/session";
import { registerSession, getClientIp } from "@/lib/sessions";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are both required." },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const rows = await sql`
      SELECT id, password_hash, is_verified FROM users WHERE email = ${normalizedEmail}
    `;

    // Same generic error whether the email doesn't exist or the password
    // is wrong — don't let an attacker use this endpoint to find out
    // which emails have accounts.
    const genericError = NextResponse.json(
      { error: "Email or password is incorrect." },
      { status: 401 }
    );

    if (rows.length === 0) return genericError;

    const user = rows[0];
    if (!verifyPassword(password, user.password_hash)) return genericError;

    // 2FA/OTP removed — password is enough, log the user in right away.
    if (!user.is_verified) {
      await sql`UPDATE users SET is_verified = true WHERE id = ${user.id}`;
    }

    const sid = randomUUID();
    const token = await createSessionToken(user.id, normalizedEmail, sid);

    await registerSession(
      user.id,
      sid,
      req.headers.get("user-agent"),
      getClientIp(req)
    );

    const res = NextResponse.json({ ok: true, email: normalizedEmail });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_COOKIE_MAX_AGE_SEC,
    });
    return res;
  } catch (err) {
    console.error("[login] error:", err);
    return NextResponse.json(
      { error: "There was a problem logging in. Please try again." },
      { status: 500 }
    );
  }
}
