import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import ExcelJS from "exceljs";
import { STATUS_LABELS, MRStatus } from "@/lib/types";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;

// Full set of columns available for the pending-payments export. Each has
// a stable `key` (used in the ?cols= query param from the UI's column
// checkboxes) plus the Excel header/width and a getter that pulls the
// value out of a DB record row.
type ColumnDef = {
  key: string;
  header: string;
  width: number;
  align: "center" | "right";
  isAmount?: boolean;
  get: (r: any, i: number) => any;
};

const ALL_COLUMNS: ColumnDef[] = [
  { key: "sno", header: "S#", width: 5, align: "center", get: (_r, i) => i + 1 },
  { key: "mr_no", header: "MR No", width: 14, align: "center", get: (r) => r.mr_no || "" },
  { key: "pr_no", header: "PR No", width: 14, align: "center", get: (r) => r.pr_no || "" },
  { key: "po_no", header: "PO No", width: 14, align: "center", get: (r) => r.po_no || "" },
  { key: "invoice_no", header: "Inv No", width: 12, align: "center", get: (r) => r.invoice_no || "" },
  {
    key: "mr_date",
    header: "MR Date",
    width: 13,
    align: "center",
    get: (r) => (r.mr_date ? String(r.mr_date).slice(0, 10) : ""),
  },
  {
    key: "status",
    header: "Status",
    width: 18,
    align: "center",
    get: (r) => STATUS_LABELS[r.status as MRStatus] || r.status || "",
  },
  {
    key: "amount",
    header: "Amount",
    width: 18,
    align: "right",
    isAmount: true,
    get: (r) => Number(r.total_amount || 0),
  },
];

const DEFAULT_COLUMN_KEYS = ALL_COLUMNS.map((c) => c.key);

const FILL_HEADER = "FFBFBFBF";
const FILL_TOTAL = "FFD9D9D9";
const THIN = { style: "thin" as const };
const MEDIUM = { style: "medium" as const };

// A couple of blank rows above and below the table so this can be
// printed straight onto pre-printed letterhead stationery (logo/company
// name space at the top, signature space at the bottom) without a
// company-name band getting in the way.
const TOP_MARGIN_ROWS = 4;

export async function GET(req: NextRequest) {
  try {
    // ?cols=mr_no,po_no,amount — which columns the user ticked in the
    // "pending payments" column-picker on the dashboard. Unknown keys are
    // ignored and the original column order is always preserved. If the
    // param is missing/empty (e.g. a plain click on the download icon),
    // fall back to every column so old links keep working.
    const companyKey = req.nextUrl.searchParams.get("company") || null;
    const colsParam = req.nextUrl.searchParams.get("cols");
    const requestedKeys = colsParam
      ? colsParam.split(",").map((k) => k.trim()).filter(Boolean)
      : DEFAULT_COLUMN_KEYS;
    let COLUMNS = ALL_COLUMNS.filter((c) => requestedKeys.includes(c.key));
    if (COLUMNS.length === 0) COLUMNS = ALL_COLUMNS;
    const LAST_COL = COLUMNS.length;
    const amountColIdx = COLUMNS.findIndex((c) => c.isAmount) + 1; // 0 if no amount column

    const records = (await sql`
      SELECT * FROM mr_records WHERE status != 'paid' AND (${companyKey ?? null}::text IS NULL OR company = ${companyKey ?? null}) ORDER BY mr_date ASC, id ASC
    `) as any[];

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Pending Payments", {
      pageSetup: { orientation: "portrait" },
    });
    ws.columns = COLUMNS.map((c) => ({ width: c.width }));

    const headerRowIdx = TOP_MARGIN_ROWS + 1;
    const headerRow = ws.getRow(headerRowIdx);
    COLUMNS.forEach((c, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = c.header;
      cell.font = { name: "Calibri", size: 11, bold: true };
      cell.alignment = { horizontal: "center", vertical: "center" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL_HEADER } };
      cell.border = {
        left: i === 0 ? MEDIUM : THIN,
        right: i === LAST_COL - 1 ? MEDIUM : THIN,
        top: MEDIUM,
        bottom: THIN,
      };
    });

    let rowIdx = headerRowIdx + 1;
    let total = 0;

    records.forEach((r, i) => {
      const row = ws.getRow(rowIdx);
      total += Number(r.total_amount || 0);

      COLUMNS.forEach((c, ci) => {
        const cell = row.getCell(ci + 1);
        cell.value = c.get(r, i);
        if (c.isAmount) {
          cell.numberFormat = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';
        }
      });

      for (let c = 1; c <= LAST_COL; c++) {
        const cell = row.getCell(c);
        cell.font = { name: "Calibri", size: 10 };
        cell.alignment = { horizontal: c === amountColIdx ? "right" : "center", vertical: "center" };
        cell.border = {
          left: c === 1 ? MEDIUM : THIN,
          right: c === LAST_COL ? MEDIUM : THIN,
          top: THIN,
          bottom: THIN,
        };
      }
      rowIdx++;
    });

    // Total row — if an amount column was picked, show the grand total
    // under it; otherwise just close the table off with a labelled row.
    const totalRow = ws.getRow(rowIdx);
    if (amountColIdx > 0) {
      if (amountColIdx > 1) {
        ws.mergeCells(rowIdx, 1, rowIdx, amountColIdx - 1);
      }
      const labelCell = totalRow.getCell(1);
      labelCell.value = "Total Pending";
      labelCell.font = { name: "Calibri", size: 10, bold: true };
      labelCell.alignment = { horizontal: "right", vertical: "center" };
      const totalCell = totalRow.getCell(amountColIdx);
      totalCell.value = total;
      totalCell.numberFormat = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';
      totalCell.font = { name: "Calibri", size: 10, bold: true };
    } else {
      ws.mergeCells(rowIdx, 1, rowIdx, LAST_COL);
      const labelCell = totalRow.getCell(1);
      labelCell.value = `Total Pending: Rs. ${total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`;
      labelCell.font = { name: "Calibri", size: 10, bold: true };
      labelCell.alignment = { horizontal: "right", vertical: "center" };
    }
    for (let c = 1; c <= LAST_COL; c++) {
      const cell = totalRow.getCell(c);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL_TOTAL } };
      cell.border = {
        left: c === 1 ? MEDIUM : THIN,
        right: c === LAST_COL ? MEDIUM : THIN,
        top: THIN,
        bottom: MEDIUM,
      };
    }

    const buf = await wb.xlsx.writeBuffer();
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, "0");
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const fileName = `Pending Payments ${dd}-${mm}-${today.getFullYear()}.xlsx`;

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
