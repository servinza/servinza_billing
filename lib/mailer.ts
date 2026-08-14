// Sends OTP emails via the Resend API (https://resend.com) using plain
// fetch — no extra npm package needed, so no "module not found" build
// errors and nothing to `npm install`.
//
// Supports two API keys (RESEND_API_KEY and RESEND_API_KEY_2). The first
// one is tried; if it fails (e.g. free-tier limit hit) it automatically
// falls back to the second one.

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function getApiKeys(): string[] {
  return [process.env.RESEND_API_KEY, process.env.RESEND_API_KEY_2].filter(
    (k): k is string => !!k
  );
}

export async function sendOtpEmail(to: string, code: string, purpose: "signup" | "login" | "reset") {
  const keys = getApiKeys();
  if (keys.length === 0) {
    console.warn(
      "[servinza] RESEND_API_KEY / RESEND_API_KEY_2 not set — OTP emails will fail. " +
        "Add them to .env.local (see README)."
    );
  }

  const fromAddress = process.env.RESEND_FROM || "Servinza Billing <onboarding@resend.dev>";
  const heading =
    purpose === "signup" ? "Verify your email" : purpose === "reset" ? "Reset your password" : "Your login code";
  const intro =
    purpose === "signup"
      ? "Use this code to verify your email and finish creating your account."
      : purpose === "reset"
      ? "Use this code to verify it's you and set a new password."
      : "Use this code to complete your login.";

  const body = {
    from: fromAddress,
    to: [to],
    subject: `${code} is your Servinza Billing verification code`,
    text: `${heading}\n\n${intro}\n\nYour code: ${code}\n\nThis code expires in 10 minutes. If you didn't request this, you can ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto;padding:24px;border:1px solid #e5e5e5;border-radius:8px;">
        <h2 style="color:#13294F;margin-top:0;">${heading}</h2>
        <p style="color:#333;">${intro}</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;background:#f5f5f5;padding:16px;border-radius:6px;color:#13294F;">
          ${code}
        </div>
        <p style="color:#777;font-size:13px;margin-top:16px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  };

  let lastError: unknown = null;

  for (const apiKey of keys) {
    try {
      const res = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (res.ok) return; // sent successfully — done

      lastError = await res.text().catch(() => `HTTP ${res.status}`);
      console.warn(`[servinza] Resend key failed, trying next: ${lastError}`);
    } catch (err) {
      lastError = err;
      console.warn("[servinza] Resend request error, trying next key:", err);
    }
  }

  throw new Error(
    `Failed to send OTP email via Resend (all keys failed): ${String(lastError)}`
  );
}
