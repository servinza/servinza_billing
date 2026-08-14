import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import ExcelJS from "exceljs";
import { getCompany } from "@/lib/companies";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;

// ---- Column layout — must match the reference "Email" sheet exactly ----
// A: S#            B: MR Date        C: MR #          D: PR #
// E: PO #          F: PO Date        G: Satisfactory Date
// H: Invoice Date  I: Description    J: Location
// K: Unit          L: Qty            M: Rates          N: Amount
const COLUMNS: { header: string; width: number }[] = [
  { header: "S # ", width: 3.71 },
  { header: "MR Date", width: 17 },
  { header: "MR #", width: 14.43 },
  { header: "PR #", width: 10.86 },
  { header: "PO # ", width: 11.29 },
  { header: "PO Date", width: 13 },
  { header: "Satisfactory Date", width: 16 },
  { header: "Invoice Date", width: 12 },
  { header: "Description", width: 32.86 },
  { header: "Location", width: 24.43 },
  { header: "Unit", width: 5.57 },
  { header: "Qty", width: 8 },
  { header: "Rates", width: 15.29 },
  { header: "Amount", width: 18.57 },
];
const LAST_COL = COLUMNS.length; // 14 -> "N"
const LAST_COL_LETTER = "N";

// Fills used on the reference sheet (Excel theme "Background 1,
// Darker 25%" / "Darker 15%" greys, and a light-blue company-name band).
const FILL_TITLE = "FFBDD7EE";
const FILL_HEADER = "FFBFBFBF";
const FILL_TOTAL = "FFD9D9D9";

const THIN = { style: "thin" as const };
const MEDIUM = { style: "medium" as const };

function ddmmyyyy(d?: string | Date | null): string {
  if (!d) return "";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()}`;
}

// Sheet-tab style used on the reference file, e.g. "16-1-26"
function tabDate(d: Date): string {
  return `${d.getDate()}-${d.getMonth() + 1}-${String(d.getFullYear()).slice(-2)}`;
}

// Safely turn a DB value into a real Date, or null if it's missing/garbage.
// Without this guard, an empty string or bad value becomes an "Invalid
// Date" — Excel then shows it as a huge negative number / "########"
// instead of leaving the cell blank.
function safeDate(v: any): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d.getTime())) return null;
  // Guard against out-of-range/garbage values that parse but aren't real dates.
  const year = d.getFullYear();
  if (year < 1990 || year > 2100) return null;
  return d;
}

// Safely turn a DB value into a finite number, defaulting to 0 for
// anything blank/garbage so Qty*Rate never produces NaN or a stray
// negative decimal in the Amount column.
function safeNum(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ids = searchParams.get("ids"); // comma separated, optional
    const companyKey = searchParams.get("company") || undefined;

    const records = ids
      ? await sql`SELECT * FROM mr_records WHERE id = ANY(${ids.split(",").map(Number)}) ORDER BY mr_date ASC, id ASC`
      : companyKey
      ? await sql`SELECT * FROM mr_records WHERE company = ${companyKey} ORDER BY mr_date ASC, id ASC`
      : await sql`SELECT * FROM mr_records ORDER BY mr_date ASC, id ASC`;

    const company = getCompany(companyKey || (records[0] as any)?.company);
    const today = new Date();

    const wb = new ExcelJS.Workbook();
    wb.created = today;
    const sheetName = tabDate(today);
    const ws = wb.addWorksheet(sheetName, {
      pageSetup: { orientation: "landscape" },
    });

    ws.columns = COLUMNS.map((c) => ({ width: c.width }));

    // ---- Row 2: company name band ----
    ws.mergeCells(`A2:${LAST_COL_LETTER}2`);
    const nameCell = ws.getCell("A2");
    nameCell.value = company.name;
    nameCell.font = { name: "Calibri", size: 28, bold: true };
    nameCell.alignment = { horizontal: "center", vertical: "center" };
    nameCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL_TITLE } };
    ws.getRow(2).height = 36.75;
    ws.getCell(`A2`).border = { left: MEDIUM, top: THIN, bottom: MEDIUM };
    ws.getCell(`${LAST_COL_LETTER}2`).border = { right: MEDIUM, top: THIN, bottom: MEDIUM };

    // ---- Row 3: "SHEET DATE : dd/mm/yyyy" — always today's (export) date ----
    ws.mergeCells(`A3:${LAST_COL_LETTER}3`);
    const dateCell = ws.getCell("A3");
    dateCell.value = `SHEET DATE : ${ddmmyyyy(today)}`;
    dateCell.font = { name: "Calibri", size: 28, bold: true };
    dateCell.alignment = { horizontal: "center", vertical: "center" };
    ws.getRow(3).height = 36;
    ws.getCell(`A3`).border = { left: MEDIUM, top: MEDIUM };
    ws.getCell(`${LAST_COL_LETTER}3`).border = { right: MEDIUM, top: MEDIUM };

    // ---- Row 4: header row ----
    const headerRow = ws.getRow(4);
    COLUMNS.forEach((c, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = c.header;
      cell.font = { name: "Calibri", size: 11, bold: true };
      cell.alignment = { horizontal: i === 8 ? "left" : "center", vertical: "center" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL_HEADER } };
      cell.border = {
        left: i === 0 ? MEDIUM : THIN,
        right: i === LAST_COL - 1 ? MEDIUM : THIN,
        top: THIN,
        bottom: THIN,
      };
    });

    // ---- Data rows, grouped by MR (merging the per-MR columns) ----
    let sno = 1;
    let rowIdx = 5;
    let grandTotal = 0;

    for (const r of records as any[]) {
      const particulars = await sql`
        SELECT * FROM mr_particulars WHERE mr_id = ${r.id} ORDER BY sr_no ASC
      `;
      const items = (particulars as any[]).length
        ? (particulars as any[])
        : [{ description: r.header_description || "", unit: "Each.", qty: 1, rate: 0 }];

      const startRow = rowIdx;
      const endRow = rowIdx + items.length - 1;

      for (const p of items) {
        const row = ws.getRow(rowIdx);
        const qty = safeNum(p.qty);
        const rate = safeNum(p.rate);
        const amount = qty * rate;
        grandTotal += amount;

        row.getCell(1).value = sno; // S#
        row.getCell(2).value = safeDate(r.mr_date); // MR Date
        row.getCell(3).value = r.mr_no || ""; // MR #
        row.getCell(4).value = r.pr_no || ""; // PR #
        row.getCell(5).value = r.po_no || ""; // PO #
        row.getCell(6).value = safeDate(r.po_date); // PO Date
        row.getCell(7).value = safeDate(r.satisfactory_date); // Satisfactory Date
        row.getCell(8).value = safeDate(r.invoice_date); // Invoice Date
        row.getCell(9).value = p.description || ""; // Description
        row.getCell(10).value = r.location || ""; // Location
        row.getCell(11).value = p.unit || ""; // Unit
        row.getCell(12).value = qty; // Qty
        row.getCell(13).value = rate; // Rates
        row.getCell(14).value = { formula: `M${rowIdx}*L${rowIdx}`, result: amount }; // Amount

        row.getCell(2).numberFormat = "d-mmm-yy";
        row.getCell(6).numberFormat = "d-mmm-yy";
        row.getCell(7).numberFormat = "d-mmm-yy";
        row.getCell(8).numberFormat = "d-mmm-yy";
        row.getCell(13).numberFormat = "0.00";
        row.getCell(14).numberFormat = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';

        for (let c = 1; c <= LAST_COL; c++) {
          const cell = row.getCell(c);
          cell.font = { name: "Calibri", size: c === 9 ? 11 : 10 };
          cell.alignment =
            c === 9
              ? { horizontal: "left", vertical: "center", wrapText: true }
              : { horizontal: "center", vertical: "center" };
          cell.border = {
            left: c === 1 ? MEDIUM : THIN,
            right: c === LAST_COL ? MEDIUM : THIN,
            top: THIN,
            bottom: THIN,
          };
        }

        // Rough auto-height for the wrapped Description column, same
        // effect as the reference file's tall description rows.
        const charsPerLine = 42;
        const lines = Math.max(1, Math.ceil((p.description || "").length / charsPerLine));
        row.height = Math.max(15, lines * 12.75);

        rowIdx++;
      }
      sno++;

      // Merge the per-MR columns (A–H) down the group of particular rows,
      // exactly like the reference sheet merges C7:C9, A15:A18, etc.
      if (endRow > startRow) {
        for (const col of ["A", "B", "C", "D", "E", "F", "G", "H"]) {
          ws.mergeCells(`${col}${startRow}:${col}${endRow}`);
        }
      }
    }

    // ---- Total row ----
    const totalRow = ws.getRow(rowIdx);
    for (let c = 1; c <= LAST_COL; c++) {
      const cell = totalRow.getCell(c);
      cell.border = {
        left: c === 1 ? MEDIUM : THIN,
        right: c === LAST_COL ? MEDIUM : THIN,
        top: THIN,
        bottom: MEDIUM,
      };
      cell.alignment = { horizontal: "center", vertical: "center" };
      cell.font = { name: "Calibri", size: 10 };
    }
    const totalCell = totalRow.getCell(LAST_COL);
    totalCell.value = { formula: `SUM(N5:N${rowIdx - 1})`, result: grandTotal };
    totalCell.numberFormat = '_(* #,##0_);_(* \\(#,##0\\);_(* "-"??_);_(@_)';
    totalCell.font = { name: "Calibri", size: 10, bold: true };
    totalCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL_TOTAL } };
    totalRow.height = 47.25;

    const buf = await wb.xlsx.writeBuffer();
    // Filename always uses TODAY's date (the day the export is actually run).
    const fileDate = ddmmyyyy(today).replace(/\//g, "-"); // dd-mm-yyyy
    const fileName = `Email ${fileDate}.xlsx`;

    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
