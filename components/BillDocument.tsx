import { MRRecord } from "@/lib/types";
import { CompanyProfile } from "@/lib/companies";
import { fmtMoney } from "@/lib/format";

// Matches the reference INVOICE / QUOTATION sheets exactly (as-is):
//  Director / Works and Services Department            NTN# ...
//  Dow University of Health Sciences, Karachi.          <doc no>
//              INVOICE / QUOTATION
//  DESCRIPTION OF WORK | UNIT | QTY | Rate | Amount
//  ...rows...
//  Grand Total (RS/-)
//  If you have further queries please let us know
//  Looking forward to have long term and pleasant buisness relationship with you
//  Best Regards,
//  <ceo name> / <ceo title> / <company name>
export default function BillDocument({
  mr,
  company,
  kind,
}: {
  mr: MRRecord;
  company: CompanyProfile;
  kind: "invoice" | "quotation";
}) {
  const particulars = mr.particulars || [];
  const total = particulars.reduce((s, p) => s + Number(p.qty) * Number(p.rate), 0);
  // Doc number is always PREFIX-<user's entered number>-<current year> — the
  // user only ever types the middle number (e.g. "851"); the INV-WSA/Q-WSA
  // prefix and the year are built in here via the current-year function, so
  // the year always stays up to date on its own. Falls back to the MR
  // number only when no invoice/quotation number has been entered yet.
  const currentYear = new Date().getFullYear();
  const docNo = kind === "invoice"
    ? `${company.invoicePrefix}-${mr.invoice_no || mr.mr_no}-${currentYear}`
    : `${company.quotationPrefix}-${mr.quotation_no || mr.mr_no}-${currentYear}`;

  // Pick a compression tier from BOTH the row count and the total amount of
  // description text — a single very long description can overflow the
  // page just as easily as many short rows can. `weight` is rows + roughly
  // one "row's worth" of extra wrapping for every ~45 characters of
  // description. This letterhead page keeps its normal top/bottom gap
  // (for the pre-printed stationery) regardless of tier — only font size,
  // table padding and the closing/signature spacing shrink, so any number
  // of particulars still lands on one A4 sheet instead of a second page.
  const rowCount = particulars.length;
  const totalChars = particulars.reduce((s, p) => s + (p.description?.length || 0), 0);
  const weight = rowCount + totalChars / 45;
  const sizeClass =
    weight > 140 ? "compact-3xl" :
    weight > 80 ? "compact-2xl" :
    weight > 50 ? "compact-xl" :
    weight > 30 ? "compact-more" :
    weight > 12 ? "compact" : "";
  const closingSpacing =
    weight > 80 ? "mt-3" :
    weight > 50 ? "mt-4" :
    weight > 30 ? "mt-5" :
    "mt-6";
  const signatureSpacing =
    weight > 80 ? "mt-6" :
    weight > 50 ? "mt-9" :
    weight > 30 ? "mt-12" :
    "mt-16";

  return (
    <div className={`doc-page bill ${sizeClass}`}>
      <div className="doc-header-plain">
        <div>{company.clientAttn}</div>
        <div className="row">
          <div>{company.clientDept}</div>
          <div>{company.ntn}</div>
        </div>
        <div className="row">
          <div>{company.clientName}</div>
          <div className="font-mono">{docNo}</div>
        </div>
      </div>

      <div className="text-center font-bold text-[1.15em] mb-3">
        {kind === "invoice" ? "INVOICE" : "QUOTATION"}
      </div>

      <table className="doc-table">
        <thead>
          <tr>
            <th style={{ textAlign: "left" }}>DESCRIPTION OF WORK</th>
            <th style={{ width: "10%" }}>UNIT</th>
            <th style={{ width: "8%" }}>QTY</th>
            <th style={{ width: "16%" }}>Rate</th>
            <th style={{ width: "16%" }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {particulars.map((p, i) => (
            <tr key={i}>
              <td>{p.description}</td>
              <td className="text-center">{p.unit}</td>
              <td className="text-center">{p.qty}</td>
              <td className="text-right">{fmtMoney(p.rate)}</td>
              <td className="text-right">{fmtMoney(Number(p.qty) * Number(p.rate))}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={4} className="font-bold">Grand Total (RS/-)</td>
            <td className="text-right font-bold">{fmtMoney(total)}</td>
          </tr>
        </tbody>
      </table>

      <div className={`${closingSpacing} text-[0.98em]`}>
        <p>If you have further queries please let us know </p>
        <p>Looking forward to have long term and pleasant buisness relationship with you</p>
        <p>Best Regards,</p>
      </div>

      <div className={`${signatureSpacing} text-[0.98em]`} style={{ fontFamily: company.fontDisplay }}>
        <p className="font-bold">{company.ceoName}</p>
        <p>{company.ceoTitle}</p>
        <p className="font-bold">{company.signatureName}</p>
      </div>
    </div>
  );
}
