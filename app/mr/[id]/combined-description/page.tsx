"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { MRRecord } from "@/lib/types";

// Shown automatically right after submitting an MR with 2+ particulars.
// The vendor/office staff types ONE combined line here — this becomes the
// top heading on the Contingent Bill, Comparative Statement and
// Satisfactory Note (where a single sentence describing the whole job is
// needed, instead of listing every particular individually).
export default function CombinedDescriptionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [mr, setMr] = useState<MRRecord | null>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/mr/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setMr(data.record);
        setText(data.record.header_description || "");
      }
      setLoading(false);
    })();
  }, [id]);

  async function handleSave() {
    if (!text.trim()) {
      setError("Combined description is required.");
      return;
    }
    setError("");
    setSaving(true);
    await fetch(`/api/mr/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ header_description: text.trim() }),
    });
    router.push(`/mr/${id}`);
  }

  if (loading) return <div className="p-10 text-center text-slate">Loading...</div>;
  if (!mr) return <div className="p-10 text-center text-slate">MR not found.</div>;

  return (
    <div className="app-shell min-h-screen">
      <div className="no-print bg-ink text-parchment px-6 py-4 flex items-center gap-3">
        <Link href="/" className="text-parchment/70 hover:text-parchment text-sm font-semibold">← Dashboard</Link>
        <span className="w-px h-4 bg-parchment/20" />
        <span className="text-sm font-semibold">MR# {mr.mr_no} — Combined Description</span>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="label-eyebrow mb-1">One more step</p>
          <h1 className="font-display text-2xl font-bold text-ink">
            Add combined description for Contingent, Comparative &amp; Satisfactory upper text
          </h1>
          <p className="text-slate text-sm mt-2">
            This MR has {mr.particulars?.length || 0} particulars, so please type one combined
            description (covering all particulars together) to appear at the top of the
            Contingent Bill, Comparative Statement, and Satisfactory Note.
          </p>
        </div>

        <div className="card p-6 space-y-4">
          <div>
            <label className="label-eyebrow block mb-1.5">Combined Description *</label>
            <textarea
              className="input-field"
              rows={4}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Supply and installation of miscellaneous electrical &amp; plumbing items at DIMC Building, Ojha Campus, DUHS, Karachi."
            />
          </div>

          <div className="border border-line rounded-lg p-3 bg-[#EFF5FC] text-sm">
            <p className="text-xs font-semibold text-slate mb-2">Is MR ke particulars:</p>
            <ul className="list-disc pl-4 space-y-1 text-ink/80">
              {(mr.particulars || []).map((p, i) => (
                <li key={i}>{p.description}</li>
              ))}
            </ul>
          </div>

          {error && (
            <div className="text-rust text-sm font-semibold bg-[#F1E7E1] border border-rust/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-line">
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save & Continue →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
