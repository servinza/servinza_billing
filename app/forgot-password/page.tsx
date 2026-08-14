"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "The code could not be sent.");
        return;
      }
      router.push(`/reset-password?email=${encodeURIComponent(data.email)}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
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
            Password reset
          </span>
        </div>

        <div className="hidden lg:block">
          <h1 className="font-display text-4xl xl:text-5xl leading-[1.08] font-semibold mb-4">
            Forgot your password?<br />No problem.
          </h1>
          <p className="text-parchment/70 text-[0.95rem] max-w-sm leading-relaxed">
            Enter your email — we'll send a 6-digit code so you can set a new password.
          </p>
        </div>

        <p className="text-[0.7rem] text-parchment/40 lg:mt-auto">© {new Date().getFullYear()} Servinza Billing</p>
      </div>

      {/* Form side */}
      <div className="auth-form-side">
        <div className="auth-card">
          <p className="label-eyebrow mb-2">Forgot password</p>
          <h1 className="font-display text-3xl text-ink font-semibold mb-1">Reset Password</h1>
          <p className="text-ink/55 text-sm mb-6">
            Enter your account email and we'll send you a reset code.
          </p>

          {error && (
            <div className="auth-alert-error mb-4">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="mt-0.5 shrink-0"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"/><path d="M12 8v5M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Email</label>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="you@example.com"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center !text-[0.9rem] !py-2.5">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25"/><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
                  Sending...
                </span>
              ) : "Send reset code"}
            </button>
          </form>

          <Link href="/login" className="block text-center text-xs text-ink/40 hover:text-ink/70 transition-colors mt-6">
            ← Back to login page
          </Link>
        </div>
      </div>
    </div>
  );
}
