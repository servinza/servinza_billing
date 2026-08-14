"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MRRecord, MRStatus, STATUS_LABELS, STATUS_ORDER } from "@/lib/types";
import { getCompany } from "@/lib/companies";
import { getActiveCompany, setActiveCompany, ACTIVE_COMPANY_EVENT } from "@/lib/activeCompany";
import CompanyPicker from "@/components/CompanyPicker";
import PrintMenu from "@/components/PrintMenu";
import ImportExcelButton from "@/components/ImportExcelButton";
import RowDetailsPanel from "@/components/RowDetailsPanel";


const PILL_CLASS: Record<string, string> = {
  mr_received: "pill-received",
  satisfactory_done: "pill-satisfactory",
  po_received: "pill-po",
  invoice_generated: "pill-invoice",
  paid: "pill-paid",
};

// Which record fields the search bar matches against, in priority order —
// also drives which field's chip is shown as the "matched on" hint.
const SEARCH_FIELDS: { key: keyof MRRecord; label: string }[] = [
  { key: "mr_no", label: "MR No" },
  { key: "pr_no", label: "PR No" },
  { key: "po_no", label: "PO No" },
  { key: "invoice_no", label: "Inv No" },
];

// Sortable dashboard table columns — matches the <th> order below. `numeric`
// sorts by plain magnitude; `date` sorts by timestamp; plain string columns
// fall back to a case-insensitive locale compare.
const SORT_COLUMNS: { key: string; type?: "numeric" | "date" }[] = [
  { key: "mr_no" },
  { key: "pr_no" },
  { key: "po_no" },
  { key: "invoice_no" },
  { key: "mr_date", type: "date" },
  { key: "total_amount", type: "numeric" },
  { key: "status" },
];

// Columns available for the "pending payments" Excel export — must match
// the `key`s in app/api/export/pending/route.ts. Checked by default so a
// plain download still gives the full sheet.
const PENDING_EXPORT_COLUMNS: { key: string; label: string }[] = [
  { key: "sno", label: "S#" },
  { key: "mr_no", label: "MR No" },
  { key: "pr_no", label: "PR No" },
  { key: "po_no", label: "PO No" },
  { key: "invoice_no", label: "Inv No" },
  { key: "mr_date", label: "MR Date" },
  { key: "status", label: "Status" },
  { key: "amount", label: "Amount" },
];

// Columns that get an Excel-style filter dropdown in their header — pick
// values to show, and any missing/empty value is grouped together as a
// single "(Blanks)" entry (with its count) instead of showing up separately.
const FILTERABLE_COLUMNS: { key: keyof MRRecord; label: string }[] = [
  { key: "mr_no", label: "MR No" },
  { key: "pr_no", label: "PR No" },
  { key: "po_no", label: "PO No" },
  { key: "invoice_no", label: "Inv No" },
];

// Sentinel token used inside a column filter's selected-value set to
// represent "blank/empty" — real values never collide with this since it's
// not a value that could come out of the data.
const BLANK_VALUE = "__BLANK__";

// Random word the user must retype before a bulk delete goes through —
// makes an accidental double-click impossible, unlike a plain OK/Cancel.
const DELETE_CONFIRM_WORDS = [
  "hazard", "delta", "cipher", "vertex", "nectar", "ripple",
  "cobalt", "fabric", "silent", "marble", "orange", "amber",
  "thread", "signal", "flight", "canvas", "planet", "spiral",
];

function highlight(text: string, query: string) {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="search-hit">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

export default function DashboardPage() {
  // null = not decided yet (still checking localStorage on mount, avoids a
  // picker flash); "" would mean "no company chosen" but we never persist
  // that — the picker keeps showing until the user picks one.
  const [activeCompanyKey, setActiveCompanyKey] = useState<string | null | undefined>(undefined);
  const [showPicker, setShowPicker] = useState(false);
  const [records, setRecords] = useState<MRRecord[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<keyof MRRecord | null>(null);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [pendingColsOpen, setPendingColsOpen] = useState(false);
  const [pendingCols, setPendingCols] = useState<Set<string>>(
    new Set(PENDING_EXPORT_COLUMNS.map((c) => c.key))
  );
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmWord, setDeleteConfirmWord] = useState("");
  const [deleteTypedWord, setDeleteTypedWord] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [rowStatusBusyId, setRowStatusBusyId] = useState<number | null>(null);
  const [bulkStatusBusy, setBulkStatusBusy] = useState(false);
  // Which row's inline details panel is open — only one at a time.
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Excel-style per-column filters. columnFilters[key] = the set of tokens
  // (real values, or BLANK_VALUE) allowed through for that column. A column
  // missing from the map means "no filter applied, show everything".
  const [columnFilters, setColumnFilters] = useState<Record<string, Set<string>>>({});
  const [openFilterCol, setOpenFilterCol] = useState<string | null>(null);
  const [tempFilterSelection, setTempFilterSelection] = useState<Set<string> | null>(null);
  const [filterSearchText, setFilterSearchText] = useState("");

  useEffect(() => {
    if (!pendingColsOpen && !deleteConfirmOpen && !openFilterCol) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".pending-cols-popover") && !target.closest(".stat-card-action")) {
        setPendingColsOpen(false);
      }
      if (!target.closest(".delete-confirm-popover") && !target.closest("[data-delete-trigger]")) {
        setDeleteConfirmOpen(false);
      }
      if (!target.closest(".col-filter-popover") && !target.closest("[data-filter-trigger]")) {
        setOpenFilterCol(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [pendingColsOpen, deleteConfirmOpen, openFilterCol]);

  useEffect(() => {
    setActiveCompanyKey(getActiveCompany());
    const onChange = () => setActiveCompanyKey(getActiveCompany());
    window.addEventListener(ACTIVE_COMPANY_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(ACTIVE_COMPANY_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);

  const loadRecords = () => {
    if (!activeCompanyKey) return; // wait until a company is chosen
    setLoading(true);
    const qs = `?company=${encodeURIComponent(activeCompanyKey)}`;
    Promise.all([
      fetch(`/api/mr${qs}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/stats${qs}`, { cache: "no-store" }).then((r) => r.json()),
    ]).then(([mrData, statsData]) => {
      setRecords(mrData.records || []);
      setStats(statsData);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompanyKey]);

  // Filters should survive navigating away (e.g. opening a record) and
  // coming back — only "Clear Filter" resets them. sessionStorage keeps
  // this per-tab and clears itself once the browser tab is closed.
  const FILTERS_STORAGE_KEY = "dow-mr-filters";
  const filtersRestoredRef = useRef(false);

  useEffect(() => {
    if (filtersRestoredRef.current) return;
    filtersRestoredRef.current = true;
    try {
      const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.columnFilters) {
        const restored: Record<string, Set<string>> = {};
        Object.entries(saved.columnFilters as Record<string, string[]>).forEach(([k, arr]) => {
          restored[k] = new Set(arr);
        });
        setColumnFilters(restored);
      }
      if (typeof saved.query === "string") setQuery(saved.query);
      if (saved.scope) setScope(saved.scope);
    } catch {
      // corrupt/old data — ignore and start fresh
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Nothing to persist yet — avoid overwriting a just-restored value with
    // an empty snapshot before restore-on-mount has run.
    if (!filtersRestoredRef.current) return;
    try {
      const serializable = {
        columnFilters: Object.fromEntries(
          Object.entries(columnFilters).map(([k, set]) => [k, Array.from(set)])
        ),
        query,
        scope,
      };
      sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // storage full/unavailable — filters just won't persist, non-fatal
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnFilters, query, scope]);

  const totals = stats?.totals;

  const q = query.trim().toLowerCase();
  const activeFields = scope ? SEARCH_FIELDS.filter((f) => f.key === scope) : SEARCH_FIELDS;

  // Does a single record pass every active column filter except (optionally)
  // one column — used both for the final filtered list (exceptKey undefined)
  // and for building a column's own dropdown options (exceptKey = that
  // column, so its own current selection doesn't hide its other values).
  const passesColumnFilters = (r: MRRecord, exceptKey?: string) =>
    FILTERABLE_COLUMNS.every(({ key }) => {
      if (key === exceptKey) return true;
      const filterSet = columnFilters[key];
      if (!filterSet) return true;
      const val = String((r as any)[key] || "").trim();
      const token = val === "" ? BLANK_VALUE : val;
      return filterSet.has(token);
    });

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (q && !activeFields.some(({ key }) => String(r[key] || "").toLowerCase().includes(q))) {
        return false;
      }
      return passesColumnFilters(r);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, q, scope, columnFilters]);

  // Unique values (+counts) available for a column's dropdown, computed
  // against records that already pass every OTHER active filter/search —
  // same behaviour as Excel, where a column's own dropdown narrows as you
  // filter other columns.
  const getColumnOptions = (colKey: string) => {
    const base = records.filter((r) => {
      if (q && !activeFields.some(({ key }) => String(r[key] || "").toLowerCase().includes(q))) {
        return false;
      }
      return passesColumnFilters(r, colKey);
    });
    const counts = new Map<string, number>();
    base.forEach((r) => {
      const val = String((r as any)[colKey] || "").trim();
      const token = val === "" ? BLANK_VALUE : val;
      counts.set(token, (counts.get(token) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => {
      if (a[0] === BLANK_VALUE) return 1;
      if (b[0] === BLANK_VALUE) return -1;
      return a[0].localeCompare(b[0], undefined, { numeric: true });
    });
  };

  const openFilterFor = (colKey: string) => {
    if (openFilterCol === colKey) {
      setOpenFilterCol(null);
      return;
    }
    const options = getColumnOptions(colKey);
    const existing = columnFilters[colKey];
    setTempFilterSelection(existing ? new Set(existing) : new Set(options.map(([token]) => token)));
    setFilterSearchText("");
    setOpenFilterCol(colKey);
  };

  const toggleFilterValue = (token: string) => {
    setTempFilterSelection((prev) => {
      const next = new Set(prev || []);
      if (next.has(token)) next.delete(token);
      else next.add(token);
      return next;
    });
  };

  const toggleFilterSelectAll = (colKey: string) => {
    const options = getColumnOptions(colKey);
    const allTokens = options.map(([token]) => token);
    const allSelected = allTokens.length > 0 && allTokens.every((t) => tempFilterSelection?.has(t));
    setTempFilterSelection(allSelected ? new Set() : new Set(allTokens));
  };

  const applyColumnFilter = (colKey: string) => {
    const options = getColumnOptions(colKey);
    const allTokens = new Set(options.map(([token]) => token));
    const selection = tempFilterSelection || new Set();
    const isEverythingSelected =
      allTokens.size === selection.size && Array.from(allTokens).every((t) => selection.has(t));
    setColumnFilters((prev) => {
      const next = { ...prev };
      if (isEverythingSelected || selection.size === 0) delete next[colKey];
      else next[colKey] = new Set(selection);
      return next;
    });
    setOpenFilterCol(null);
  };

  const clearColumnFilter = (colKey: string) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
    setOpenFilterCol(null);
  };

  const activeFilterCount = Object.keys(columnFilters).length;
  const clearAllColumnFilters = () => {
    setColumnFilters({});
    setQuery("");
    setScope(null);
    try {
      sessionStorage.removeItem("dow-mr-filters");
    } catch {}
  };

  const matchedFieldFor = (r: MRRecord) =>
    q ? activeFields.find(({ key }) => String(r[key] || "").toLowerCase().includes(q)) : undefined;

  const toggleSort = (key: string) => {
    setSortDir((prevDir) => (sortKey === key ? (prevDir === "asc" ? "desc" : "asc") : "asc"));
    setSortKey(key);
  };

  const sortedRecords = useMemo(() => {
    if (!sortKey) return filteredRecords;
    const col = SORT_COLUMNS.find((c) => c.key === sortKey);
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filteredRecords].sort((a: any, b: any) => {
      const av = a[sortKey], bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // blanks always sink to the bottom regardless of direction
      if (bv == null) return -1;
      if (col?.type === "numeric") return (Number(av) - Number(bv)) * dir;
      if (col?.type === "date") return (new Date(av).getTime() - new Date(bv).getTime()) * dir;
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
    });
  }, [filteredRecords, sortKey, sortDir]);

  const visibleIds = filteredRecords.map((r) => r.id!).filter(Boolean);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.has(id));

  const toggleRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const exportHref = selectedIds.size
    ? `/api/export?ids=${Array.from(selectedIds).join(",")}`
    : `/api/export?company=${encodeURIComponent(activeCompanyKey || "")}`;

  const togglePendingCol = (key: string) => {
    setPendingCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allPendingColsSelected = pendingCols.size === PENDING_EXPORT_COLUMNS.length;
  const togglePendingAllCols = () => {
    setPendingCols(
      allPendingColsSelected ? new Set() : new Set(PENDING_EXPORT_COLUMNS.map((c) => c.key))
    );
  };

  const pendingExportHref = `/api/export/pending?company=${encodeURIComponent(activeCompanyKey || "")}${
    pendingCols.size ? `&cols=${Array.from(pendingCols).join(",")}` : ""
  }`;

  const deleteSelectedRows = async () => {
    if (deleteTypedWord.trim().toLowerCase() !== deleteConfirmWord) return;
    setDeleting(true);
    try {
      const ids = Array.from(selectedIds);
      await Promise.all(
        ids.map((id) => fetch(`/api/mr/${id}`, { method: "DELETE" }))
      );
      setRecords((prev) => prev.filter((r) => !selectedIds.has(r.id!)));
      setSelectedIds(new Set());
      setDeleteConfirmOpen(false);
      setDeleteTypedWord("");
      // Refresh stats since totals change after deleting records.
      fetch(`/api/stats?company=${encodeURIComponent(activeCompanyKey || "")}`, { cache: "no-store" })
        .then((r) => r.json())
        .then(setStats)
        .catch(() => {});
    } finally {
      setDeleting(false);
    }
  };

  // Change a single row's status inline from the dashboard table — optimistic
  // update so the pill flips instantly, reverted if the PATCH fails.
  const updateRowStatus = async (id: number, newStatus: string) => {
    const prevRecords = records;
    setRecords((rs) => rs.map((r) => (r.id === id ? { ...r, status: newStatus as MRStatus } : r)));
    setRowStatusBusyId(id);
    try {
      const res = await fetch(`/api/mr/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error();
      // Paid/pending totals depend on status, so refresh the stat cards too.
      fetch(`/api/stats?company=${encodeURIComponent(activeCompanyKey || "")}`, { cache: "no-store" })
        .then((r) => r.json())
        .then(setStats)
        .catch(() => {});
    } catch {
      setRecords(prevRecords);
      alert("Status update failed — please try again.");
    } finally {
      setRowStatusBusyId(null);
    }
  };

  // Change status for every currently-selected row — sent in small batches
  // (not all at once) so a large selection doesn't slam the backend with a
  // huge burst of simultaneous requests and crash it. Used by the
  // "Change Status" dropdown that appears next to the checkboxes' bulk bar).
  const BULK_STATUS_CHUNK_SIZE = 5;

  const bulkUpdateStatus = async (newStatus: string) => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    const prevRecords = records;
    setRecords((rs) => rs.map((r) => (r.id && selectedIds.has(r.id) ? { ...r, status: newStatus as MRStatus } : r)));
    setBulkStatusBusy(true);
    const failedIds: number[] = [];
    try {
      // Split the ids into small parts and send them one part at a time,
      // instead of firing every request together with Promise.all.
      for (let i = 0; i < ids.length; i += BULK_STATUS_CHUNK_SIZE) {
        const chunk = ids.slice(i, i + BULK_STATUS_CHUNK_SIZE);
        const results = await Promise.all(
          chunk.map(async (id: number) => {
            let ok = false;
            try {
              const res = await fetch(`/api/mr/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus }),
              });
              ok = res.ok;
            } catch {
              ok = false;
            }
            return { id, ok };
          })
        );
        results.forEach((r) => {
          if (!r.ok) failedIds.push(r.id);
        });
      }

      if (failedIds.length) {
        // Only roll back the rows that actually failed — the ones that
        // succeeded should keep their new status.
        setRecords((rs) =>
          rs.map((r) => {
            if (r.id && failedIds.includes(r.id)) {
              const prev = prevRecords.find((p) => p.id === r.id);
              return prev ? prev : r;
            }
            return r;
          })
        );
        alert(
          `${failedIds.length} record(s) failed to update status — please try again.`
        );
      }

      // Paid/pending totals depend on status, so refresh the stat cards too.
      fetch(`/api/stats?company=${encodeURIComponent(activeCompanyKey || "")}`, { cache: "no-store" })
        .then((r) => r.json())
        .then(setStats)
        .catch(() => {});
    } catch {
      setRecords(prevRecords);
      alert("Some records' status failed to update — please try again.");
    } finally {
      setBulkStatusBusy(false);
    }
  };

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  // First visit on this device (or after "Switch company"): show the
  // full-screen picker instead of the dashboard until a company is chosen.
  if (!activeCompanyKey || showPicker) {
    return (
      <CompanyPicker
        title={showPicker ? "Open a different company?" : "Which company would you like to open?"}
        onPick={(key) => {
          setActiveCompanyKey(key);
          setShowPicker(false);
        }}
      />
    );
  }

  const activeCompany = getCompany(activeCompanyKey);

  return (
    <div className="app-shell min-h-screen">
      <div
        className="no-print text-parchment"
        style={{ background: activeCompany.accent }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <span className="font-semibold tracking-wide">
            Active company: <span style={{ fontFamily: activeCompany.fontDisplay }}>{activeCompany.name}</span>
          </span>
          <button
            type="button"
            onClick={() => setShowPicker(true)}
            className="underline underline-offset-2 opacity-90 hover:opacity-100"
          >
            Switch company
          </button>
        </div>
      </div>
      <div className="no-print app-header text-parchment">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="label-eyebrow !text-brass/90">MR → Invoice Automation</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">Servinza Billing</h1>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:flex-wrap sm:justify-end sm:gap-3">
            <a href={exportHref} className="btn-header-ghost w-full sm:w-auto">
              ⬇ Export {selectedIds.size ? `Selected (${selectedIds.size})` : "All"} (Excel)
            </a>
            <ImportExcelButton
              company={activeCompanyKey}
              companyLabel={activeCompany.name}
              onImported={loadRecords}
              buttonClassName="btn-header-ghost w-full sm:w-auto"
            />
            <a
              href="/templates/MR-Import-Template.xlsx"
              download
              className="btn-header-ghost !px-2.5 w-full sm:w-auto"
              title="Download sample/template Excel file"
            >
              📄 Template
            </a>
            <Link href="/mr/new" className="btn-header-cta w-full sm:w-auto col-span-2 sm:col-span-1">
              + New MR Entry
            </Link>
            <Link href="/sessions" className="btn-header-ghost w-full sm:w-auto">
              Sessions
            </Link>
            <button onClick={handleLogout} className="btn-header-ghost w-full sm:w-auto">
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Stats cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <StatCard label="Total MRs" value={totals?.total_mrs ?? "—"} sub="records in system" />
          <StatCard
            label="Total Value"
            value={totals ? `Rs. ${Number(totals.total_amount).toLocaleString("en-PK", { maximumFractionDigits: 0 })}` : "—"}
            sub="all MRs combined"
            accent="ink"
          />
          <StatCard
            label="Cleared / Paid"
            value={totals ? `Rs. ${Number(totals.paid_amount).toLocaleString("en-PK", { maximumFractionDigits: 0 })}` : "—"}
            sub={`${totals?.paid_count ?? 0} bills paid`}
            accent="moss"
          />
          <div className="relative">
            <StatCard
              label="Pending"
              value={totals ? `Rs. ${Number(totals.pending_amount).toLocaleString("en-PK", { maximumFractionDigits: 0 })}` : "—"}
              sub={`${totals?.pending_count ?? 0} bills pending`}
              accent="rust"
              onAction={() => setPendingColsOpen((v) => !v)}
              actionLabel="Download pending payments as Excel"
            />
            {pendingColsOpen && (
              <div className="pending-cols-popover">
                <div className="flex items-center justify-between mb-2">
                  <p className="label-eyebrow !mb-0">Columns Chunein</p>
                  <button
                    type="button"
                    onClick={() => setPendingColsOpen(false)}
                    className="text-slate hover:text-ink text-xs"
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>
                <label className="pending-col-row pending-col-row-all">
                  <input
                    type="checkbox"
                    className="row-checkbox"
                    checked={allPendingColsSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = !allPendingColsSelected && pendingCols.size > 0;
                    }}
                    onChange={togglePendingAllCols}
                  />
                  All Columns
                </label>
                <div className="pending-col-list">
                  {PENDING_EXPORT_COLUMNS.map((c) => (
                    <label key={c.key} className="pending-col-row">
                      <input
                        type="checkbox"
                        className="row-checkbox"
                        checked={pendingCols.has(c.key)}
                        onChange={() => togglePendingCol(c.key)}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
                <a
                  href={pendingExportHref}
                  onClick={() => setPendingColsOpen(false)}
                  className={`btn-primary !text-xs !py-1.5 w-full text-center mt-3 inline-block ${
                    pendingCols.size === 0 ? "pointer-events-none opacity-50" : ""
                  }`}
                >
                  ⬇ Download ({pendingCols.size || 0} columns)
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Search bar */}
        <div className="search-bar mb-5">
          <svg className="search-bar-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="M21 21L16.65 16.65" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              scope
                ? `Search by ${SEARCH_FIELDS.find((f) => f.key === scope)?.label}...`
                : "Search by MR No, PR No, PO No, or Invoice No..."
            }
            className="search-bar-input"
          />
          <div className="search-bar-scope">
            {SEARCH_FIELDS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setScope((prev) => (prev === f.key ? null : f.key))}
                className={`search-bar-scope-chip${scope === f.key ? " search-bar-scope-chip-active" : ""}`}
                aria-pressed={scope === f.key}
                title={`Search only in ${f.label}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {query && (
            <button
              onClick={() => setQuery("")}
              className="search-bar-clear"
              aria-label="Clear search"
              type="button"
            >
              ✕
            </button>
          )}
        </div>

        {/* MR list */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="label-eyebrow">All MR Records</p>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllColumnFilters}
                  className="filter-active-pill"
                  title="Clear all filters (search + column filters)"
                >
                  ⏳ {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active — Clear Filter ✕
                </button>
              )}
              <button
                type="button"
                onClick={toggleAllVisible}
                disabled={visibleIds.length === 0}
                className="btn-secondary !py-1.5 !px-3 !text-xs disabled:opacity-50"
                title={allVisibleSelected ? "Clear all selections" : "Select all records currently shown below (after search/filter)"}
              >
                {allVisibleSelected ? "☐ Clear All" : `☑ Select All${query ? ` (${visibleIds.length} matching)` : ` (${visibleIds.length})`}`}
              </button>
              {selectedIds.size > 0 && (
                <span className="selection-pill">
                  {selectedIds.size} selected
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="selection-pill-clear"
                    aria-label="Clear selection"
                  >
                    ✕
                  </button>
                </span>
              )}
              {selectedIds.size > 0 && (
                <a href={exportHref} className="btn-secondary !py-1.5 !px-3 !text-xs">
                  ⬇ Export Selected ({selectedIds.size})
                </a>
              )}
              {selectedIds.size > 0 && (
                <PrintMenu
                  ids={Array.from(selectedIds)}
                  buttonLabel={`🖨️ Print Selected (${selectedIds.size})`}
                  buttonClassName="btn-secondary !py-1.5 !px-3 !text-xs"
                />
              )}
              {selectedIds.size > 0 && (
                <select
                  className="pill-select-bulk"
                  value=""
                  disabled={bulkStatusBusy}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    bulkUpdateStatus(val);
                  }}
                  aria-label="Selected records ka status badlein"
                  title="Selected records ka status ek saath badlein"
                >
                  <option value="" disabled>
                    {bulkStatusBusy ? "Updating..." : `↻ Status Badlein (${selectedIds.size})`}
                  </option>
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
              )}
              {selectedIds.size > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    data-delete-trigger
                    onClick={() => {
                      setDeleteConfirmOpen((v) => {
                        const next = !v;
                        if (next) {
                          setDeleteConfirmWord(
                            DELETE_CONFIRM_WORDS[Math.floor(Math.random() * DELETE_CONFIRM_WORDS.length)]
                          );
                          setDeleteTypedWord("");
                        }
                        return next;
                      });
                    }}
                    className="btn-danger-outline"
                  >
                    🗑 Delete Selected ({selectedIds.size})
                  </button>
                  {deleteConfirmOpen && (
                    <div className="delete-confirm-popover">
                      <p className="text-sm text-ink font-semibold mb-1">
                        Delete {selectedIds.size} MR record{selectedIds.size === 1 ? "" : "s"}?
                      </p>
                      <p className="text-xs text-slate mb-3">
                        This action cannot be undone. If the entry is wrong, delete it and create a correct MR again.
                      </p>
                      <p className="text-xs text-slate mb-1.5">
                        Confirm karne ke liye neeche <span className="delete-confirm-word">{deleteConfirmWord}</span> likhein:
                      </p>
                      <input
                        type="text"
                        value={deleteTypedWord}
                        onChange={(e) => setDeleteTypedWord(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && deleteTypedWord.trim().toLowerCase() === deleteConfirmWord) {
                            deleteSelectedRows();
                          }
                        }}
                        placeholder={deleteConfirmWord}
                        autoFocus
                        className="input-field !py-1.5 !text-sm mb-3"
                        disabled={deleting}
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmOpen(false)}
                          className="btn-secondary !py-1.5 !px-3 !text-xs"
                          disabled={deleting}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={deleteSelectedRows}
                          className="btn-danger-solid"
                          disabled={deleting || deleteTypedWord.trim().toLowerCase() !== deleteConfirmWord}
                        >
                          {deleting ? "Deleting..." : "Yes, Delete"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <span className="text-xs text-slate">
                {query || activeFilterCount > 0
                  ? `${filteredRecords.length} match${filteredRecords.length === 1 ? "" : "es"} of ${records.length}`
                  : `${records.length} total`}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-slate text-sm">Loading...</div>
          ) : records.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-slate mb-3">There are no MR records yet.</p>
              <Link href="/mr/new" className="btn-primary inline-block">+ Add First MR Entry</Link>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-slate mb-1">
                No record matched "<span className="font-semibold text-ink">{query}</span>".
              </p>
              <p className="text-xs text-slate/70 mb-3">
                {scope
                  ? `Please check the ${SEARCH_FIELDS.find((f) => f.key === scope)?.label}.`
                  : "Please check the MR No, PR No, PO No, and Invoice No."}
              </p>
              <button onClick={() => { setQuery(""); setScope(null); }} className="btn-secondary">Clear search</button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#EFF5FC] text-left text-xs uppercase tracking-wide text-slate">
                    <th className="px-4 py-2.5 font-semibold w-10">
                      <input
                        type="checkbox"
                        className="row-checkbox"
                        checked={allVisibleSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = !allVisibleSelected && someVisibleSelected;
                        }}
                        onChange={toggleAllVisible}
                        aria-label="Select all visible rows"
                      />
                    </th>
                    {FILTERABLE_COLUMNS.map(({ key, label }) => (
                      <FilterableTh
                        key={key}
                        label={label}
                        colKey={key}
                        sortKey={key}
                        activeSortKey={sortKey}
                        dir={sortDir}
                        onSort={toggleSort}
                        isOpen={openFilterCol === key}
                        hasActiveFilter={!!columnFilters[key]}
                        onToggleOpen={() => openFilterFor(key)}
                        options={openFilterCol === key ? getColumnOptions(key) : []}
                        selection={tempFilterSelection}
                        onToggleValue={toggleFilterValue}
                        onToggleSelectAll={() => toggleFilterSelectAll(key)}
                        onApply={() => applyColumnFilter(key)}
                        onClear={() => clearColumnFilter(key)}
                        searchText={filterSearchText}
                        onSearchTextChange={setFilterSearchText}
                      />
                    ))}
                    <SortableTh label="MR Date" sortKey="mr_date" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                    <SortableTh label="Amount" sortKey="total_amount" activeKey={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
                    <SortableTh label="Status" sortKey="status" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                    <th className="px-5 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRecords.map((r) => {
                    const matched = matchedFieldFor(r);
                    const isExpanded = expandedId === r.id;
                    return (
                    <React.Fragment key={r.id}>
                      <tr
                        onClick={() => setExpandedId((prev) => (prev === r.id ? null : r.id!))}
                        className={`border-t border-line hover:bg-[#EFF5FC] transition cursor-pointer ${selectedIds.has(r.id!) ? "row-selected" : ""} ${isExpanded ? "bg-[#EFF5FC]" : ""}`}
                      >
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="row-checkbox"
                            checked={selectedIds.has(r.id!)}
                            onChange={() => toggleRow(r.id!)}
                            aria-label={`Select MR ${r.mr_no}`}
                          />
                        </td>
                        <td className="px-5 py-3 font-mono font-semibold">
                          <span className={`num-chip ${matched?.key === "mr_no" ? "num-chip-hit" : ""}`}>
                            {highlight(r.mr_no || "—", q)}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-mono text-ink/70">
                          {r.pr_no ? (
                            <span className={`num-chip ${matched?.key === "pr_no" ? "num-chip-hit" : ""}`}>
                              {highlight(r.pr_no, q)}
                            </span>
                          ) : (
                            <span className="text-slate/50">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 font-mono text-ink/70">
                          {r.po_no ? (
                            <span className={`num-chip ${matched?.key === "po_no" ? "num-chip-hit" : ""}`}>
                              {highlight(r.po_no, q)}
                            </span>
                          ) : (
                            <span className="text-slate/50">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 font-mono text-ink/70">
                          {r.invoice_no ? (
                            <span className={`num-chip ${matched?.key === "invoice_no" ? "num-chip-hit" : ""}`}>
                              {highlight(r.invoice_no, q)}
                            </span>
                          ) : (
                            <span className="text-slate/50">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-ink/70">{r.mr_date?.slice(0, 10) || "—"}</td>
                        <td className="px-5 py-3 font-semibold text-right whitespace-nowrap">
                          Rs. {Number(r.total_amount || 0).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-3">
                          <select
                            className={`pill-select ${PILL_CLASS[r.status]} ${rowStatusBusyId === r.id ? "opacity-60 pointer-events-none" : ""}`}
                            value={r.status}
                            onChange={(e) => updateRowStatus(r.id!, e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`MR ${r.mr_no} ka status`}
                            title="Status yahin se badlein"
                          >
                            {STATUS_ORDER.map((s) => (
                              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            <PrintMenu ids={[r.id!]} buttonLabel="🖨️" buttonClassName="btn-ghost !px-2" />
                            <Link href={`/mr/${r.id}`} className="btn-ghost">Open →</Link>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="border-t border-line">
                          <td colSpan={9} className="p-0">
                            <RowDetailsPanel
                              mrId={r.id!}
                              onSaved={(updated) => {
                                setRecords((rs) => rs.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)));
                                fetch(`/api/stats?company=${encodeURIComponent(activeCompanyKey || "")}`, { cache: "no-store" })
                                  .then((res) => res.json()).then(setStats).catch(() => {});
                              }}
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SortableTh({
  label, sortKey, activeKey, dir, onSort, align = "left",
}: {
  label: string;
  sortKey: string;
  activeKey: string | null;
  dir: "asc" | "desc";
  onSort: (key: string) => void;
  align?: "left" | "right";
}) {
  const isActive = activeKey === sortKey;
  return (
    <th className={`px-5 py-2.5 font-semibold ${align === "right" ? "text-right" : ""}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 hover:text-ink transition ${
          align === "right" ? "flex-row-reverse" : ""
        } ${isActive ? "text-ink" : ""}`}
        title={`Sort by ${label}`}
      >
        <span>{label}</span>
        <span className={`text-[0.65rem] leading-none ${isActive ? "opacity-100" : "opacity-35"}`}>
          {isActive ? (dir === "asc" ? "▲" : "▼") : "⇅"}
        </span>
      </button>
    </th>
  );
}

function FilterableTh({
  label,
  colKey,
  sortKey,
  activeSortKey,
  dir,
  onSort,
  isOpen,
  hasActiveFilter,
  onToggleOpen,
  options,
  selection,
  onToggleValue,
  onToggleSelectAll,
  onApply,
  onClear,
  searchText,
  onSearchTextChange,
}: {
  label: string;
  colKey: string;
  sortKey: string;
  activeSortKey: string | null;
  dir: "asc" | "desc";
  onSort: (key: string) => void;
  isOpen: boolean;
  hasActiveFilter: boolean;
  onToggleOpen: () => void;
  options: [string, number][];
  selection: Set<string> | null;
  onToggleValue: (token: string) => void;
  onToggleSelectAll: () => void;
  onApply: () => void;
  onClear: () => void;
  searchText: string;
  onSearchTextChange: (v: string) => void;
}) {
  const isSortActive = activeSortKey === sortKey;
  const q = searchText.trim().toLowerCase();
  const visibleOptions = q
    ? options.filter(([token]) =>
        token === BLANK_VALUE ? "blanks".includes(q) : token.toLowerCase().includes(q)
      )
    : options;
  const allVisibleSelected =
    visibleOptions.length > 0 && visibleOptions.every(([token]) => selection?.has(token));

  return (
    <th className="px-5 py-2.5 font-semibold relative">
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => onSort(sortKey)}
          className={`inline-flex items-center gap-1 hover:text-ink transition ${isSortActive ? "text-ink" : ""}`}
          title={`Sort by ${label}`}
        >
          <span>{label}</span>
          <span className={`text-[0.65rem] leading-none ${isSortActive ? "opacity-100" : "opacity-35"}`}>
            {isSortActive ? (dir === "asc" ? "▲" : "▼") : "⇅"}
          </span>
        </button>
        <button
          type="button"
          data-filter-trigger
          onClick={onToggleOpen}
          className={`col-filter-trigger ${hasActiveFilter ? "col-filter-trigger-active" : ""}`}
          title={`Filter by ${label}`}
          aria-label={`Filter ${label}`}
        >
          ⏳
        </button>
      </div>

      {isOpen && (
        <div className="col-filter-popover" onClick={(e) => e.stopPropagation()}>
          <div className="col-filter-search-wrap">
            <input
              type="text"
              value={searchText}
              onChange={(e) => onSearchTextChange(e.target.value)}
              placeholder="Search values..."
              className="col-filter-search"
              autoFocus
            />
          </div>
          <label className="col-filter-row col-filter-row-all">
            <input
              type="checkbox"
              className="row-checkbox"
              checked={allVisibleSelected}
              ref={(el) => {
                if (el) {
                  el.indeterminate =
                    !allVisibleSelected && visibleOptions.some(([token]) => selection?.has(token));
                }
              }}
              onChange={onToggleSelectAll}
            />
            (Select All)
          </label>
          <div className="col-filter-list">
            {visibleOptions.length === 0 ? (
              <p className="col-filter-empty">No value matched.</p>
            ) : (
              visibleOptions.map(([token, count]) => (
                <label key={token} className="col-filter-row">
                  <input
                    type="checkbox"
                    className="row-checkbox"
                    checked={!!selection?.has(token)}
                    onChange={() => onToggleValue(token)}
                  />
                  <span className={token === BLANK_VALUE ? "col-filter-blank" : ""}>
                    {token === BLANK_VALUE ? "(Blanks)" : token}
                  </span>
                  <span className="col-filter-count">{count}</span>
                </label>
              ))
            )}
          </div>
          <div className="col-filter-actions">
            <button type="button" onClick={onClear} className="btn-secondary !py-1.5 !px-3 !text-xs">
              Clear
            </button>
            <button type="button" onClick={onApply} className="btn-primary !py-1.5 !px-3 !text-xs">
              OK
            </button>
          </div>
        </div>
      )}
    </th>
  );
}

function StatCard({
  label, value, sub, accent = "brass", action, onAction, actionLabel,
}: {
  label: string;
  value: string | number;
  sub: string;
  accent?: "brass" | "ink" | "moss" | "rust";
  action?: { href: string; label: string };
  onAction?: () => void;
  actionLabel?: string;
}) {
  const colorMap: Record<string, string> = {
    brass: "text-brass", ink: "text-ink", moss: "text-moss", rust: "text-rust",
  };
  const barColorMap: Record<string, string> = {
    brass: "#1D5E9C", ink: "#146C94", moss: "#3F5B45", rust: "#8C4A34",
  };
  return (
    <div className="card stat-card p-4" style={{ ["--accent-bar" as any]: barColorMap[accent] }}>
      <p className="label-eyebrow mb-1">{label}</p>
      <p className={`font-display text-2xl font-bold ${colorMap[accent]}`}>{value}</p>
      <div className="flex items-center justify-between gap-2 mt-0.5">
        <p className="text-xs text-slate">{sub}</p>
        {action && (
          <Link href={action.href} className="stat-card-action" title={action.label}>
            ⬇️
          </Link>
        )}
        {onAction && (
          <button type="button" onClick={onAction} className="stat-card-action" title={actionLabel}>
            ⬇️
          </button>
        )}
      </div>
    </div>
  );
}
