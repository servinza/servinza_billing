import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { notifyRegistryUpdate } from "@/lib/socket";
import { findDuplicate } from "@/lib/registry";
import { formatError } from "@/lib/numberRules";
import { getCompany } from "@/lib/companies";

// Always fetch fresh data from the DB — same reasoning as the other MR
// routes: without this Next.js can cache and serve stale duplicate-check
// results.
export const dynamic = "force-dynamic";
export const revalidate = 0;

// Excel rows arrive with dates already normalized to "YYYY-MM-DD" strings
// by the client (see components/ImportExcelButton.tsx). This just confirms
// the string is a real, sane calendar date before it touches the DB.
function isValidISODate(v: any): boolean {
  if (!v || typeof v !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v);
  if (isNaN(d.getTime())) return false;
  const year = d.getFullYear();
  return year >= 2000 && year <= 2100;
}

interface ImportRow {
  rowNumber: number;
  mr_no?: string;
  mr_date?: string | null; // ISO or null or "INVALID"
  pr_no?: string;
  po_no?: string;
  po_date?: string | null;
  satisfactory_date?: string | null;
  invoice_no?: string;
  invoice_date?: string | null;
  location?: string;
  description?: string;
  qty?: number | string;
  rate?: number | string;
  amount?: number | string;
}

// One row = one mr_records entry (particular_mode = 'single') + one
// mr_particulars entry. Rows are processed sequentially (not in parallel)
// so that duplicate-number checks and MR No collisions WITHIN the same
// batch are also caught correctly — each check queries the DB fresh, and
// a row's own INSERT commits before the next row's check runs.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { company, rows } = body as { company?: string; rows?: ImportRow[] };

    if (!company) {
      return NextResponse.json({ error: "Company is required." }, { status: 400 });
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "No rows to import." }, { status: 400 });
    }

    const companyKey = getCompany(company).key;
    const results: {
      rowNumber: number;
      mr_no?: string;
      status: "success" | "error";
      error?: string;
      id?: number;
    }[] = [];

    for (const row of rows) {
      const rowNumber = row.rowNumber;
      const mr_no = String(row.mr_no || "").trim();

      try {
        if (!mr_no) {
          results.push({ rowNumber, mr_no, status: "error", error: "MR No is missing." });
          continue;
        }

        const fmtErr = formatError("mr_no", mr_no);
        if (fmtErr) {
          results.push({ rowNumber, mr_no, status: "error", error: `MR No: ${fmtErr}` });
          continue;
        }

        // MR Date is optional (like the other date fields below) — Excel
        // imports often don't have it yet. Only reject if a value WAS
        // given but doesn't parse as a real date; blank is fine.
        const mrDateToStore = row.mr_date && isValidISODate(row.mr_date) ? row.mr_date : null;

        // Optional date fields — only checked if the cell wasn't blank.
        const optionalDateFields: [keyof ImportRow, string][] = [
          ["mr_date", "MR Date"],
          ["po_date", "PO Date"],
          ["satisfactory_date", "Satisfactory Date"],
          ["invoice_date", "Invoice Date"],
        ];
        let badDateLabel: string | null = null;
        for (const [key, label] of optionalDateFields) {
          const v = row[key];
          if (v === "INVALID") { badDateLabel = label; break; }
          if (v && !isValidISODate(v as string)) { badDateLabel = label; break; }
        }
        if (badDateLabel) {
          results.push({ rowNumber, mr_no, status: "error", error: `${badDateLabel} format could not be understood.` });
          continue;
        }

        const pr_no = row.pr_no ? String(row.pr_no).trim() : "";
        const po_no = row.po_no ? String(row.po_no).trim() : "";
        const invoice_no = row.invoice_no ? String(row.invoice_no).trim() : "";

        let numFmtErr: string | null = null;
        for (const [field, value, label] of [
          ["pr_no", pr_no, "PR No"],
          ["po_no", po_no, "PO No"],
        ] as const) {
          if (value) {
            const err = formatError(field, value);
            if (err) { numFmtErr = `${label}: ${err}`; break; }
          }
        }
        if (numFmtErr) {
          results.push({ rowNumber, mr_no, status: "error", error: numFmtErr });
          continue;
        }

        // Duplicate check — same rules as the manual entry form. Checked
        // fresh against the DB for every row so duplicates *within* this
        // same Excel file are also caught (not just against old records).
        const candidates: Record<string, string> = { mr_no };
        if (pr_no) candidates.pr_no = pr_no;
        if (po_no) candidates.po_no = po_no;
        if (invoice_no) candidates.invoice_no = invoice_no;
        const dupErr = await findDuplicate(candidates as any, null, companyKey);
        if (dupErr) {
          results.push({ rowNumber, mr_no, status: "error", error: dupErr });
          continue;
        }

        let qty = row.qty !== undefined && row.qty !== null && String(row.qty).trim() !== ""
          ? Number(row.qty) : 1;
        let rate = row.rate !== undefined && row.rate !== null && String(row.rate).trim() !== ""
          ? Number(row.rate) : 0;
        const amountGiven = row.amount !== undefined && row.amount !== null && String(row.amount).trim() !== ""
          ? Number(row.amount) : null;

        if (Number.isNaN(qty) || Number.isNaN(rate) || (amountGiven !== null && Number.isNaN(amountGiven))) {
          results.push({ rowNumber, mr_no, status: "error", error: "Qty, Rate, or Amount is not a number." });
          continue;
        }

        // If Rate wasn't given but Amount was, back-calculate the rate
        // from Amount / Qty so the stored qty*rate still matches Amount.
        if (rate === 0 && amountGiven !== null && qty) {
          rate = amountGiven / qty;
        }

        const description = row.description ? String(row.description).trim() : "";
        const totalAmount = qty * rate;

        const [record] = await sql`
          INSERT INTO mr_records
            (mr_no, mr_date, location, particular_mode, company, status, total_amount,
             pr_no, po_no, po_date, satisfactory_date, invoice_no, invoice_date)
          VALUES
            (${mr_no}, ${mrDateToStore}, ${row.location || null}, 'single', ${companyKey}, 'mr_received', ${totalAmount},
             ${pr_no || null}, ${po_no || null}, ${row.po_date || null}, ${row.satisfactory_date || null},
             ${invoice_no || null}, ${row.invoice_date || null})
          RETURNING id
        `;

        await sql`
          INSERT INTO mr_particulars (mr_id, sr_no, description, unit, qty, rate)
          VALUES (${record.id}, 1, ${description}, 'Each.', ${qty}, ${rate})
        `;

        results.push({ rowNumber, mr_no, status: "success", id: record.id });
      } catch (err: any) {
        results.push({ rowNumber, mr_no, status: "error", error: err.message || "The row could not be imported." });
      }
    }

    await notifyRegistryUpdate();

    return NextResponse.json({ results });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
