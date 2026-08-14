// Generates public/templates/MR-Import-Template.xlsx — the sample file
// users download from the "Import from Excel" button so they can see the
// exact column headers/format expected before filling in real data.
//
// Re-run with: node scripts/generate-mr-import-template.js

const path = require("path");
const ExcelJS = require("exceljs");

const COLUMNS = [
  { header: "MR No", key: "mr_no", width: 14 },
  { header: "MR Date", key: "mr_date", width: 14 },
  { header: "PR No", key: "pr_no", width: 14 },
  { header: "PO No", key: "po_no", width: 14 },
  { header: "PO Date", key: "po_date", width: 14 },
  { header: "Satisfactory Date", key: "satisfactory_date", width: 17 },
  { header: "Invoice No", key: "invoice_no", width: 14 },
  { header: "Invoice Date", key: "invoice_date", width: 14 },
  { header: "Location", key: "location", width: 22 },
  { header: "Description", key: "description", width: 40 },
  { header: "Qty", key: "qty", width: 8 },
  { header: "Rate", key: "rate", width: 12 },
  { header: "Amount", key: "amount", width: 14 },
];

const REQUIRED_COLS = new Set(["MR No"]);

const SAMPLE_ROWS = [
  {
    mr_no: "202601",
    mr_date: "05/01/2026",
    pr_no: "310045",
    po_no: "",
    po_date: "",
    satisfactory_date: "",
    invoice_no: "",
    invoice_date: "",
    location: "Ojha Campus, Store",
    description: "Supply of stationery items as per attached list",
    qty: 1,
    rate: 45000,
    amount: 45000,
  },
  {
    mr_no: "202602",
    mr_date: "08/01/2026",
    pr_no: "310046",
    po_no: "PO-9981",
    po_date: "12/01/2026",
    satisfactory_date: "20/01/2026",
    invoice_no: "",
    invoice_date: "",
    location: "Ojha Campus, IT Department",
    description: "Supply and installation of networking cable (Cat 6), 500 meters",
    qty: 500,
    rate: 85,
    amount: 42500,
  },
  {
    mr_no: "202603",
    mr_date: "15/01/2026",
    pr_no: "",
    po_no: "",
    po_date: "",
    satisfactory_date: "",
    invoice_no: "",
    invoice_date: "",
    location: "",
    description: "Repair and servicing of split air conditioner units (x3)",
    qty: 3,
    rate: 12000,
    amount: 36000,
  },
];

async function main() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("MR Import");

  ws.columns = COLUMNS.map((c) => ({ key: c.key, width: c.width }));

  // Header row
  const headerRow = ws.getRow(1);
  COLUMNS.forEach((c, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = c.header;
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "center" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: REQUIRED_COLS.has(c.header) ? "FF8C4A34" : "FF1D5E9C" },
    };
    cell.border = {
      top: { style: "thin" }, bottom: { style: "thin" },
      left: { style: "thin" }, right: { style: "thin" },
    };
  });
  headerRow.height = 20;

  // Example rows
  SAMPLE_ROWS.forEach((row, idx) => {
    const r = ws.getRow(idx + 2);
    COLUMNS.forEach((c, i) => {
      const cell = r.getCell(i + 1);
      cell.value = row[c.key] === "" ? null : row[c.key];
      cell.alignment = {
        horizontal: ["qty", "rate", "amount"].includes(c.key) ? "right" : "left",
        vertical: "center",
        wrapText: c.key === "description",
      };
      cell.border = {
        top: { style: "thin" }, bottom: { style: "thin" },
        left: { style: "thin" }, right: { style: "thin" },
      };
    });
    r.height = 30;
  });

  // Notes sheet explaining the format
  const notes = wb.addWorksheet("Read Me First");
  notes.columns = [{ width: 100 }];
  const lines = [
    "Servinza Billing — Import from Excel: File Format Guide",
    "",
    "1. Only the 'MR Import' sheet's data gets imported. Keep the column headers exactly as they are — do not rename or reorder them.",
    "",
    "REQUIRED columns (leaving these blank will skip that row):",
    "  - MR No        : a number with at least 6 digits",
    "",
    "OPTIONAL columns (can be left blank, and filled in later via edit in the app):",
    "  - MR Date      : in dd/mm/yyyy format (or an Excel date cell) — if given the format is checked, if not given the row is not skipped",
    "  - PR No, PO No, PO Date, Satisfactory Date, Invoice No, Invoice Date, Location",
    "  - Description  : combined/lump-sum description (particulars are not split at this stage)",
    "  - Qty, Rate    : if both are given, Amount = Qty x Rate is calculated",
    "  - Amount       : if only Amount is given and Rate is blank, Rate is automatically derived as Amount / Qty",
    "",
    "2. Whichever company is filtered/selected on the dashboard at import time is applied to every record in the whole file — a separate 'Company' column is not required in this file.",
    "",
    "3. Rows with a duplicate MR No / PR No / PO No / Invoice No are automatically rejected (same as with manual entry).",
    "",
    "4. After the import, a summary is shown: how many rows succeeded, how many failed (and why).",
  ];
  lines.forEach((line, i) => {
    const cell = notes.getCell(`A${i + 1}`);
    cell.value = line;
    if (i === 0) cell.font = { bold: true, size: 13 };
    cell.alignment = { wrapText: true, vertical: "top" };
  });

  const outPath = path.join(__dirname, "..", "public", "templates", "MR-Import-Template.xlsx");
  await wb.xlsx.writeFile(outPath);
  console.log("Template written to", outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
