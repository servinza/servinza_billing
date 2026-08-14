"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { MRRecord, Particular } from "@/lib/types";
import { todayISO, MIN_DATE } from "@/lib/date";

interface Row {
  id?: number;
  description: string;
  unit: string;
  qty: string;
  rate: string;
}

const toRow = (p: Particular): Row => ({
  id: p.id,
  description: p.description || "",
  unit: p.unit || "Each.",
  qty: String(p.qty ?? ""),
  rate: String(p.rate ?? ""),
});

// Dedicated page for editing an existing MR's description / date / qty /
// unit / rate — the main MR detail page only lets rates be changed, so this
// gives a real place to fix a typo'd description, wrong qty/unit, or a
// wrong MR Date without touching the pipeline (PR/PO/Invoice) fields.
export default function EditMRItemsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [mr, setMr] = useState<MRRecord | null>(null);
  const [mrDate, setMrDate] = useState("");
  const [location, setLocation] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/mr/${id}`, { cache: "no-store" });
    const data = await res.json();
    if (res.ok) {
      const r: MRRecord = data.record;
      setMr(r);
      setMrDate(r.mr_date ? r.mr_date.slice(0, 10) : todayISO());
      setLocation(r.location || "");
      setRows((r.particulars || []).map(toRow));
    } else {
      setError(data.error || "MR could not be loaded.");
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    /* eslint-disable-next-line */
  }, [id]);

  function updateRow(i: number, field: keyof Row, value: string) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setRows((prev) => [...prev, { description: "", unit: "Each.", qty: "1", rate: "" }]);
  }

  function removeRow(i: number) {
    setRows((prev) => prev.filter((_, idx) => idx !== i));
  }

  const total = rows.reduce((s, r) => s + (Number(r.qty) || 0) * (Number(r.rate) || 0), 0);

  async function handleSave() {
    if (!mr) return;
    if (!mrDate) {
      setError("MR Date is required.");
      return;
    }
    const cleanRows = rows.filter((r) => r.description.trim());
    if (!cleanRows.length) {
      setError("Please enter at least one particular's description.");
      return;
    }
    setError("");
    setSaving(true);
    setSavedFlash(false);
    try {
      const res = await fetch(`/api/mr/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mr_date: mrDate,
          location: location.trim() || null,
          particulars: cleanRows.map((r) => ({
            id: r.id,
            description: r.description.trim(),
            unit: r.unit.trim() || "Each.",
            qty: Number(r.qty) || 0,
            rate: Number(r.rate) || 0,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Save failed — please try again.");
      } else {
        setSavedFlash(true);
        setTimeout(() => setSavedFlash(false), 2500);
        await load();
      }
    } catch (err: any) {
      setError(err?.message || "Save failed — please check your internet/connection.");
    }
    setSaving(false);
  }

  if (loading) return <div className="p-10 text-center text-slate">Loading...</div>;
  if (!mr) return <div className="p-10 text-center text-slate">MR not found.</div>;

  return (
    <div className="app-shell min-h-screen">
      <div className="no-print bg-ink text-parchment px-4 sm:px-6 py-4 flex items-center gap-3 flex-wrap">
        <Link href={`/mr/${id}`} className="text-parchment/70 hover:text-parchment text-sm font-semibold">← MR# {mr.mr_no}</Link>
        <span className="w-px h-4 bg-parchment/20 hidden xs:inline-block" />
        <span className="text-sm font-semibold">Edit Description / Date / Qty / Unit</span>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8">
        <div className="mb-5">
          <p className="label-eyebrow mb-1">MR# {mr.mr_no}</p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-ink">Edit MR Details</h1>
          <p className="text-slate text-sm mt-1">
            Description, MR Date, Location, Qty, Unit, and Rate can be changed here —
            the rest of the pipeline data (PR/PO/Invoice) is on the MR's own page.
          </p>
        </div>

        <div className="card p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 xs:grid-cols-2 gap-4 max-w-xl">
            <div>
              <label className="label-eyebrow block mb-1.5">MR Date *</label>
              <input
                type="date"
                min={MIN_DATE}
                max={todayISO()}
                className="input-field"
                value={mrDate}
                onChange={(e) => setMrDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label-eyebrow block mb-1.5">Location / Department</label>
              <input
                className="input-field"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="PD Office, Ojha"
              />
            </div>
          </div>

          <div>
            <label className="label-eyebrow block mb-2">Particulars</label>
            <div className="space-y-3">
              {rows.map((row, i) => (
                <div key={row.id ?? i} className="border border-line rounded-lg p-3 bg-[#EFF5FC]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono text-slate">Particular #{i + 1}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-ink/70">
                        Rs. {((Number(row.qty) || 0) * (Number(row.rate) || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                      </span>
                      {rows.length > 1 && (
                        <button type="button" onClick={() => removeRow(i)} className="text-rust text-xs font-semibold">
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    className="input-field mb-2"
                    rows={2}
                    placeholder="Description"
                    value={row.description}
                    onChange={(e) => updateRow(i, "description", e.target.value)}
                  />
                  <div className="grid grid-cols-1 xs:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[0.7rem] text-slate/70 block mb-1">Unit</label>
                      <input
                        className="input-field"
                        placeholder="Unit (e.g. Each., Nos.)"
                        value={row.unit}
                        onChange={(e) => updateRow(i, "unit", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-[0.7rem] text-slate/70 block mb-1">Qty</label>
                      <input
                        className="input-field"
                        type="number"
                        placeholder="Qty"
                        value={row.qty}
                        onChange={(e) => updateRow(i, "qty", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-[0.7rem] text-slate/70 block mb-1">Rate (Rs.)</label>
                      <input
                        className="input-field"
                        type="number"
                        placeholder="Rate"
                        value={row.rate}
                        onChange={(e) => updateRow(i, "rate", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={addRow} className="btn-secondary mt-3 text-xs">
              + Add another particular
            </button>
            <div className="text-right font-bold text-ink pt-3 mt-1 border-t border-line">
              Total: Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
            </div>
          </div>

          {error && (
            <div className="text-rust text-sm font-semibold bg-[#F1E7E1] border border-rust/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}
          {savedFlash && !error && (
            <div className="text-moss text-sm font-semibold bg-[#E7EFE7] border border-moss/30 rounded-md px-3 py-2">
              Saved ✓
            </div>
          )}

          <div className="flex flex-col-reverse xs:flex-row justify-end gap-2 xs:gap-3 pt-2 border-t border-line">
            <Link href={`/mr/${id}`} className="btn-secondary text-center">Cancel</Link>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
