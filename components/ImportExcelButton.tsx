"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";

// How many rows go to the server in one request. Small on purpose — a big
// Excel file (hundreds/thousands of rows) sent in one shot risks a server
// timeout, so we chunk and send sequentially instead.
const BATCH_SIZE = 12;

// Every column we understand, and the aliases we'll match against a
// header cell after stripping spaces/punctuation and lowercasing it —
// e.g. "MR No", "mr no", "MR_No", "MRNo" all map to "mr_no".
const HEADER_ALIASES: Record<string, string> = {
  mrno: "mr_no",
  mrdate: "mr_date",
  prno: "pr_no",
  pono: "po_no",
  podate: "po_date",
  satisfactorydate: "satisfactory_date",
  invoiceno: "invoice_no",
  invoicedate: "invoice_date",
  location: "location",
  description: "description",
  qty: "qty",
  quantity: "qty",
  rate: "rate",
  amount: "amount",
};

function normalizeHeader(h: any): string {
  return String(h || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Converts one Excel cell into an ISO "YYYY-MM-DD" date string.
// Returns: null (blank cell, fine for optional fields), "INVALID" (couldn't
// parse it), or the ISO string.
function parseCellDate(raw: any): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    if (isNaN(raw.getTime())) return "INVALID";
    // xlsx (with cellDates:true) builds this Date from the serial number
    // using UTC fields, so read it back the same way to avoid a
    // timezone-driven day shift.
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, "0");
    const d = String(raw.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(raw).trim();
  if (!s) return null;

  // Already ISO (yyyy-mm-dd), possibly with a time part.
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const yyyy = m[1], mm = m[2].padStart(2, "0"), dd = m[3].padStart(2, "0");
    if (isSaneDate(+yyyy, +mm, +dd)) return `${yyyy}-${mm}-${dd}`;
    return "INVALID";
  }

  // dd/mm/yyyy or dd-mm-yyyy
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const dd = m[1].padStart(2, "0"), mm = m[2].padStart(2, "0"), yyyy = m[3];
    if (isSaneDate(+yyyy, +mm, +dd)) return `${yyyy}-${mm}-${dd}`;
    return "INVALID";
  }

  return "INVALID";
}

function isSaneDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  return true;
}

interface ParsedRow {
  rowNumber: number;
  mr_no: string;
  mr_date: string | null; // ISO or "INVALID" or null
  pr_no?: string;
  po_no?: string;
  po_date?: string | null;
  satisfactory_date?: string | null;
  invoice_no?: string;
  invoice_date?: string | null;
  location?: string;
  description?: string;
  qty?: string | number;
  rate?: string | number;
  amount?: string | number;
}

interface RowResult {
  rowNumber: number;
  mr_no?: string;
  status: "success" | "error";
  error?: string;
}

type Phase = "idle" | "parsing" | "importing" | "done";

export default function ImportExcelButton({
  company,
  companyLabel,
  onImported,
  buttonClassName = "btn-header-ghost",
}: {
  company: string;
  companyLabel: string;
  onImported: () => void;
  buttonClassName?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [fileName, setFileName] = useState("");
  const [total, setTotal] = useState(0);
  const [done, setDone] = useState(0);
  const [results, setResults] = useState<RowResult[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const cancelledRef = useRef(false);

  const openPicker = () => {
    cancelledRef.current = false;
    fileInputRef.current?.click();
  };

  const reset = () => {
    setPhase("idle");
    setFileName("");
    setTotal(0);
    setDone(0);
    setResults([]);
    setParseError(null);
  };

  const closeModal = () => {
    setOpen(false);
    const hadSuccess = results.some((r) => r.status === "success");
    reset();
    if (hadSuccess) onImported();
  };

  const handleFile = async (file: File) => {
    setOpen(true);
    setPhase("parsing");
    setFileName(file.name);
    setParseError(null);
    setResults([]);

    let rows: ParsedRow[];
    try {
      rows = await parseWorkbook(file);
    } catch (err: any) {
      setParseError(err.message || "The Excel file could not be parsed. Please select a valid .xlsx file.");
      setPhase("done");
      return;
    }

    if (rows.length === 0) {
      setParseError("No data rows were found in this file. Please compare the format with the template.");
      setPhase("done");
      return;
    }

    setTotal(rows.length);
    setPhase("importing");

    // Rows that are obviously bad (no MR No, unparseable required date)
    // are reported as errors immediately without hitting the server —
    // everything else goes to the backend in small batches.
    const localResults: RowResult[] = [];
    const toSend: ParsedRow[] = [];
    for (const row of rows) {
      if (!row.mr_no) {
        localResults.push({ rowNumber: row.rowNumber, mr_no: row.mr_no, status: "error", error: "MR No is missing." });
      } else if (row.mr_date === "INVALID") {
        localResults.push({ rowNumber: row.rowNumber, mr_no: row.mr_no, status: "error", error: "The MR Date format could not be understood." });
      } else {
        toSend.push(row);
      }
    }

    const collected: RowResult[] = [...localResults];
    setResults(collected);
    setDone(localResults.length);

    for (let i = 0; i < toSend.length; i += BATCH_SIZE) {
      if (cancelledRef.current) break;
      const batch = toSend.slice(i, i + BATCH_SIZE);
      try {
        const res = await fetch("/api/mr/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ company, rows: batch }),
        });
        const data = await res.json();
        if (!res.ok) {
          for (const row of batch) {
            collected.push({ rowNumber: row.rowNumber, mr_no: row.mr_no, status: "error", error: data.error || "Batch import failed." });
          }
        } else {
          for (const r of data.results || []) {
            collected.push(r);
          }
        }
      } catch (err: any) {
        for (const row of batch) {
          collected.push({ rowNumber: row.rowNumber, mr_no: row.mr_no, status: "error", error: "Network error — could not send the batch." });
        }
      }
      setResults([...collected]);
      setDone(collected.length);
    }

    setPhase("done");
  };

  const successCount = results.filter((r) => r.status === "success").length;
  const errorRows = results.filter((r) => r.status === "error").sort((a, b) => a.rowNumber - b.rowNumber);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // allow re-selecting the same file next time
          if (file) handleFile(file);
        }}
      />
      <button type="button" onClick={openPicker} className={buttonClassName}>
        ⬆ Import from Excel
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="card w-full max-w-lg max-h-[85vh] overflow-y-auto p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="label-eyebrow !mb-1">Import from Excel</p>
                <h2 className="font-display text-lg font-bold text-ink">
                  {companyLabel} ke liye bulk import
                </h2>
                {fileName && <p className="text-xs text-slate mt-0.5">{fileName}</p>}
              </div>
              {phase === "done" && (
                <button type="button" onClick={closeModal} className="text-slate hover:text-ink text-lg leading-none" aria-label="Close">
                  ✕
                </button>
              )}
            </div>

            {phase === "parsing" && (
              <div className="py-8 text-center text-sm text-slate">Parsing file...</div>
            )}

            {parseError && phase === "done" && (
              <div className="mb-4 rounded-lg border border-rust/30 bg-[#FBEDE7] p-3 text-sm text-rust">
                {parseError}
              </div>
            )}

            {(phase === "importing" || (phase === "done" && !parseError)) && (
              <>
                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs text-slate mb-1.5">
                    <span>{done} / {total} rows processed</span>
                    {phase === "importing" && <span>Importing...</span>}
                  </div>
                  <div className="h-2 rounded-full bg-[#EFF5FC] overflow-hidden">
                    <div
                      className="h-full bg-[#1D5E9C] transition-all duration-200"
                      style={{ width: `${total ? (done / total) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                {phase === "done" && (
                  <div className="mb-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-line p-3">
                      <p className="text-xs text-slate">Successful</p>
                      <p className="font-display text-xl font-bold" style={{ color: "#3F5B45" }}>{successCount}</p>
                    </div>
                    <div className="rounded-lg border border-line p-3">
                      <p className="text-xs text-slate">Failed</p>
                      <p className="font-display text-xl font-bold text-rust">{errorRows.length}</p>
                    </div>
                  </div>
                )}

                {errorRows.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-ink mb-1.5">Errors</p>
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-line divide-y divide-line">
                      {errorRows.map((r, i) => (
                        <div key={i} className="px-3 py-2 text-xs">
                          <span className="font-mono font-semibold text-ink">Row {r.rowNumber}</span>
                          {r.mr_no ? <span className="text-slate"> · MR {r.mr_no}</span> : null}
                          <p className="text-rust mt-0.5">{r.error}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {phase === "done" && (
              <div className="flex justify-end gap-2 mt-5">
                <button type="button" onClick={closeModal} className="btn-primary !py-1.5 !px-4 !text-sm">
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

async function parseWorkbook(file: File): Promise<ParsedRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const sheetName =
    wb.SheetNames.find((n) => normalizeHeader(n) === "mrimport") || wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new Error("No sheet was found in this file.");

  const raw: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
  if (raw.length === 0) return [];

  const headerRow = raw[0];
  const colIndexToField: (string | null)[] = headerRow.map((h) => {
    const norm = normalizeHeader(h);
    return HEADER_ALIASES[norm] || null;
  });

  if (!colIndexToField.includes("mr_no")) {
    throw new Error(
      "'MR No' column not found. Download the sample template and check its column headers."
    );
  }

  const rows: ParsedRow[] = [];
  for (let i = 1; i < raw.length; i++) {
    const dataRow = raw[i];
    if (!dataRow || dataRow.every((v) => v === "" || v === null || v === undefined)) continue; // skip blank rows

    const parsed: any = { rowNumber: i + 1 };
    colIndexToField.forEach((field, colIdx) => {
      if (!field) return;
      const cellVal = dataRow[colIdx];
      if (field === "mr_date" || field === "po_date" || field === "satisfactory_date" || field === "invoice_date") {
        parsed[field] = parseCellDate(cellVal);
      } else if (field === "mr_no" || field === "pr_no" || field === "po_no" || field === "invoice_no") {
        parsed[field] = cellVal === "" || cellVal === null || cellVal === undefined ? "" : String(cellVal).trim();
      } else {
        parsed[field] = cellVal;
      }
    });

    rows.push({
      rowNumber: parsed.rowNumber,
      mr_no: parsed.mr_no || "",
      mr_date: parsed.mr_date ?? null,
      pr_no: parsed.pr_no || "",
      po_no: parsed.po_no || "",
      po_date: parsed.po_date ?? null,
      satisfactory_date: parsed.satisfactory_date ?? null,
      invoice_no: parsed.invoice_no || "",
      invoice_date: parsed.invoice_date ?? null,
      location: parsed.location ? String(parsed.location).trim() : "",
      description: parsed.description ? String(parsed.description).trim() : "",
      qty: parsed.qty ?? "",
      rate: parsed.rate ?? "",
      amount: parsed.amount ?? "",
    });
  }

  return rows;
}
