"use client";

import { useEffect, useRef, useState } from "react";
import { MRRecord, STATUS_LABELS, STATUS_ORDER } from "@/lib/types";
import { todayISO, MIN_DATE } from "@/lib/date";
import { useLiveRegistry } from "@/lib/useLiveRegistry";
import { computeNextNumber } from "@/lib/numberRules";

// Same fixed competitor identities used on the MR detail page.
function competitorName(slot: 2 | 3, companyKey?: string): string {
  if (slot === 2) return "Nescon Contractor";
  return companyKey === "zims" ? "Al Habib Engineering & Contractor" : "Maaz Constructor";
}

const sanitizeNoField = (v: string) => v.replace(/[^0-9-]/g, "");
const money = (n: number) => Number(n || 0).toLocaleString("en-PK", { minimumFractionDigits: 2 });

// Compact inline editor that opens under a dashboard row — same fields as
// the full /mr/[id] page (pipeline data, rates, competitor quotes) but
// without repeating each item's full description: just "Item N" + an
// amount box, so it stays quick to scan and cheap to render.
export default function RowDetailsPanel({
  mrId,
  onSaved,
}: {
  mrId: number;
  onSaved: (record: MRRecord) => void;
}) {
  const [mr, setMr] = useState<MRRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  const [mrDate, setMrDate] = useState("");
  const [prNo, setPrNo] = useState("");
  const [poNo, setPoNo] = useState("");
  const [poDate, setPoDate] = useState("");
  const [satDate, setSatDate] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [status, setStatus] = useState("mr_received");
  const [rates, setRates] = useState<Record<number, string>>({});
  const [c2Amount, setC2Amount] = useState("");
  const [c3Amount, setC3Amount] = useState("");
  const [c2QuoteNo, setC2QuoteNo] = useState("");
  const [c3QuoteNo, setC3QuoteNo] = useState("");
  const [c2Rates, setC2Rates] = useState<Record<number, string>>({});
  const [c3Rates, setC3Rates] = useState<Record<number, string>>({});

  // Same self-healing "auto-suggested number, stays filled until the user
  // actually types in it" behaviour as the full /mr/[id] page.
  const invoiceTouched = useRef(false);
  const c2Touched = useRef(false);
  const c3Touched = useRef(false);

  const { checkNumber, loaded: registryLoaded, entries } = useLiveRegistry(mrId, mr?.company);
  const siblingValues = {
    mr_no: mr?.mr_no || "",
    pr_no: prNo,
    po_no: poNo,
    invoice_no: invoiceNo,
    quotation_no: invoiceNo,
    competitor2_quote_no: c2QuoteNo,
    competitor3_quote_no: c3QuoteNo,
  };
  const prNoError = checkNumber("pr_no", prNo, siblingValues);
  const poNoError = checkNumber("po_no", poNo, siblingValues);
  const invoiceNoError = checkNumber("invoice_no", invoiceNo, siblingValues);
  const c2QuoteNoError = checkNumber("competitor2_quote_no", c2QuoteNo, siblingValues);
  const c3QuoteNoError = checkNumber("competitor3_quote_no", c3QuoteNo, siblingValues);
  const hasLiveNumberError = !!prNoError || !!poNoError || !!invoiceNoError || !!c2QuoteNoError || !!c3QuoteNoError;

  useEffect(() => {
    let cancelled = false;
    invoiceTouched.current = false;
    c2Touched.current = false;
    c3Touched.current = false;
    setLoading(true);
    fetch(`/api/mr/${mrId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const r: MRRecord = data.record;
        setMr(r);
        setMrDate(r.mr_date ? r.mr_date.slice(0, 10) : todayISO());
        setPrNo(r.pr_no || "");
        setPoNo(r.po_no || "");
        setPoDate(r.po_date ? r.po_date.slice(0, 10) : todayISO());
        setSatDate(r.satisfactory_date ? r.satisfactory_date.slice(0, 10) : todayISO());
        setInvoiceNo(r.invoice_no || "");
        setInvoiceDate(r.invoice_date ? r.invoice_date.slice(0, 10) : todayISO());
        setStatus(r.status);
        const rateMap: Record<number, string> = {};
        (r.particulars || []).forEach((p) => { if (p.id) rateMap[p.id] = String(p.rate); });
        setRates(rateMap);
        const c2 = r.competitors?.find((c) => c.slot === 2);
        const c3 = r.competitors?.find((c) => c.slot === 3);
        setC2Amount(c2 ? String(c2.amount) : "");
        setC3Amount(c3 ? String(c3.amount) : "");
        setC2QuoteNo(c2?.quote_no || "");
        setC3QuoteNo(c3?.quote_no || "");
        const c2m: Record<number, string> = {};
        (c2?.items || []).forEach((it) => { c2m[it.particular_id] = String(it.rate); });
        setC2Rates(c2m);
        const c3m: Record<number, string> = {};
        (c3?.items || []).forEach((it) => { c3m[it.particular_id] = String(it.rate); });
        setC3Rates(c3m);
        setLoading(false);
      })
      .catch(() => { if (!cancelled) { setError("Could not load."); setLoading(false); } });
    return () => { cancelled = true; };
  }, [mrId]);

  // Same auto-suggest effect as the full /mr/[id] page: keeps Invoice No
  // and both Comparative Quotation Nos pre-filled with the next number in
  // the sequence, for as long as the user hasn't typed in them.
  useEffect(() => {
    if (!mr || !registryLoaded) return;
    if (!invoiceTouched.current && !invoiceNo) {
      const next = computeNextNumber(entries, "invoice_no", mr.company);
      if (next != null) setInvoiceNo(String(next));
    }
    if (!c2Touched.current && !c2QuoteNo) {
      const next = computeNextNumber(entries, "competitor2_quote_no", mr.company);
      if (next != null) setC2QuoteNo(String(next));
    }
    if (!c3Touched.current && !c3QuoteNo) {
      const next = computeNextNumber(entries, "competitor3_quote_no", mr.company);
      if (next != null) setC3QuoteNo(String(next));
    }
    /* eslint-disable-next-line */
  }, [mr, registryLoaded, entries, invoiceNo, c2QuoteNo, c3QuoteNo]);

  if (loading) return <div className="p-6 text-center text-slate text-sm">Loading...</div>;
  if (!mr) return <div className="p-6 text-center text-rust text-sm">{error || "MR not found."}</div>;

  const isMultiple = mr.particular_mode === "multiple";
  const total = (mr.particulars || []).reduce((s, p) => s + Number(p.qty) * Number(rates[p.id!] ?? p.rate), 0);
  const c2Total = (mr.particulars || []).reduce((s, p) => s + Number(p.qty) * Number(c2Rates[p.id!] || 0), 0);
  const c3Total = (mr.particulars || []).reduce((s, p) => s + Number(p.qty) * Number(c3Rates[p.id!] || 0), 0);

  async function handleSave() {
    if (!mr) return;
    if (hasLiveNumberError) {
      setError(prNoError || poNoError || invoiceNoError || c2QuoteNoError || c3QuoteNoError || "");
      return;
    }
    setSaving(true);
    setError("");
    setSavedFlash(false);

    const particulars = (mr.particulars || []).map((p) => ({
      id: p.id, description: p.description, unit: p.unit, qty: p.qty,
      rate: Number(rates[p.id!]) || 0,
    }));
    const buildItems = (m: Record<number, string>) =>
      (mr.particulars || [])
        .filter((p) => p.id && m[p.id] !== undefined && m[p.id] !== "")
        .map((p) => ({ particular_id: p.id!, rate: Number(m[p.id!]) || 0 }));

    const competitors: any[] = [];
    const c2Items = isMultiple ? buildItems(c2Rates) : [];
    if ((isMultiple && c2Items.length > 0) || (!isMultiple && Number(c2Amount) > 0)) {
      competitors.push({ vendor_name: competitorName(2, mr.company), amount: Number(c2Amount) || 0, slot: 2, quote_no: c2QuoteNo || null, items: c2Items });
    }
    const c3Items = isMultiple ? buildItems(c3Rates) : [];
    if ((isMultiple && c3Items.length > 0) || (!isMultiple && Number(c3Amount) > 0)) {
      competitors.push({ vendor_name: competitorName(3, mr.company), amount: Number(c3Amount) || 0, slot: 3, quote_no: c3QuoteNo || null, items: c3Items });
    }

    try {
      const res = await fetch(`/api/mr/${mrId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mr_date: mrDate || null,
          pr_no: prNo || null, po_no: poNo || null, po_date: poDate || null,
          satisfactory_date: satDate || null, invoice_no: invoiceNo || null,
          invoice_date: invoiceDate || null, quotation_no: invoiceNo || null,
          status, particulars, competitors,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Save fail ho gaya.");
      } else {
        setSavedFlash(true);
        setTimeout(() => setSavedFlash(false), 2000);
        onSaved(data.record);
        setMr((prev) => (prev ? { ...prev, ...data.record } : prev));
      }
    } catch (err: any) {
      setError(err?.message || "Save failed — please check your connection.");
    }
    setSaving(false);
  }

  return (
    <div className="p-4 sm:p-5 bg-[#F8FAFD] space-y-4" onClick={(e) => e.stopPropagation()}>
      {/* Pipeline details */}
      <div className="card p-4">
        <p className="label-eyebrow mb-3">Pipeline Details</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="MR Date"><input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={mrDate} onChange={(e) => setMrDate(e.target.value)} /></Field>
          <Field label="PR No">
            <input className="input-field" value={prNo} onChange={(e) => setPrNo(sanitizeNoField(e.target.value))} />
            {prNoError && <p className="text-rust text-[0.68rem] font-semibold mt-1">{prNoError}</p>}
          </Field>
          <Field label="PO No">
            <input className="input-field" value={poNo} onChange={(e) => setPoNo(sanitizeNoField(e.target.value))} />
            {poNoError && <p className="text-rust text-[0.68rem] font-semibold mt-1">{poNoError}</p>}
          </Field>
          <Field label="PO Date"><input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={poDate} onChange={(e) => setPoDate(e.target.value)} /></Field>
          <Field label="Satisfactory Date"><input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={satDate} onChange={(e) => setSatDate(e.target.value)} /></Field>
          <Field label="Invoice No">
            <input className="input-field" value={invoiceNo} onChange={(e) => { invoiceTouched.current = true; setInvoiceNo(e.target.value); }} />
            {invoiceNoError && <p className="text-rust text-[0.68rem] font-semibold mt-1">{invoiceNoError}</p>}
            {!invoiceNoError && <p className="text-[0.65rem] text-slate/50 mt-1">Auto-suggested — you can change/clear it if needed.</p>}
          </Field>
          <Field label="Invoice Date"><input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} /></Field>
          <Field label="Status">
            <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </Field>
        </div>
      </div>

      {/* Our rates */}
      <div className="card p-4">
        <p className="label-eyebrow mb-3">Rates (Ours)</p>
        <div className="flex flex-wrap gap-3">
          {(mr.particulars || []).map((p, idx) => (
            <div key={p.id} className="flex items-center gap-2 border border-line rounded-md px-2.5 py-1.5 bg-white">
              <span className="text-[0.68rem] font-bold text-brass bg-[#E4F0F8] rounded px-1.5 py-0.5">Item {idx + 1}</span>
              <input className="input-field w-24 !py-1" type="number" placeholder="Rate" value={rates[p.id!] ?? ""}
                onChange={(e) => setRates((prev) => ({ ...prev, [p.id!]: e.target.value }))} />
            </div>
          ))}
        </div>
        <div className="text-right font-bold text-ink text-sm pt-2 mt-2 border-t border-line">Total: Rs. {money(total)}</div>
      </div>

      {/* Competitor quotes */}
      <div className="card p-4">
        <p className="label-eyebrow mb-3">Competitor Quotations (Comparative)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CompetitorBlock
            title={`Quotation II — ${competitorName(2, mr.company)}`}
            quoteNo={c2QuoteNo} onQuoteNo={(v) => { c2Touched.current = true; setC2QuoteNo(v); }}
            quoteNoError={c2QuoteNoError}
            isMultiple={isMultiple}
            particulars={mr.particulars || []}
            ownRates={rates} theirRates={c2Rates} onTheirRate={(pid, v) => setC2Rates((p) => ({ ...p, [pid]: v }))}
            amount={c2Amount} onAmount={setC2Amount}
            ownTotal={total} theirTotal={c2Total}
          />
          <CompetitorBlock
            title={`Quotation III — ${competitorName(3, mr.company)}`}
            quoteNo={c3QuoteNo} onQuoteNo={(v) => { c3Touched.current = true; setC3QuoteNo(v); }}
            quoteNoError={c3QuoteNoError}
            isMultiple={isMultiple}
            particulars={mr.particulars || []}
            ownRates={rates} theirRates={c3Rates} onTheirRate={(pid, v) => setC3Rates((p) => ({ ...p, [pid]: v }))}
            amount={c3Amount} onAmount={setC3Amount}
            ownTotal={total} theirTotal={c3Total}
          />
        </div>
      </div>

      {error && <div className="text-rust text-sm font-semibold bg-[#F1E7E1] border border-rust/30 rounded-md px-3 py-2">{error}</div>}
      {savedFlash && !error && <div className="text-moss text-sm font-semibold bg-[#E7EFE7] border border-moss/30 rounded-md px-3 py-2">Saved ✓</div>}

      <button onClick={handleSave} disabled={saving || hasLiveNumberError} className="btn-primary w-full sm:w-auto">
        {saving ? "Saving..." : "Save"}
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[0.7rem] font-semibold text-slate block mb-1">{label}</label>
      {children}
    </div>
  );
}

function CompetitorBlock({
  title, quoteNo, onQuoteNo, quoteNoError, isMultiple, particulars, ownRates, theirRates, onTheirRate,
  amount, onAmount, ownTotal, theirTotal,
}: {
  title: string;
  quoteNo: string;
  onQuoteNo: (v: string) => void;
  quoteNoError?: string | null;
  isMultiple: boolean;
  particulars: { id?: number; qty: number }[];
  ownRates: Record<number, string>;
  theirRates: Record<number, string>;
  onTheirRate: (pid: number, v: string) => void;
  amount: string;
  onAmount: (v: string) => void;
  ownTotal: number;
  theirTotal: number;
}) {
  return (
    <div className="space-y-2">
      <span className="text-xs font-semibold text-slate block">{title}</span>
      <Field label="Quotation No">
        <input className="input-field" value={quoteNo} onChange={(e) => onQuoteNo(e.target.value)} />
        {quoteNoError && <p className="text-rust text-[0.68rem] font-semibold mt-1">{quoteNoError}</p>}
        {!quoteNoError && <p className="text-[0.65rem] text-slate/50 mt-1">Auto-suggested — you can change/clear it if needed.</p>}
      </Field>
      {isMultiple ? (
        <>
          <div className="flex flex-wrap gap-2">
            {particulars.map((p, idx) => (
              <div key={p.id} className="flex items-center gap-1.5 border border-line rounded-md px-2 py-1 bg-white">
                <span className="text-[0.62rem] font-bold text-brass bg-[#E4F0F8] rounded px-1.5 py-0.5">Item {idx + 1}</span>
                <input className="input-field w-20 !py-1" type="number" placeholder="Rate" value={theirRates[p.id!] ?? ""}
                  onChange={(e) => onTheirRate(p.id!, e.target.value)} />
              </div>
            ))}
          </div>
          <div className="text-right text-[0.72rem] space-y-0.5 pt-1">
            <div className="text-slate/70">Our Total: Rs. {money(ownTotal)}</div>
            <div className="font-bold text-ink">Their Total: Rs. {money(theirTotal)}</div>
          </div>
        </>
      ) : (
        <div>
          <p className="text-[0.68rem] text-slate/60 mb-1">Our Total: Rs. {money(ownTotal)}</p>
          <input className="input-field" type="number" placeholder="Amount" value={amount} onChange={(e) => onAmount(e.target.value)} />
        </div>
      )}
    </div>
  );
}
