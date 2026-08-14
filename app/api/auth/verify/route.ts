import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { sql } from "@/lib/db";
import {
  verifyOtp,
} from "@/lib/auth";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_MAX_AGE_SEC,
} from "@/lib/session";
import { registerSession, getClientIp } from "@/lib/sessions";

const MAX_ATTEMPTS = 5;

export async function POST(req: NextRequest) {
  try {
    const { email, code } = await req.json();
    if (!email || !code) {
      return NextResponse.json(
        { error: "Email and code are both required." },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const cleanCode = String(code).trim();

    const users = await sql`SELECT id, is_verified FROM users WHERE email = ${normalizedEmail}`;
    if (users.length === 0) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    const user = users[0];

    const otpRows = await sql`
      SELECT id, code_hash, expires_at, consumed, attempts, purpose
      FROM otp_codes
      WHERE user_id = ${user.id} AND consumed = false
      ORDER BY created_at DESC
      LIMIT 1
    `;

    if (otpRows.length === 0) {
      return NextResponse.json(
        { error: "No valid code was found. Please request a new code." },
        { status: 400 }
      );
    }

    const otp = otpRows[0];

    if (otp.attempts >= MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new code." },
        { status: 429 }
      );
    }

    if (new Date(otp.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "The code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    if (!verifyOtp(cleanCode, otp.code_hash)) {
      await sql`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ${otp.id}`;
      return NextResponse.json({ error: "The code is incorrect." }, { status: 400 });
    }

    // Correct code — consume it.
    await sql`UPDATE otp_codes SET consumed = true WHERE id = ${otp.id}`;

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

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_COOKIE_MAX_AGE_SEC,
    });
    return res;
  } catch (err) {
    console.error("[verify] error:", err);
    return NextResponse.json(
      { error: "There was a problem verifying. Please try again." },
      { status: 500 }
    );
  }
}
