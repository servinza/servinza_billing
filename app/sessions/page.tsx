"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface SessionRow {
  id: number;
  deviceLabel: string;
  ipAddress: string | null;
  createdAt: string;
  isCurrent: boolean;
}

function formatLoginTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-PK", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function SessionsPage() {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState<number | null>(null);

  async function load() {
    setError("");
    try {
      const res = await fetch("/api/sessions", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sessions could not be loaded.");
        return;
      }
      setSessions(data.sessions);
    } catch {
      setError("Network error. Please try again.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleRemove(row: SessionRow) {
    if (removingId !== null) return;
    setRemovingId(row.id);
    try {
      const res = await fetch(`/api/sessions/${row.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Session could not be removed.");
        return;
      }
      if (data.removedOwnDevice) {
        // We just logged this device out — send it to /login.
        window.location.href = "/login";
        return;
      }
      setSessions((prev) => (prev ? prev.filter((s) => s.id !== row.id) : prev));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="app-shell min-h-screen">
      <div className="no-print app-header text-parchment">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="label-eyebrow !text-brass/90">Security</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">Active Sessions</h1>
          </div>
          <Link href="/" className="btn-header-ghost">
            ← Dashboard
          </Link>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <p className="text-sm text-slate mb-5">
          You can stay logged in on up to 4 devices/browsers at a time. As soon as
          a 5th login happens, the oldest session is automatically cut off. You
          can also end any session here manually, right away.
        </p>

        {error && (
          <div className="card p-4 mb-4 border-rust/40 text-rust text-sm">{error}</div>
        )}

        {sessions === null && !error && (
          <div className="card p-6 text-sm text-slate">Loading...</div>
        )}

        {sessions !== null && sessions.length === 0 && (
          <div className="card p-6 text-sm text-slate">No active session found.</div>
        )}

        {sessions !== null && sessions.length > 0 && (
          <div className="card p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-[#D7E1EF] bg-[#F7FAFD]">
                    <th className="px-4 py-3 label-eyebrow !mb-0">Device / Browser</th>
                    <th className="px-4 py-3 label-eyebrow !mb-0">IP Address</th>
                    <th className="px-4 py-3 label-eyebrow !mb-0">Login Time</th>
                    <th className="px-4 py-3 label-eyebrow !mb-0 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((row) => (
                    <tr key={row.id} className="border-b border-[#EEF3FA] last:border-b-0">
                      <td className="px-4 py-3">
                        <span className="font-medium">{row.deviceLabel}</span>
                        {row.isCurrent && (
                          <span className="ml-2 inline-block text-[0.68rem] font-semibold uppercase tracking-wide text-moss">
                            Ye Device
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate">
                        {row.ipAddress || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate">{formatLoginTime(row.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemove(row)}
                          disabled={removingId === row.id}
                          className="btn-danger-outline"
                        >
                          {removingId === row.id ? "..." : "Remove"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
