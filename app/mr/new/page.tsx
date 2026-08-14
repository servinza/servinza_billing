"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLiveRegistry } from "@/lib/useLiveRegistry";
import { todayISO, MIN_DATE } from "@/lib/date";
import { getActiveCompany } from "@/lib/activeCompany";
import { getCompany } from "@/lib/companies";

interface Row {
  description: string;
  unit: string;
  qty: string;
  rate: string;
}

const emptyRow = (): Row => ({ description: "", unit: "Each.", qty: "1", rate: "" });

// MR No is a reference number only — digits, plus a dash so related MRs
// can be told apart (e.g. "123-1" / "123-2"). Strips anything else as the
// user types.
const sanitizeNoField = (v: string) => v.replace(/[^0-9-]/g, "");

export default function NewMRPage() {
  const router = useRouter();
  const [mrNo, setMrNo] = useState("");
  const [mrDate, setMrDate] = useState(todayISO());
  const [refNo, setRefNo] = useState("");
  const [location, setLocation] = useState("");
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [companyKey, setCompanyKey] = useState("waqar");

  useEffect(() => {
    setCompanyKey(getActiveCompany() || "waqar");
  }, []);
  const company = getCompany(companyKey);

  // Real-time (socket.io) duplicate check — flags in milliseconds if this
  // MR No already exists anywhere as an MR No / PR No / PO No / Invoice No
  // / Quotation No, and enforces the "kam az kam 6 numbers" rule.
  const { checkNumber } = useLiveRegistry(null, companyKey);
  const [mrNoError, setMrNoError] = useState("");

  useEffect(() => {
    setMrNoError(checkNumber("mr_no", mrNo) || "");
  }, [mrNo, checkNumber]);

  function updateRow(i: number, field: keyof Row, value: string) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setRows((prev) => [...prev, emptyRow()]);
  }

  function removeRow(i: number) {
    setRows((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!mrNo.trim() || !mrDate) {
      setError("MR No and MR Date are required.");
      return;
    }
    if (mrNoError) {
      setError(mrNoError);
      return;
    }
    const liveErr = checkNumber("mr_no", mrNo);
    if (liveErr) {
      setError(liveErr);
      return;
    }
    const cleanRows = rows
      .filter((r) => r.description.trim())
      .map((r) => ({
        description: r.description.trim(),
        unit: r.unit.trim() || "Each.",
        qty: Number(r.qty) || 0,
        rate: Number(r.rate) || 0,
      }));
    if (!cleanRows.length) {
      setError("Please enter at least one particular's description.");
      return;
    }

    // Auto-detected: 1 particular = "single" (uses its own description as the
    // top heading everywhere, no extra step). 2+ particulars = "multiple" —
    // after saving we send the user to a dedicated page to type the combined
    // top heading used on Contingent / Comparative / Satisfactory.
    const mode = cleanRows.length > 1 ? "multiple" : "single";

    setSaving(true);
    try {
      const res = await fetch("/api/mr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mr_no: mrNo.trim(),
          mr_date: mrDate,
          ref_no: refNo.trim() || null,
          location: location.trim() || null,
          particular_mode: mode,
          header_description: null,
          company: companyKey,
          particulars: cleanRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (mode === "multiple") {
        router.push(`/mr/${data.record.id}/combined-description`);
      } else {
        router.push(`/mr/${data.record.id}`);
      }
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="app-shell min-h-screen">
      <div className="no-print px-4 sm:px-6 py-1.5 text-center text-xs font-semibold text-parchment" style={{ background: company.accent }}>
        Entering MR for: <span style={{ fontFamily: company.fontDisplay }}>{company.name}</span>
      </div>
      <div className="no-print bg-ink text-parchment px-4 sm:px-6 py-4 flex items-center gap-3">
        <Link href="/" className="text-parchment/70 hover:text-parchment text-sm font-semibold">← Dashboard</Link>
        <span className="w-px h-4 bg-parchment/20" />
        <span className="text-sm font-semibold">New MR Entry</span>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-8 sm:py-10">
        <div className="mb-6">
          <p className="label-eyebrow mb-1">Servinza Billing</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">Enter New MR</h1>
          <p className="text-slate text-sm mt-1">
            Fill in the MR's basic details — Satisfactory, Invoice, Quotation, Comparative, and
            Contingent will be auto-generated from this data. If you add more than one particular,
            you'll be asked for the top heading (combined description) separately after submitting.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card p-4 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-eyebrow block mb-1.5">MR No *</label>
              <input className="input-field" value={mrNo} onChange={(e) => setMrNo(sanitizeNoField(e.target.value))} placeholder="e.g. 132389 (kam az kam 6 digits)" />
              {mrNoError && <p className="text-rust text-xs font-semibold mt-1">{mrNoError}</p>}
            </div>
            <div>
              <label className="label-eyebrow block mb-1.5">MR Date *</label>
              <input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={mrDate} onChange={(e) => setMrDate(e.target.value)} />
            </div>
            <div>
              <label className="label-eyebrow block mb-1.5">Ref No (optional)</label>
              <input className="input-field" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder={`DUHS/OJHA/${company.refPrefix}/2026/S.No`} />
            </div>
            <div>
              <label className="label-eyebrow block mb-1.5">Location / Department</label>
              <input className="input-field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="PD Office, Ojha" />
            </div>
          </div>

          <div>
            <label className="label-eyebrow block mb-2">Particulars</label>

            <div className="space-y-3">
              {rows.map((row, i) => (
                <div key={i} className="border border-line rounded-lg p-3 bg-[#EFF5FC]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono text-slate">Particular #{i + 1}</span>
                    {rows.length > 1 && (
                      <button type="button" onClick={() => removeRow(i)} className="text-rust text-xs font-semibold">
                        Remove
                      </button>
                    )}
                  </div>
                  <textarea
                    className="input-field mb-2"
                    rows={2}
                    placeholder="Description"
                    value={row.description}
                    onChange={(e) => updateRow(i, "description", e.target.value)}
                  />
                  <div className="grid grid-cols-1 xs:grid-cols-3 gap-2">
                    <input
                      className="input-field"
                      placeholder="Unit (e.g. Each., Nos.)"
                      value={row.unit}
                      onChange={(e) => updateRow(i, "unit", e.target.value)}
                    />
                    <input
                      className="input-field"
                      type="number"
                      placeholder="Qty"
                      value={row.qty}
                      onChange={(e) => updateRow(i, "qty", e.target.value)}
                    />
                    <input
                      className="input-field"
                      type="number"
                      placeholder="Rate (Rs.)"
                      value={row.rate}
                      onChange={(e) => updateRow(i, "rate", e.target.value)}
                    />
                  </div>
                  <div className="text-right text-[0.7rem] font-semibold text-ink/70 mt-2">
                    Item Total: Rs. {((Number(row.qty) || 0) * (Number(row.rate) || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                  </div>
                </div>
              ))}
            </div>

            <button type="button" onClick={addRow} className="btn-secondary mt-3 text-xs">
              + Add another particular
            </button>

            <div className="text-right font-bold text-ink pt-3 mt-3 border-t border-line">
              Total: Rs. {rows
                .reduce((s, r) => s + (Number(r.qty) || 0) * (Number(r.rate) || 0), 0)
                .toLocaleString("en-PK", { minimumFractionDigits: 2 })}
            </div>
          </div>


          {error && (
            <div className="text-rust text-sm font-semibold bg-[#F1E7E1] border border-rust/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-line">
            <Link href="/" className="btn-secondary">Cancel</Link>
            <button type="submit" disabled={saving || !!mrNoError} className="btn-primary">
              {saving ? "Saving..." : "Save & Continue →"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
