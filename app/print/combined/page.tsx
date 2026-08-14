"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MRRecord } from "@/lib/types";
import { getCompany } from "@/lib/companies";
import BillDocument from "@/components/BillDocument";
import ComparativeDoc from "@/components/docs/ComparativeDoc";
import ContingentDoc from "@/components/docs/ContingentDoc";
import SatisfactoryDoc from "@/components/docs/SatisfactoryDoc";
import ComparativeQuoteDoc from "@/components/docs/ComparativeQuoteDoc";
import { DocKey } from "@/lib/docList";

interface Item {
  mrId: number;
  key: DocKey;
}

// "items" query param format: comma-separated "mrId:key" pairs, e.g.
// "12:invoice,12:comparative,7:contingent" — order in the string is the
// print order. Built by the dashboard's print picker (components/PrintMenu).
function parseItems(raw: string | null): Item[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((chunk) => {
      const [mrIdStr, key] = chunk.split(":");
      const mrId = Number(mrIdStr);
      if (!mrId || !key) return null;
      return { mrId, key: key as DocKey };
    })
    .filter((x): x is Item => x !== null);
}

function renderDoc(item: Item, mr: MRRecord) {
  const company = getCompany(mr.company);
  switch (item.key) {
    case "satisfactory":
      return <SatisfactoryDoc mr={mr} company={company} />;
    case "invoice":
      return <BillDocument mr={mr} company={company} kind="invoice" />;
    case "quotation":
      return <BillDocument mr={mr} company={company} kind="quotation" />;
    case "comparative":
      return <ComparativeDoc mr={mr} company={company} />;
    case "quote2":
      return <ComparativeQuoteDoc mr={mr} company={company} slotNum={2} />;
    case "quote3":
      return <ComparativeQuoteDoc mr={mr} company={company} slotNum={3} />;
    case "contingent":
      return <ContingentDoc mr={mr} company={company} />;
    default:
      return null;
  }
}

export default function CombinedPrintPage() {
  return (
    <Suspense fallback={<div className="app-shell p-10 text-center text-slate text-sm">Loading...</div>}>
      <CombinedPrintInner />
    </Suspense>
  );
}

function CombinedPrintInner() {
  const searchParams = useSearchParams();
  const items = useMemo(() => parseItems(searchParams.get("items")), [searchParams]);
  const uniqueIds = useMemo(() => Array.from(new Set(items.map((i) => i.mrId))), [items]);

  const [records, setRecords] = useState<Record<number, MRRecord>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [autoPrinted, setAutoPrinted] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  // Same fix as the dashboard's "Print Selected" picker: fetch each MR's
  // record with a small concurrency cap (instead of firing one request per
  // MR all at once — with 15-20+ MRs that was overwhelming the server) and
  // parse the response safely so a stray non-JSON error page can't silently
  // leave a record missing. Previously a single failed/incomplete fetch in
  // the batch meant `records[id]` for that MR never got filled in — no
  // error was shown, loading had already finished, so the Print button's
  // `disabled={!allLoaded}` just stayed disabled forever with no way out.
  async function fetchMr(id: number) {
    const res = await fetch(`/api/mr/${id}`, { cache: "no-store" });
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`MR ${id} could not be loaded (server returned an unexpected response, status ${res.status}).`);
    }
    if (!res.ok) throw new Error(json?.error || `MR ${id} could not be loaded (status ${res.status}).`);
    return json;
  }

  useEffect(() => {
    if (uniqueIds.length === 0) {
      setLoading(false);
      setError("No page was selected.");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");

    async function loadAll() {
      const map: Record<number, MRRecord> = {};
      const limit = 5;
      let next = 0;
      let firstError: string | null = null;

      async function worker() {
        while (next < uniqueIds.length) {
          const i = next++;
          const id = uniqueIds[i];
          try {
            const res = await fetchMr(id);
            if (res?.record) map[id] = res.record;
          } catch (err: any) {
            if (!firstError) firstError = err?.message || `MR ${id} could not be loaded.`;
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(limit, uniqueIds.length) }, worker));
      if (cancelled) return;
      setRecords(map);
      if (firstError) setError(firstError);
      setLoading(false);
    }

    loadAll();
    return () => {
      cancelled = true;
    };
    /* eslint-disable-next-line */
  }, [uniqueIds.join(","), retryTick]);

  // Ready-to-print page — once every record has actually loaded, fire the
  // browser's print dialog on its own so picking pages + hitting "Print" in
  // the dropdown is enough; the manual button below still works if the
  // popup/print dialog gets blocked or dismissed.
  const allLoaded = !loading && !error && uniqueIds.every((id) => records[id]);
  useEffect(() => {
    if (!allLoaded || autoPrinted) return;
    setAutoPrinted(true);
    let cancelled = false;

    async function waitUntilReady() {
      try {
        // @ts-ignore — document.fonts exists in all real browsers
        if (document.fonts?.ready) await document.fonts.ready;
      } catch {}
      const imgs = Array.from(document.images);
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
              })
        )
      );
      // One extra frame so the browser has actually painted the final layout.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!cancelled) window.print();
    }

    waitUntilReady();
    return () => {
      cancelled = true;
    };
  }, [allLoaded, autoPrinted]);

  return (
    <div className="app-shell">
      <div className="no-print sticky top-0 z-10 bg-ink/95 backdrop-blur text-parchment px-5 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-parchment/70 hover:text-parchment text-sm font-semibold">
            ← Dashboard
          </Link>
          <span className="w-px h-4 bg-parchment/20" />
          <span className="text-sm font-semibold">
            Combined Print {uniqueIds.length > 1 ? `(${uniqueIds.length} MRs)` : ""} — {items.length} page{items.length === 1 ? "" : "s"}
          </span>
        </div>
        <button
          onClick={() => window.print()}
          disabled={!allLoaded}
          className="bg-brass text-ink font-bold text-sm px-4 py-1.5 rounded-md hover:brightness-110 transition disabled:opacity-50"
        >
          🖨️ Print / Save as PDF
        </button>
      </div>

      <div className="py-8 px-4">
        {loading && <div className="p-10 text-center text-slate text-sm">Loading...</div>}
        {!loading && error && (
          <div className="p-10 text-center text-rust text-sm font-semibold">
            {error}
            <div className="mt-3">
              <button
                onClick={() => setRetryTick((t) => t + 1)}
                className="no-print bg-brass text-ink font-bold text-xs px-3 py-1.5 rounded-md hover:brightness-110 transition"
              >
                Try again
              </button>
            </div>
          </div>
        )}
        {!loading && !error && items.map((item, i) => {
          const mr = records[item.mrId];
          if (!mr) return null;
          return (
            <div key={`${item.mrId}-${item.key}-${i}`} className="combined-doc-wrap">
              {renderDoc(item, mr)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
