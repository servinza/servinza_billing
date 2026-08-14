"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { MRRecord, STATUS_LABELS, STATUS_ORDER } from "@/lib/types";
import { useLiveRegistry } from "@/lib/useLiveRegistry";
import { computeNextNumber } from "@/lib/numberRules";
import { todayISO, MIN_DATE } from "@/lib/date";
import { getDocList } from "@/lib/docList";

// Fixed identities for the two comparative quotations (matches the reference
// Nescon / Maaz sheets — these are always the same two companies, so we
// don't ask the user to type a vendor name, just the amount). Slot III
// differs per company: Servin2 pairs with "Maaz Constructor", Servin
// Associates pairs with "Al Habib Engineering & Contractor" (its own
// comparative-quote print format).
function competitorName(slot: 2 | 3, companyKey?: string): string {
  if (slot === 2) return "Nescon Contractor";
  return companyKey === "zims" ? "Al Habib Engineering & Contractor" : "Maaz Constructor";
}

// PR No / PO No / MR No are reference numbers only — digits, plus a dash so
// e.g. two POs against one MR can be told apart (front/back one, "123-1" /
// "123-2"). Strips anything else as the user types.
const sanitizeNoField = (v: string) => v.replace(/[^0-9-]/g, "");

export default function MRDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [mr, setMr] = useState<MRRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  // editable pipeline fields
  const [prNo, setPrNo] = useState("");
  const [poNo, setPoNo] = useState("");
  const [poDate, setPoDate] = useState("");
  const [satDate, setSatDate] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [quotationNo, setQuotationNo] = useState("");
  const [status, setStatus] = useState("mr_received");
  const [rates, setRates] = useState<Record<number, string>>({});
  const [competitor2Amount, setCompetitor2Amount] = useState("");
  const [competitor3Amount, setCompetitor3Amount] = useState("");
  const [competitor2QuoteNo, setCompetitor2QuoteNo] = useState("");
  const [competitor3QuoteNo, setCompetitor3QuoteNo] = useState("");
  const [competitor2Rates, setCompetitor2Rates] = useState<Record<number, string>>({});
  const [competitor3Rates, setCompetitor3Rates] = useState<Record<number, string>>({});

  // These three fields get an auto-suggested number (see effect below).
  // We track whether the USER has ever typed in them (touched=true) —
  // as long as they haven't, the suggestion is kept filled in no matter
  // how many times the record/registry reloads in the background, so it
  // can never silently blink back to empty. Once the user types/clears
  // it themselves, it's left alone for good (so old records can still be
  // backfilled with their real number, including 0 or blank).
  const invoiceTouched = useRef(false);
  const c2Touched = useRef(false);
  const c3Touched = useRef(false);

  const currentMrId = id ? Number(id) : null;
  const { checkNumber, loaded: registryLoaded, entries } = useLiveRegistry(currentMrId, mr?.company);
  const siblingValues = {
    mr_no: mr?.mr_no || "",
    pr_no: prNo,
    po_no: poNo,
    invoice_no: invoiceNo,
    quotation_no: quotationNo,
    competitor2_quote_no: competitor2QuoteNo,
    competitor3_quote_no: competitor3QuoteNo,
  };
  const prNoError = checkNumber("pr_no", prNo, siblingValues);
  const poNoError = checkNumber("po_no", poNo, siblingValues);
  const invoiceNoError = checkNumber("invoice_no", invoiceNo, siblingValues);
  const quotationNoError = checkNumber("quotation_no", quotationNo, siblingValues);
  const competitor2QuoteNoError = checkNumber("competitor2_quote_no", competitor2QuoteNo, siblingValues);
  const competitor3QuoteNoError = checkNumber("competitor3_quote_no", competitor3QuoteNo, siblingValues);
  const hasLiveNumberError =
    !!prNoError || !!poNoError || !!invoiceNoError || !!quotationNoError ||
    !!competitor2QuoteNoError || !!competitor3QuoteNoError;

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/mr/${id}`, { cache: "no-store" });
    const data = await res.json();
    if (res.ok) {
      const r: MRRecord = data.record;
      setMr(r);
      setPrNo(r.pr_no || "");
      setPoNo(r.po_no || "");
      setPoDate(r.po_date ? r.po_date.slice(0, 10) : todayISO());
      setSatDate(r.satisfactory_date ? r.satisfactory_date.slice(0, 10) : todayISO());
      setInvoiceNo(r.invoice_no || "");
      setInvoiceDate(r.invoice_date ? r.invoice_date.slice(0, 10) : todayISO());
      // Quotation No no longer has its own field — it always mirrors
      // Invoice No, even for older records where they used to differ.
      setQuotationNo(r.invoice_no || "");
      setStatus(r.status);
      const rateMap: Record<number, string> = {};
      (r.particulars || []).forEach((p) => { if (p.id) rateMap[p.id] = String(p.rate); });
      setRates(rateMap);
      const c2 = r.competitors?.find((c) => c.slot === 2);
      const c3 = r.competitors?.find((c) => c.slot === 3);
      setCompetitor2Amount(c2 ? String(c2.amount) : "");
      setCompetitor3Amount(c3 ? String(c3.amount) : "");
      setCompetitor2QuoteNo(c2?.quote_no || "");
      setCompetitor3QuoteNo(c3?.quote_no || "");
      const c2RateMap: Record<number, string> = {};
      (c2?.items || []).forEach((it) => { c2RateMap[it.particular_id] = String(it.rate); });
      setCompetitor2Rates(c2RateMap);
      const c3RateMap: Record<number, string> = {};
      (c3?.items || []).forEach((it) => { c3RateMap[it.particular_id] = String(it.rate); });
      setCompetitor3Rates(c3RateMap);
    } else {
      setSaveError(data.error || "MR could not be loaded.");
    }
    setLoading(false);
  }

  useEffect(() => {
    invoiceTouched.current = false;
    c2Touched.current = false;
    c3Touched.current = false;
    load();
    /* eslint-disable-next-line */
  }, [id]);

  // Keeps the suggested number filled in for as long as the user hasn't
  // deliberately touched the field — self-healing, so it can never end up
  // silently blank from a background reload/re-render race. Once the user
  // types (or clears it) themselves, `*Touched` becomes true and this
  // effect leaves that field alone from then on.
  useEffect(() => {
    if (!mr || !registryLoaded) return;

    if (!invoiceTouched.current && !invoiceNo) {
      const next = computeNextNumber(entries, "invoice_no", mr.company);
      if (next != null) {
        setInvoiceNo(String(next));
        setQuotationNo(String(next));
      }
    }
    if (!c2Touched.current && !competitor2QuoteNo) {
      const next = computeNextNumber(entries, "competitor2_quote_no", mr.company);
      if (next != null) setCompetitor2QuoteNo(String(next));
    }
    if (!c3Touched.current && !competitor3QuoteNo) {
      const next = computeNextNumber(entries, "competitor3_quote_no", mr.company);
      if (next != null) setCompetitor3QuoteNo(String(next));
    }
    /* eslint-disable-next-line */
  }, [mr, registryLoaded, entries, invoiceNo, competitor2QuoteNo, competitor3QuoteNo]);

  async function handleSave() {
    if (!mr) return;
    if (hasLiveNumberError) {
      setSaveError(
        prNoError || poNoError || invoiceNoError || quotationNoError ||
        competitor2QuoteNoError || competitor3QuoteNoError || ""
      );
      return;
    }
    setSaving(true);
    setSaveError("");
    setSavedFlash(false);

    const particulars = (mr.particulars || []).map((p) => ({
      id: p.id, description: p.description, unit: p.unit, qty: p.qty,
      rate: Number(rates[p.id!]) || 0,
    }));
    const isMultiple = mr.particular_mode === "multiple";
    const buildItems = (rateMap: Record<number, string>) =>
      (mr.particulars || [])
        .filter((p) => p.id && rateMap[p.id] !== undefined && rateMap[p.id] !== "")
        .map((p) => ({ particular_id: p.id!, rate: Number(rateMap[p.id!]) || 0 }));

    const competitors = [];
    const c2Items = isMultiple ? buildItems(competitor2Rates) : [];
    if ((isMultiple && c2Items.length > 0) || (!isMultiple && Number(competitor2Amount) > 0)) {
      competitors.push({
        vendor_name: competitorName(2, mr.company), amount: Number(competitor2Amount) || 0, slot: 2,
        quote_no: competitor2QuoteNo || null, items: c2Items,
      });
    }
    const c3Items = isMultiple ? buildItems(competitor3Rates) : [];
    if ((isMultiple && c3Items.length > 0) || (!isMultiple && Number(competitor3Amount) > 0)) {
      competitors.push({
        vendor_name: competitorName(3, mr.company), amount: Number(competitor3Amount) || 0, slot: 3,
        quote_no: competitor3QuoteNo || null, items: c3Items,
      });
    }

    try {
      const res = await fetch(`/api/mr/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pr_no: prNo || null, po_no: poNo || null, po_date: poDate || null,
          satisfactory_date: satDate || null, invoice_no: invoiceNo || null,
          invoice_date: invoiceDate || null, quotation_no: quotationNo || null,
          status, particulars, competitors,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Save failed — please try again.");
      } else {
        setSavedFlash(true);
        setTimeout(() => setSavedFlash(false), 2500);
      }
    } catch (err: any) {
      setSaveError(err?.message || "Save failed — please check your internet/connection.");
    }
    await load();
    setSaving(false);
  }

  async function deleteRecord() {
    if (!confirm("Delete this MR record? This action cannot be undone.")) return;
    await fetch(`/api/mr/${id}`, { method: "DELETE" });
    router.push("/");
  }

  if (loading) return <div className="p-10 text-center text-slate">Loading...</div>;
  if (!mr) return <div className="p-10 text-center text-slate">MR not found.</div>;

  const total = (mr.particulars || []).reduce(
    (s, p) => s + Number(p.qty) * Number(rates[p.id!] ?? p.rate), 0
  );
  const competitor2Total = (mr.particulars || []).reduce(
    (s, p) => s + Number(p.qty) * Number(competitor2Rates[p.id!] || 0), 0
  );
  const competitor3Total = (mr.particulars || []).reduce(
    (s, p) => s + Number(p.qty) * Number(competitor3Rates[p.id!] || 0), 0
  );

  const docs = getDocList(id, mr);

  return (
    <div className="app-shell min-h-screen">
      <div className="no-print bg-ink text-parchment px-4 sm:px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-parchment/70 hover:text-parchment text-sm font-semibold">← Dashboard</Link>
          <span className="w-px h-4 bg-parchment/20" />
          <span className="text-sm font-semibold">MR# {mr.mr_no}</span>
        </div>
        <button onClick={deleteRecord} className="text-rust/90 hover:text-rust text-xs font-semibold">Delete Record</button>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Left: pipeline data entry */}
        <div className="lg:col-span-2 space-y-5">
          <div className="card p-4 sm:p-5">
            <p className="label-eyebrow mb-3">Pipeline Details (manual entry)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">PR No</label>
                <input className="input-field" value={prNo} onChange={(e) => setPrNo(sanitizeNoField(e.target.value))} placeholder="kam az kam 5 digits" />
                {prNoError && <p className="text-rust text-[0.7rem] font-semibold mt-1">{prNoError}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">PO No</label>
                <input className="input-field" value={poNo} onChange={(e) => setPoNo(sanitizeNoField(e.target.value))} placeholder="kam az kam 6 digits" />
                {poNoError && <p className="text-rust text-[0.7rem] font-semibold mt-1">{poNoError}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">PO Date</label>
                <input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={poDate} onChange={(e) => setPoDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">Satisfactory Date</label>
                <input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={satDate} onChange={(e) => setSatDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">Invoice No</label>
                <input
                  className="input-field"
                  placeholder="e.g. 851"
                  value={invoiceNo}
                  onChange={(e) => {
                    invoiceTouched.current = true;
                    // Quotation No is always kept identical to Invoice No —
                    // there's no separate field for it anymore.
                    setInvoiceNo(e.target.value);
                    setQuotationNo(e.target.value);
                  }}
                />
                {invoiceNoError && <p className="text-rust text-[0.7rem] font-semibold mt-1">{invoiceNoError}</p>}
                {!invoiceNoError && (
                  <p className="text-[0.68rem] text-slate/50 mt-1">Auto-suggested — you can change/clear it if needed.</p>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">Invoice Date</label>
                <input type="date" min={MIN_DATE} max={todayISO()} className="input-field" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate block mb-1">Status</label>
                <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="card p-4 sm:p-5">
            <p className="label-eyebrow mb-3">Rates (per particular)</p>
            <div className="space-y-3">
              {(mr.particulars || []).map((p, idx) => (
                <div key={p.id} className="text-sm pb-3 border-b-2 border-[#B9C8DE] last:border-b-0">
                  <span className="inline-block text-[0.68rem] font-bold text-brass bg-[#E4F0F8] rounded px-1.5 py-0.5 mb-1.5">
                    Item {idx + 1}
                  </span>
                  <p className="text-ink/85 leading-relaxed break-words mb-2">{p.description}</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate text-xs whitespace-nowrap">{p.qty} {p.unit} ×</span>
                    <input
                      className="input-field w-28"
                      type="number"
                      value={rates[p.id!] ?? ""}
                      onChange={(e) => setRates((prev) => ({ ...prev, [p.id!]: e.target.value }))}
                      placeholder="Rate"
                    />
                  </div>
                  <div className="text-right text-[0.7rem] font-semibold text-ink/70 mt-1">
                    Item Total: Rs. {(Number(p.qty) * Number(rates[p.id!] || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                  </div>
                </div>
              ))}
              <div className="text-right font-bold text-ink pt-2 border-t border-line">
                Total: Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          <div className="card p-4 sm:p-5">
            <p className="label-eyebrow mb-3">Competitor Quotations (for Comparative)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate block">
                  Quotation II — {competitorName(2, mr.company)}
                </span>
                <div>
                  <label className="text-[0.7rem] text-slate/70 block mb-1">Quotation No</label>
                  <input className="input-field" placeholder="Quotation No" value={competitor2QuoteNo}
                    onChange={(e) => { c2Touched.current = true; setCompetitor2QuoteNo(e.target.value); }} />
                  {competitor2QuoteNoError && <p className="text-rust text-[0.7rem] font-semibold mt-1">{competitor2QuoteNoError}</p>}
                  {!competitor2QuoteNoError && (
                    <p className="text-[0.68rem] text-slate/50 mt-1">Auto-suggested — you can change/clear it if needed.</p>
                  )}
                </div>
                {mr.particular_mode === "multiple" ? (
                  <div className="space-y-0 pt-1">
                    <label className="text-[0.7rem] text-slate/70 block mb-1.5">Har description ka rate (Quotation II)</label>
                    {(mr.particulars || []).map((p, idx) => (
                      <div key={p.id} className="text-xs pb-2.5 mb-2.5 border-b-2 border-[#B9C8DE] last:border-b-0 last:mb-0 last:pb-0">
                        <span className="inline-block text-[0.62rem] font-bold text-brass bg-[#E4F0F8] rounded px-1.5 py-0.5 mb-1">
                          Item {idx + 1}
                        </span>
                        <p className="text-ink/75 leading-relaxed break-words mb-1.5">{p.description}</p>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[0.65rem] text-slate/60 whitespace-nowrap">
                            Ours: {rates[p.id!] ? `Rs. ${Number(rates[p.id!]).toLocaleString("en-PK")}` : "—"}
                          </span>
                          <input
                            className="input-field w-24"
                            type="number"
                            placeholder="Rate"
                            value={competitor2Rates[p.id!] ?? ""}
                            onChange={(e) => setCompetitor2Rates((prev) => ({ ...prev, [p.id!]: e.target.value }))}
                          />
                        </div>
                        <div className="text-right text-[0.65rem] mt-1 space-y-0.5">
                          <div className="text-slate/60 font-medium">
                            Our Total: Rs. {(Number(p.qty) * Number(rates[p.id!] || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                          </div>
                          <div className="font-semibold text-ink/70">
                            Their Total: Rs. {(Number(p.qty) * Number(competitor2Rates[p.id!] || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    ))}
                    <div className="text-right text-xs pt-1 space-y-0.5">
                      <div className="text-slate/70">
                        Hamara Total: Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                      </div>
                      <div className="font-bold text-ink">
                        Their Total: Rs. {competitor2Total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-[0.7rem] text-slate/70 block mb-1">Iske quote ka amount</label>
                    <p className="text-[0.68rem] text-slate/60 mb-1">
                      Hamara total: Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                    </p>
                    <input className="input-field" type="number" placeholder="Amount" value={competitor2Amount}
                      onChange={(e) => setCompetitor2Amount(e.target.value)} />
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate block">
                  Quotation III — {competitorName(3, mr.company)}
                </span>
                <div>
                  <label className="text-[0.7rem] text-slate/70 block mb-1">Quotation No</label>
                  <input className="input-field" placeholder="Quotation No" value={competitor3QuoteNo}
                    onChange={(e) => { c3Touched.current = true; setCompetitor3QuoteNo(e.target.value); }} />
                  {competitor3QuoteNoError && <p className="text-rust text-[0.7rem] font-semibold mt-1">{competitor3QuoteNoError}</p>}
                  {!competitor3QuoteNoError && (
                    <p className="text-[0.68rem] text-slate/50 mt-1">Auto-suggested — you can change/clear it if needed.</p>
                  )}
                </div>
                {mr.particular_mode === "multiple" ? (
                  <div className="space-y-0 pt-1">
                    <label className="text-[0.7rem] text-slate/70 block mb-1.5">Har description ka rate (Quotation III)</label>
                    {(mr.particulars || []).map((p, idx) => (
                      <div key={p.id} className="text-xs pb-2.5 mb-2.5 border-b-2 border-[#B9C8DE] last:border-b-0 last:mb-0 last:pb-0">
                        <span className="inline-block text-[0.62rem] font-bold text-brass bg-[#E4F0F8] rounded px-1.5 py-0.5 mb-1">
                          Item {idx + 1}
                        </span>
                        <p className="text-ink/75 leading-relaxed break-words mb-1.5">{p.description}</p>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[0.65rem] text-slate/60 whitespace-nowrap">
                            Ours: {rates[p.id!] ? `Rs. ${Number(rates[p.id!]).toLocaleString("en-PK")}` : "—"}
                          </span>
                          <input
                            className="input-field w-24"
                            type="number"
                            placeholder="Rate"
                            value={competitor3Rates[p.id!] ?? ""}
                            onChange={(e) => setCompetitor3Rates((prev) => ({ ...prev, [p.id!]: e.target.value }))}
                          />
                        </div>
                        <div className="text-right text-[0.65rem] mt-1 space-y-0.5">
                          <div className="text-slate/60 font-medium">
                            Our Total: Rs. {(Number(p.qty) * Number(rates[p.id!] || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                          </div>
                          <div className="font-semibold text-ink/70">
                            Their Total: Rs. {(Number(p.qty) * Number(competitor3Rates[p.id!] || 0)).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    ))}
                    <div className="text-right text-xs pt-1 space-y-0.5">
                      <div className="text-slate/70">
                        Hamara Total: Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                      </div>
                      <div className="font-bold text-ink">
                        Their Total: Rs. {competitor3Total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-[0.7rem] text-slate/70 block mb-1">Iske quote ka amount</label>
                    <p className="text-[0.68rem] text-slate/60 mb-1">
                      Hamara total: Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                    </p>
                    <input className="input-field" type="number" placeholder="Amount" value={competitor3Amount}
                      onChange={(e) => setCompetitor3Amount(e.target.value)} />
                  </div>
                )}
              </div>
            </div>
          </div>

          {saveError && (
            <div className="text-rust text-sm font-semibold bg-[#F1E7E1] border border-rust/30 rounded-md px-3 py-2">
              {saveError}
            </div>
          )}
          {savedFlash && !saveError && (
            <div className="text-moss text-sm font-semibold bg-[#E7EFE7] border border-moss/30 rounded-md px-3 py-2">
              Saved ✓
            </div>
          )}

          <button onClick={handleSave} disabled={saving || hasLiveNumberError} className="btn-primary w-full">
            {saving ? "Saving..." : "Save Pipeline Data"}
          </button>
        </div>

        {/* Right: MR summary + document links */}
        <div className="space-y-5">
          <div className="card p-4 sm:p-5">
            <p className="label-eyebrow mb-2">MR Summary</p>
            <div className="text-sm space-y-1 text-ink/85">
              <div><b>MR No:</b> {mr.mr_no}</div>
              <div><b>Date:</b> {mr.mr_date?.slice(0, 10)}</div>
              <div><b>Mode:</b> {mr.particular_mode}</div>
              {mr.ref_no && <div><b>Ref:</b> {mr.ref_no}</div>}
              {mr.location && <div><b>Location:</b> {mr.location}</div>}
            </div>
            {mr.particular_mode === "multiple" && (
              <div className="mt-3 pt-3 border-t border-line">
                <p className="label-eyebrow !text-slate/70 !text-[0.65rem] mb-1.5">Combined Description</p>
                {mr.header_description ? (
                  <p className="text-sm text-ink/85 leading-relaxed whitespace-pre-wrap break-words">
                    {mr.header_description}
                  </p>
                ) : (
                  <p className="text-sm text-rust font-medium">Missing</p>
                )}
              </div>
            )}
            <Link
              href={`/mr/${id}/edit`}
              className="mt-3 flex items-center justify-between bg-[#EFF5FC] hover:bg-[#E3ECF7] border border-line rounded-md px-3 py-2 text-sm font-semibold text-ink transition"
            >
              Edit description / date / location / qty / unit
              <span className="text-brass">→</span>
            </Link>
            {mr.particular_mode === "multiple" && !mr.header_description && (
              <Link
                href={`/mr/${id}/combined-description`}
                className="mt-3 flex items-center justify-between bg-[#F1E7E1] hover:bg-[#EBDAD1] border border-rust/30 rounded-md px-3 py-2 text-sm font-semibold text-rust transition"
              >
                Add combined description
                <span>→</span>
              </Link>
            )}
          </div>

          <div className="card p-4 sm:p-5">
            <p className="label-eyebrow mb-3">Generate Documents</p>
            <div className="space-y-2">
              {docs.map((d) => (
                <Link
                  key={d.key}
                  href={d.href}
                  target="_blank"
                  className="flex items-center justify-between bg-[#EFF5FC] hover:bg-[#E3ECF7] border border-line rounded-md px-3 py-2 text-sm font-semibold transition"
                >
                  {d.label}
                  <span className="text-brass">→</span>
                </Link>
              ))}
            </div>
          </div>

          <a href={`/api/export?ids=${id}`} className="btn-secondary w-full block text-center">
            ⬇ Export This MR (Excel)
          </a>
        </div>
      </div>
    </div>
  );
}
