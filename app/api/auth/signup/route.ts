import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { sql } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_MAX_AGE_SEC,
} from "@/lib/session";
import { registerSession, getClientIp } from "@/lib/sessions";

// Only these emails are allowed to create an account — set as a
// comma-separated list in ALLOWED_SIGNUP_EMAILS (see .env.example).
// Anyone else hitting /signup gets rejected before anything is written
// to the DB or any email is sent.
function isAllowedEmail(email: string): boolean {
  const allowList = (process.env.ALLOWED_SIGNUP_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowList.length === 0) {
    // No allow-list configured — fail closed rather than letting anyone in.
    console.warn(
      "[servinza] ALLOWED_SIGNUP_EMAILS is not set — blocking all signups. " +
        "Set it in .env.local to the emails that should be allowed."
    );
    return false;
  }
  return allowList.includes(email.toLowerCase());
}

export async function POST(req: NextRequest) {
  try {
    const { name, email, password } = await req.json();

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are all required." },
        { status: 400 }
      );
    }
    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    if (!isAllowedEmail(normalizedEmail)) {
      return NextResponse.json(
        { error: "This email is not allowed to create an account." },
        { status: 403 }
      );
    }

    const existing = await sql`
      SELECT id, is_verified FROM users WHERE email = ${normalizedEmail}
    `;

    let userId: number;

    if (existing.length > 0) {
      if (existing[0].is_verified) {
        return NextResponse.json(
          { error: "An account already exists with this email. Please log in." },
          { status: 409 }
        );
      }
      // Account row already existed (from the old OTP flow) — update it.
      userId = existing[0].id;
      const passwordHash = hashPassword(password);
      await sql`
        UPDATE users SET name = ${name}, password_hash = ${passwordHash}, is_verified = true
        WHERE id = ${userId}
      `;
    } else {
      const passwordHash = hashPassword(password);
      const inserted = await sql`
        INSERT INTO users (name, email, password_hash, is_verified)
        VALUES (${name}, ${normalizedEmail}, ${passwordHash}, true)
        RETURNING id
      `;
      userId = inserted[0].id;
    }

    // 2FA/OTP removed — sign the user straight in after signup.
    const sid = randomUUID();
    const token = await createSessionToken(userId, normalizedEmail, sid);

    await registerSession(
      userId,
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
    console.error("[signup] error:", err);
    return NextResponse.json(
      { error: "There was a problem signing up. Please try again." },
      { status: 500 }
    );
  }
}
