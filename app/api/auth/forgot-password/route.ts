import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { generateOtp, hashOtp } from "@/lib/auth";
import { sendOtpEmail } from "@/lib/mailer";

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }
    const normalizedEmail = String(email).trim().toLowerCase();

    const users = await sql`SELECT id FROM users WHERE email = ${normalizedEmail}`;

    if (users.length > 0) {
      const code = generateOtp();
      await sql`
        INSERT INTO otp_codes (user_id, code_hash, purpose, expires_at)
        VALUES (${users[0].id}, ${hashOtp(code)}, 'reset', now() + interval '10 minutes')
      `;
      await sendOtpEmail(normalizedEmail, code, "reset");
    }

    // Same response whether the account exists or not — don't let this
    // endpoint be used to check which emails have accounts.
    return NextResponse.json({ ok: true, email: normalizedEmail });
  } catch (err) {
    console.error("[forgot-password] error:", err);
    return NextResponse.json(
      { error: "There was a problem sending the reset code. Please try again." },
      { status: 500 }
    );
  }
}
