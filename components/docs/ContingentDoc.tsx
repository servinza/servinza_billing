import { MRRecord } from "@/lib/types";
import { CompanyProfile } from "@/lib/companies";
import { fmtDate, fmtMoney } from "@/lib/format";
import { numberToWords } from "@/lib/numberToWords";
import AutoFitPage from "@/components/AutoFitPage";

// One continuous bordered voucher (matches the reference XLSX: everything
// from "CONTINGENT BILL" down to "PREPARED BY" sits inside a single
// unbroken box with internal grid lines only where the source has them).
// Extracted so it can render standalone (app/print/[id]/contingent/page.tsx)
// or inside the combined multi-doc print (app/print/combined/page.tsx).
export default function ContingentDoc({ mr, company }: { mr: MRRecord; company: CompanyProfile }) {
  const isMultiple = mr.particular_mode === "multiple";
  const particulars = mr.particulars || [];
  const total = particulars.reduce((s, p) => s + Number(p.qty) * Number(p.rate), 0);

  const topDescription = isMultiple
    ? mr.header_description || ""
    : particulars[0]?.description || mr.header_description || "";

  const refLine = [
    mr.mr_no ? `MR #${mr.mr_no}` : null,
    mr.pr_no ? `PR #${mr.pr_no}` : null,
    mr.po_no ? `P.O #${mr.po_no}` : null,
    mr.invoice_no ? `INV# ${mr.invoice_no}` : null,
  ].filter(Boolean).join(", ");

  return (
    <div className="doc-page contingent">
      <AutoFitPage>
      <div className="text-center font-bold text-[1.15em]">DOW UNIVERSITY OF HEALTH SCIENCES</div>
      <div className="text-center font-bold mb-2">Director Of Works &amp; Services</div>

      <table className="voucher-table">
        <colgroup>
          {Array.from({ length: 12 }).map((_, i) => (
            <col key={i} style={{ width: `${100 / 12}%` }} />
          ))}
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={12} className="v-title">
              CONTINGENT BILL
              <div className="v-subtitle">COMMODITIES / SERVICES</div>
            </td>
          </tr>
          <tr>
            <td colSpan={4}><b>Bill No.</b> </td>
            <td colSpan={4}><b>Dated:</b> {fmtDate(null)}</td>
            <td colSpan={4}><b>Head of A/C:</b> University Dev. Fund</td>
          </tr>
          <tr>
            <td colSpan={10} className="font-bold">
              Description of charge and no. and date of the voucher requiring approval of the
              competent authority for payment.
            </td>
            <td colSpan={2} className="text-center font-bold">Amount (Rs.)</td>
          </tr>
          <tr>
            <td colSpan={10}>
              Cheque to be made in favor of : <b style={{ fontFamily: company.fontDisplay }}>{company.chequeInFavorOf}</b>
            </td>
            <td colSpan={2}></td>
          </tr>

          {isMultiple ? (
            <tr>
              <td colSpan={10} className="v-desc">{topDescription}</td>
              <td colSpan={2} className="text-right align-top">{fmtMoney(total)}</td>
            </tr>
          ) : (
            particulars.map((p, i) => (
              <tr key={i}>
                <td colSpan={10} className="v-desc">{p.description}</td>
                <td colSpan={2} className="text-right align-top">{fmtMoney(Number(p.qty) * Number(p.rate))}</td>
              </tr>
            ))
          )}
          {refLine && (
            <tr>
              <td colSpan={12} className="text-[0.92em] font-bold">({refLine})</td>
            </tr>
          )}

          <tr>
            <td colSpan={12} className="v-row-pad">Deptt. Code:</td>
          </tr>
          <tr>
            <td colSpan={12} className="v-row-pad">Dated: {fmtDate(null)}</td>
          </tr>
          <tr>
            <td colSpan={10} className="font-bold">Total Claim</td>
            <td colSpan={2} className="text-right font-bold">{fmtMoney(total)}</td>
          </tr>
          <tr>
            <td colSpan={4} className="font-bold">Total Amount In Words (Rs.)</td>
            <td colSpan={8}>{numberToWords(total)}</td>
          </tr>

          <tr>
            <td colSpan={12} className="v-plain">
              <p className="mb-2">
                It is certified that the amount of bill has not been drawn before. It is
                certified that the expenditure charged to this bill could not with due regard
                to the interest of the Dow University of Health Sciences, be avoided.
              </p>
              <p className="mb-2">
                It is certified that I have personally checked the comulative total in the
                bill and found it to agree with the total sum of all the attached vouchers/
                Invoices in support of the claim.
              </p>
              <p>
                It is certified that the purchase billed for have been received in good
                order, their quantities are correct and their quality is good, it is
                certified that the rates paid are not in excess of the accepted/ market rates
                and suitable notes of payment have been recorded against indents and invoices
                concerned to prevent double payment.
              </p>
            </td>
          </tr>
          <tr>
            <td colSpan={12} className="v-plain text-right font-bold v-sign-space">
              <div className="v-sign-line"></div>
              Signature &amp; Stamp
            </td>
          </tr>

          <tr>
            <td colSpan={12} className="text-center font-bold" style={{ background: "#EFEDE6" }}>
              FOR USE IN FINANCE DIRECTORATE ( DUHS )
            </td>
          </tr>
          <tr>
            <td colSpan={12} className="text-center font-bold">DOW UNIVERSITY OF HEALTH SCIENCES KARACHI</td>
          </tr>
          <tr>
            <td colSpan={12} className="text-center font-bold">RECOMMENDATION NOTE FINANCE DIRECTORATE CAMP OFFICE</td>
          </tr>
          <tr>
            <td colSpan={6} className="font-bold">ACCOUNT CODE:</td>
            <td colSpan={6} className="font-bold">INSTITUTION:</td>
          </tr>
          <tr>
            <td colSpan={12}><b>PAID TO:</b> <b style={{ fontFamily: company.fontDisplay }}>{company.chequeInFavorOf}</b></td>
          </tr>
          <tr>
            <td colSpan={12} className="font-bold">
              CHECKED AND RECOMMENDED FOR PROCESSING OF PAYMENT OF
            </td>
          </tr>
          <tr>
            <td colSpan={3} className="font-bold">Gross Amount Rs. {fmtMoney(total)}</td>
            <td colSpan={3} className="font-bold">
              Less: Income Tax Rs.
              <br />4.5%______ 6.5%______ 10%______
            </td>
            <td colSpan={3} className="font-bold">Less: Sales tax Rs.<br />______</td>
            <td colSpan={3} className="font-bold">Net Amount Rs.<br />______</td>
          </tr>
          <tr>
            <td colSpan={3} className="text-center v-plain">CHIEF COORDINATOR<br />DATED:<div className="v-sign-space"></div></td>
            <td colSpan={3} className="text-center v-plain">ASST. ACCOUNTS OFFICER<br />DATED:<div className="v-sign-space"></div></td>
            <td colSpan={3} className="text-center v-plain">INTERNAL AUDITOR<br />DATED:<div className="v-sign-space"></div></td>
            <td colSpan={3} className="text-center v-plain">DIRECTOR FINANCE<br />DATED:<div className="v-sign-space"></div></td>
          </tr>
          <tr>
            <td colSpan={12} className="v-plain">
              <p>PAID TO:</p>
              <p className="mt-3">
                This payment is made only after the expenditure is authorized by the
                Registrar and Vice Chancellor in the relevant columns of the Payment Voucher.
              </p>
              <p className="text-right mt-4 font-semibold">PREPARED BY:</p>
            </td>
          </tr>
        </tbody>
      </table>
      </AutoFitPage>
    </div>
  );
}
