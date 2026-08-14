"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") || "";

  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The two passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Password could not be reset.");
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
        body: JSON.stringify({ email, purpose: "reset" }),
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
            Set your<br />new password.
          </h1>
          <p className="text-parchment/70 text-[0.95rem] max-w-sm leading-relaxed">
            Enter the 6-digit code sent to your email and choose your new password.
          </p>
        </div>

        <p className="text-[0.7rem] text-parchment/40 lg:mt-auto">© {new Date().getFullYear()} Servinza Billing</p>
      </div>

      {/* Form side */}
      <div className="auth-form-side">
        <div className="auth-card">
          <p className="label-eyebrow mb-2">Reset password</p>
          <h1 className="font-display text-3xl text-ink font-semibold mb-1">Create new password</h1>
          <p className="text-ink/55 text-sm mb-6">
            A 6-digit code was sent to <span className="font-semibold text-ink">{email || "your email"}</span>.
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

          <form onSubmit={onSubmit} className="space-y-4">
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
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">New Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pr-10"
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/35 hover:text-ink/70 transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M3 3l18 18M10.6 10.7a2.5 2.5 0 003.5 3.5M6.6 6.7C4.5 8.1 3 10 2 12c1.6 3.4 5 7 10 7 1.6 0 3-.3 4.3-.9M9.9 4.2A10.9 10.9 0 0112 4c5 0 8.4 3.6 10 7-.5 1.1-1.2 2.2-2 3.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8"/></svg>
                  )}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Confirm Password</label>
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input-field"
                placeholder="Re-enter"
              />
            </div>
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="btn-primary w-full justify-center !text-[0.9rem] !py-2.5"
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25"/><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
                  Saving...
                </span>
              ) : "Reset Password"}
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
