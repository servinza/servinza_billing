"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed.");
        return;
      }
      router.push("/");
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
            <span className="w-1.5 h-1.5 rounded-full bg-[#3F5B45]" />
            Secure access
          </span>
        </div>

        <div className="hidden lg:block">
          <h1 className="font-display text-4xl xl:text-5xl leading-[1.08] font-semibold mb-4">
            From MR to invoice,<br />all in one place.
          </h1>
          <p className="text-parchment/70 text-[0.95rem] max-w-sm leading-relaxed">
            Material requisitions, PR/PO tracking, invoices, and pending payments — your entire billing
            registry, under control.
          </p>
        </div>

        <div className="hidden lg:flex flex-col gap-4">
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-parchment">Live tracking from MR to PO</p>
              <p className="text-xs text-parchment/55 mt-0.5">Every status at a glance — from received to paid.</p>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-parchment">Auto-formatted documents</p>
              <p className="text-xs text-parchment/55 mt-0.5">Invoice, quotation, and contingent bills — print-ready.</p>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <div>
              <p className="text-sm font-semibold text-parchment">Pending payments, one click away</p>
              <p className="text-xs text-parchment/55 mt-0.5">Export and company-wise breakdown ready.</p>
            </div>
          </div>
        </div>

        <p className="text-[0.7rem] text-parchment/40 lg:mt-auto">© {new Date().getFullYear()} Servinza Billing</p>
      </div>

      {/* Form side */}
      <div className="auth-form-side">
        <div className="auth-card">
          <p className="label-eyebrow mb-2">Welcome back</p>
          <h1 className="font-display text-3xl text-ink font-semibold mb-1">Login</h1>
          <p className="text-ink/55 text-sm mb-6">Sign in to access your account.</p>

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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-ink">Password</label>
                <Link href="/forgot-password" className="text-xs font-semibold text-[#1D5E9C] hover:text-[#11498B] transition-colors">
                  Password bhool gaye?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pr-10"
                  placeholder="Password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/35 hover:text-ink/70 transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? "Password chupayein" : "Show password"}
                >
                  {showPassword ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M3 3l18 18M10.6 10.7a2.5 2.5 0 003.5 3.5M6.6 6.7C4.5 8.1 3 10 2 12c1.6 3.4 5 7 10 7 1.6 0 3-.3 4.3-.9M9.9 4.2A10.9 10.9 0 0112 4c5 0 8.4 3.6 10 7-.5 1.1-1.2 2.2-2 3.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8"/></svg>
                  )}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center !text-[0.9rem] !py-2.5">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25"/><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
                  Checking...
                </span>
              ) : "Login"}
            </button>
          </form>

          <p className="text-sm text-ink/55 mt-6 text-center">
            Don't have an account?{" "}
            <Link href="/signup" className="text-[#1D5E9C] font-semibold hover:text-[#11498B] transition-colors">
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
