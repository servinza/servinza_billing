import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { generateOtp, hashOtp } from "@/lib/auth";
import { sendOtpEmail } from "@/lib/mailer";

export async function POST(req: NextRequest) {
  try {
    const { email, purpose } = await req.json();
    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const finalPurpose = purpose === "login" ? "login" : purpose === "reset" ? "reset" : "signup";

    const users = await sql`SELECT id FROM users WHERE email = ${normalizedEmail}`;
    if (users.length === 0) {
      // Don't reveal whether the account exists.
      return NextResponse.json({ ok: true });
    }

    const code = generateOtp();
    await sql`
      INSERT INTO otp_codes (user_id, code_hash, purpose, expires_at)
      VALUES (${users[0].id}, ${hashOtp(code)}, ${finalPurpose}, now() + interval '10 minutes')
    `;
    await sendOtpEmail(normalizedEmail, code, finalPurpose);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[resend-otp] error:", err);
    return NextResponse.json({ error: "The code could not be resent." }, { status: 500 });
  }
}
