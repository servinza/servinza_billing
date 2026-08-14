// Session cookie sign/verify — built with the Web Crypto API (globalThis
// crypto.subtle) instead of Node's `crypto` module, because this file is
// imported by middleware.ts, which runs in the Edge runtime and does NOT
// support Node's built-in `crypto` module. Web Crypto works everywhere:
// Edge runtime, Node.js API routes, and the browser.

const SESSION_TTL_MS = 10 * 24 * 60 * 60 * 1000; // 10 days

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    console.warn(
      "[servinza] SESSION_SECRET is not set — using an insecure fallback. " +
        "Set SESSION_SECRET in your .env.local / hosting env before going live."
    );
    return "dev-only-insecure-secret-change-me";
  }
  return secret;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const withPad = padded + "=".repeat((4 - (padded.length % 4)) % 4);
  const binary = atob(withPad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function getHmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export interface SessionPayload {
  userId: number;
  email: string;
  exp: number; // epoch ms
  sid?: string; // per-login session id — matches a row in user_sessions
}

export async function createSessionToken(
  userId: number,
  email: string,
  sid?: string
): Promise<string> {
  const payload: SessionPayload = {
    userId,
    email,
    exp: Date.now() + SESSION_TTL_MS,
    ...(sid ? { sid } : {}),
  };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const payloadB64 = bytesToBase64Url(payloadBytes);

  const key = await getHmacKey();
  const sigBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  const sig = bytesToBase64Url(new Uint8Array(sigBuffer));

  return `${payloadB64}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;

  try {
    const key = await getHmacKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlToBytes(sig),
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payload: SessionPayload = JSON.parse(
      new TextDecoder().decode(base64UrlToBytes(payloadB64))
    );
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = "dow_session";
export const SESSION_COOKIE_MAX_AGE_SEC = SESSION_TTL_MS / 1000;
