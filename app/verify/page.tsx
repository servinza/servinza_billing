"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") || "";
  const purpose = params.get("purpose") === "login" ? "login" : "signup";

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "The code could not be verified.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    setResending(true);
    setError("");
    setResent(false);
    try {
      await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose }),
      });
      setResent(true);
    } catch {
      setError("The code could not be resent.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="auth-shell">
      {/* Brand panel */}
      <div className="auth-brand">
        <div className="flex items-center justify-between gap-3">
          <div className="auth-brand-mark">
            <Image src="/duhs-logo.png" alt="DOW logo" width={40} height={40} className="rounded-[9px]" />
            <div>
              <p className="font-display text-lg leading-tight font-semibold">Servinza Billing</p>
              <p className="label-eyebrow !text-[#3D8AC4]">Management System</p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[0.68rem] font-mono uppercase tracking-wider text-parchment/60 border border-white/15 rounded-full px-2.5 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3D8AC4]" />
            One step left
          </span>
        </div>

        <div className="hidden lg:block">
          <h1 className="font-display text-4xl xl:text-5xl leading-[1.08] font-semibold mb-4">
            Just one code<br />and you're in.
          </h1>
          <p className="text-parchment/70 text-[0.95rem] max-w-sm leading-relaxed">
            For your security, we send a 6-digit code to your email
            on every login/signup.
          </p>
        </div>

        <div className="hidden lg:flex flex-col gap-4">
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6l7-3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/></svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-parchment">End-to-end verified</p>
              <p className="text-xs text-parchment/55 mt-0.5">Only you can access your account.</p>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"/><path d="M12 7v5l3.5 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-parchment">The code expires shortly</p>
              <p className="text-xs text-parchment/55 mt-0.5">Need a new code? Resend it below.</p>
            </div>
          </div>
        </div>

        <p className="text-[0.7rem] text-parchment/40 lg:mt-auto">© {new Date().getFullYear()} Servinza Billing</p>
      </div>

      {/* Form side */}
      <div className="auth-form-side">
        <div className="auth-card">
          <p className="label-eyebrow mb-2">Verification</p>
          <h1 className="font-display text-3xl text-ink font-semibold mb-1">Check Code</h1>
          <p className="text-ink/55 text-sm mb-6">
            <span className="font-semibold text-ink">{email || "your email"}</span> — a 6-digit code has been sent.
          </p>

          {error && (
            <div className="auth-alert-error mb-4">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="mt-0.5 shrink-0"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"/><path d="M12 8v5M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              <span>{error}</span>
            </div>
          )}
          {resent && !error && (
            <div className="auth-alert-success mb-4">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="mt-0.5 shrink-0"><path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              <span>A new code has been sent.</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5 text-center">6-digit code</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="auth-otp-input"
                placeholder="——————"
              />
            </div>
            <button type="submit" disabled={loading || code.length !== 6} className="btn-primary w-full justify-center !text-[0.9rem] !py-2.5">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25"/><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
                  Checking...
                </span>
              ) : "Verify"}
            </button>
          </form>

          <div className="flex items-center justify-center gap-1 mt-6">
            <span className="text-sm text-ink/50">Didn't get the code?</span>
            <button
              onClick={onResend}
              disabled={resending}
              className="text-sm text-[#1D5E9C] font-semibold hover:text-[#11498B] transition-colors disabled:opacity-60"
            >
              {resending ? "Sending..." : "Resend"}
            </button>
          </div>

          <Link href="/login" className="block text-center text-xs text-ink/40 hover:text-ink/70 transition-colors mt-4">
            ← Back to login page
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyForm />
    </Suspense>
  );
}
