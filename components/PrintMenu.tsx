"use client";

import { useEffect, useRef, useState } from "react";
import { MRRecord } from "@/lib/types";
import { getDocList, DocEntry } from "@/lib/docList";

interface OrderItem {
  mrId: number;
  mrNo: string;
  key: DocEntry["key"];
  label: string;
  checked: boolean;
}

export default function PrintMenu({
  ids,
  buttonLabel = "🖨️ Print",
  buttonClassName = "btn-ghost",
}: {
  ids: number[];
  buttonLabel?: string;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [order, setOrder] = useState<OrderItem[]>([]);
  const [filterQuery, setFilterQuery] = useState("");
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [panelWidth, setPanelWidth] = useState(320);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onReposition = () => placePanel();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
    /* eslint-disable-next-line */
  }, [open]);

  // Positioned "fixed" from the trigger button's own coordinates (instead
  // of a plain absolute child) so the panel never gets clipped by the
  // dashboard table's horizontally-scrolling wrapper. Also clamped fully
  // inside the viewport — for rows near the bottom of the table (or on a
  // short/mobile screen) the panel opens ABOVE the button instead of
  // below, and never overflows past the screen edges, since a `fixed`
  // element doesn't scroll into view on its own if it renders off-screen.
  function placePanel() {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelWidth = Math.min(320, vw - 16);
    const estimatedHeight = Math.min(420, vh - 16);

    let left = rect.right - panelWidth;
    left = Math.max(8, Math.min(left, vw - panelWidth - 8));

    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    let top: number;
    if (spaceBelow >= estimatedHeight + 4 || spaceBelow >= spaceAbove) {
      top = rect.bottom + 4;
    } else {
      top = rect.top - estimatedHeight - 4;
    }
    top = Math.max(8, Math.min(top, vh - estimatedHeight - 8));

    setCoords({ top, left });
    setPanelWidth(panelWidth);
  }

  // Fetches a single MR's record and always resolves to parsed JSON — or
  // throws a clear error instead of letting a non-JSON response (e.g. the
  // server's own HTML error page under heavy load) blow up with a raw
  // "Unexpected token '<'" parse error.
  async function fetchMr(id: number) {
    const res = await fetch(`/api/mr/${id}`, { cache: "no-store" });
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`MR ${id} could not be loaded (server returned an unexpected response, status ${res.status}). Please try again shortly.`);
    }
    if (!res.ok) throw new Error(json?.error || `MR ${id} could not be loaded (status ${res.status}).`);
    return json;
  }

  // Runs the fetches with a small concurrency cap instead of firing all of
  // them at once — sending 20+ requests to the server simultaneously (one
  // per selected MR) was overwhelming it under load, which is what was
  // producing the stray HTML error response in the first place.
  async function fetchAllMrs(mrIds: number[], limit = 5) {
    const results = new Array<any>(mrIds.length);
    let next = 0;
    async function worker() {
      while (next < mrIds.length) {
        const i = next++;
        results[i] = await fetchMr(mrIds[i]);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, mrIds.length) }, worker));
    return results;
  }

  async function openMenu() {
    placePanel();
    setOpen(true);
    setFilterQuery("");
    if (order.length > 0) return; // already loaded once, keep selection
    setLoading(true);
    setLoadError("");
    try {
      const results = await fetchAllMrs(ids);
      const flat: OrderItem[] = [];
      results.forEach((res, i) => {
        const mr: MRRecord | undefined = res?.record;
        if (!mr) return;
        const docs = getDocList(ids[i], mr);
        docs.forEach((d) => {
          flat.push({ mrId: ids[i], mrNo: mr.mr_no, key: d.key, label: d.label, checked: true });
        });
      });
      if (flat.length === 0) setLoadError("No page is available for this MR.");
      setOrder(flat);
    } catch (err: any) {
      setLoadError(err?.message || "Pages could not be loaded.");
    }
    setLoading(false);
  }

  function toggle(idx: number) {
    setOrder((prev) => prev.map((it, i) => (i === idx ? { ...it, checked: !it.checked } : it)));
  }

  // Swaps this item with its nearest neighbor AMONG THE CURRENTLY VISIBLE
  // (filtered) rows — so reordering still makes sense while a search is
  // narrowing the list, instead of jumping past hidden rows.
  function move(idx: number, dir: -1 | 1) {
    const other = visible.map((v) => v.i).find((i, pos, arr) => {
      const myPos = arr.indexOf(idx);
      return pos === myPos + dir;
    });
    if (other === undefined) return;
    setOrder((prev) => {
      const next = [...prev];
      [next[idx], next[other]] = [next[other], next[idx]];
      return next;
    });
  }

  const matches = (item: OrderItem) => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.mrNo.toLowerCase().includes(q);
  };
  const visible = order
    .map((item, i) => ({ item, i }))
    .filter(({ item }) => matches(item));
  const visibleAllChecked = visible.length > 0 && visible.every(({ item }) => item.checked);

  function toggleAllMatching() {
    const targetIndices = new Set(visible.map(({ i }) => i));
    setOrder((prev) =>
      prev.map((it, i) => (targetIndices.has(i) ? { ...it, checked: !visibleAllChecked } : it))
    );
  }

  const checkedCount = order.filter((o) => o.checked).length;
  const showMrTag = new Set(ids).size > 1;

  function doPrint() {
    const chosen = order.filter((o) => o.checked);
    if (chosen.length === 0) return;
    const items = chosen.map((o) => `${o.mrId}:${o.key}`).join(",");
    window.open(`/print/combined?items=${encodeURIComponent(items)}`, "_blank");
    setOpen(false);
  }

  return (
    <div className="relative inline-block print-menu-popover" ref={rootRef}>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) setOpen(false);
          else openMenu();
        }}
        className={buttonClassName}
        title="Print"
      >
        {buttonLabel}
      </button>

      {open && coords && (
        <div
          className="fixed z-30 bg-white border border-line rounded-lg shadow-lg p-3 text-left flex flex-col"
          style={{ top: coords.top, left: coords.left, width: panelWidth, maxHeight: "min(420px, calc(100vh - 16px))" }}
        >
          <p className="label-eyebrow mb-2 shrink-0">Print — select pages</p>

          {loading && <div className="text-sm text-slate py-4 text-center">Loading...</div>}
          {!loading && loadError && <div className="text-sm text-rust font-semibold py-2">{loadError}</div>}

          {!loading && !loadError && (
            <>
              <div className="shrink-0 mb-2 space-y-1.5">
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Search... e.g. quotation"
                  className="input-field !py-1.5 !text-sm w-full"
                  autoFocus
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-slate px-1 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    className="row-checkbox"
                    checked={visibleAllChecked}
                    disabled={visible.length === 0}
                    onChange={toggleAllMatching}
                  />
                  {filterQuery
                    ? `Select All matching (${visible.length})`
                    : `Select All (${visible.length})`}
                </label>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
                {visible.length === 0 && (
                  <p className="text-xs text-slate/70 text-center py-4">No page matched.</p>
                )}
                {visible.map(({ item, i: idx }, pos) => (
                  <div
                    key={`${item.mrId}-${item.key}`}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-[#EFF5FC]"
                  >
                    <input
                      type="checkbox"
                      className="row-checkbox"
                      checked={item.checked}
                      onChange={() => toggle(idx)}
                    />
                    <span className="text-sm flex-1 leading-tight">
                      {showMrTag && (
                        <span className="text-[0.65rem] font-bold text-brass bg-[#E4F0F8] rounded px-1 py-0.5 mr-1.5">
                          MR {item.mrNo}
                        </span>
                      )}
                      {item.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => move(idx, -1)}
                      disabled={pos === 0}
                      className="text-slate hover:text-ink disabled:opacity-25 text-xs px-1"
                      title="Upar le jayein"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      onClick={() => move(idx, 1)}
                      disabled={pos === visible.length - 1}
                      className="text-slate hover:text-ink disabled:opacity-25 text-xs px-1"
                      title="Neeche le jayein"
                    >
                      ▼
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={doPrint}
                disabled={checkedCount === 0}
                className="btn-primary w-full mt-3 shrink-0 disabled:opacity-50"
              >
                🖨️ Print ({checkedCount}) Selected
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
