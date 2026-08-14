import { MRRecord } from "@/lib/types";
import { CompanyProfile } from "@/lib/companies";
import { fmtDate, fmtMoney } from "@/lib/format";
import { numberToWords } from "@/lib/numberToWords";

// Prints the competitor's own quotation letter — the two "comparative
// quotations" attached as evidence alongside the Comparative Statement.
// Slot II follows the "Nescon"-style reference sheet (title QUOTATION,
// "To," + "Yours Obidiently" / "For and on Behalf of"). Slot III follows
// the "Maaz"-style reference sheet (title WORK QUOTATION, "Attention:
// Director" + "Looking forward in anticipation" / "Director,").
// Extracted so it can render standalone
// (app/print/[id]/comparative-quote/[slot]/page.tsx) or inside the
// combined multi-doc print (app/print/combined/page.tsx).
export default function ComparativeQuoteDoc({
  mr,
  company,
  slotNum,
}: {
  mr: MRRecord;
  company: CompanyProfile;
  slotNum: number;
}) {
  const competitor = (mr.competitors || []).find((c) => c.slot === slotNum);
  if (!competitor) return null;

  const particulars = mr.particulars || [];
  const isMultiple = mr.particular_mode === "multiple";
  const topDescription = isMultiple
    ? mr.header_description || ""
    : particulars[0]?.description || mr.header_description || "";
  const qNo = `Q# ${competitor.quote_no || mr.mr_no}`;

  const isNesconStyle = slotNum === 2;
  const isAlHabibStyle = !isNesconStyle && mr.company === "zims";

  const fontClass = isNesconStyle ? "cq-nescon" : isAlHabibStyle ? "cq-alhabib" : "cq-maaz";

  const itemRows = isMultiple
    ? particulars.map((p) => {
        const item = (competitor.items || []).find((it) => it.particular_id === p.id);
        const itemRate = item ? Number(item.rate) : 0;
        return { description: p.description, qty: Number(p.qty), unit: p.unit, rate: itemRate, amount: Number(p.qty) * itemRate };
      })
    : [];
  const totalQty = particulars.reduce((s, p) => s + Number(p.qty), 0) || 1;
  const unit = particulars[0]?.unit || "Each.";
  const singleRate = competitor.amount / totalQty;

  const rows = isMultiple ? itemRows : [{ description: topDescription }];
  const rowCount = rows.length;
  const totalChars = rows.reduce((s, r) => s + (r.description?.length || 0), 0);
  const weight = rowCount + totalChars / 45;
  const sizeClass =
    weight > 140 ? "compact-3xl" :
    weight > 80 ? "compact-2xl" :
    weight > 50 ? "compact-xl" :
    weight > 30 ? "compact-more" :
    weight > 12 ? "compact" : "";
  const closingSpacing =
    weight > 80 ? "mt-4" :
    weight > 50 ? "mt-5" :
    weight > 30 ? "mt-6" :
    "mt-8";
  const signatureSpacing =
    weight > 80 ? "mt-6" :
    weight > 50 ? "mt-9" :
    weight > 30 ? "mt-12" :
    "mt-16";

  return (
    <div className={`doc-page cq-letter ${fontClass} ${sizeClass}`}>
      {isNesconStyle ? (
        <>
          <div className="text-center font-bold text-[1.15em] mb-4">QUOTATION</div>
          <div className="doc-header-plain">
            <div>To,</div>
            <div className="row">
              <div>{company.clientDept}</div>
              <div>Date: {fmtDate(null)}</div>
            </div>
            <div className="row">
              <div>{company.clientName}</div>
              <div>{qNo}</div>
            </div>
          </div>
        </>
      ) : isAlHabibStyle ? (
        <>
          <div className="doc-header-plain font-bold">
            <div>To,</div>
            <div className="row">
              <div>The Project Director</div>
              <div className="underline">Date: {fmtDate(null)}</div>
            </div>
            <div className="row">
              <div>{company.clientDept}</div>
              <div>{company.ntn}</div>
            </div>
            <div className="row">
              <div>{company.clientName}</div>
              <div>{qNo}</div>
            </div>
          </div>
          <div className="text-center font-bold text-[1.15em] mb-4 py-1 border-2 border-black">QUOTATION</div>
        </>
      ) : (
        <div className="doc-header-plain">
          <div className="text-center font-bold text-[1.15em] mb-2">WORK QUOTATION</div>
          <div className="row">
            <div>Attention: Director</div>
            <div>Date: {fmtDate(null)}</div>
          </div>
          <div className="row">
            <div>{company.clientDept}</div>
            <div>{qNo}</div>
          </div>
          <div>{company.clientName}</div>
        </div>
      )}

      {isAlHabibStyle ? (
        <div className="border-[3px] border-black">
          <table className="doc-table cq-alhabib-boxed-table">
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>ITEMIZED DESCRIPTION</th>
                <th style={{ width: "10%" }}>Quantity</th>
                <th style={{ width: "10%" }}>Unit</th>
                <th style={{ width: "16%" }}>Rate</th>
                <th style={{ width: "16%" }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {isMultiple ? (
                itemRows.map((row, i) => (
                  <tr key={i}>
                    <td>{row.description}</td>
                    <td className="text-center">{row.qty}</td>
                    <td className="text-center">{row.unit}</td>
                    <td className="text-right">{fmtMoney(row.rate)}</td>
                    <td className="text-right">{fmtMoney(row.amount)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td>{topDescription}</td>
                  <td className="text-center">{totalQty}</td>
                  <td className="text-center">{unit}</td>
                  <td className="text-right">{fmtMoney(singleRate)}</td>
                  <td className="text-right">{fmtMoney(competitor.amount)}</td>
                </tr>
              )}
              <tr>
                <td colSpan={4} className="font-bold">Total Estimated Cost (Rs.)</td>
                <td className="text-right font-bold">{fmtMoney(competitor.amount)}</td>
              </tr>
            </tbody>
          </table>

          <p className="mt-3 px-3 text-[0.95em]">
            <span className="font-bold">Total Amount in words:</span> ({numberToWords(competitor.amount)})
          </p>

          <div className={`${signatureSpacing} px-3 pb-3 text-[0.98em] text-right`}>
            <div className="ml-auto w-[45%] border-t-2 border-black" />
            <p className="italic">Signature</p>
            <p className="font-bold italic mt-2">(M/S. {competitor.vendor_name} )</p>
          </div>
        </div>
      ) : (
        <>
          <table className="doc-table">
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>
                  {isNesconStyle ? "ITEM" : "Description"}
                </th>
                <th style={{ width: "10%" }}>Quantity</th>
                <th style={{ width: "10%" }}>Unit</th>
                <th style={{ width: "16%" }}>Rate</th>
                <th style={{ width: "16%" }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {isMultiple ? (
                itemRows.map((row, i) => (
                  <tr key={i}>
                    <td>{row.description}</td>
                    <td className="text-center">{row.qty}</td>
                    <td className="text-center">{row.unit}</td>
                    <td className="text-right">{fmtMoney(row.rate)}</td>
                    <td className="text-right">{fmtMoney(row.amount)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td>{topDescription}</td>
                  <td className="text-center">{totalQty}</td>
                  <td className="text-center">{unit}</td>
                  <td className="text-right">{fmtMoney(singleRate)}</td>
                  <td className="text-right">{fmtMoney(competitor.amount)}</td>
                </tr>
              )}
              <tr>
                <td colSpan={4} className="font-bold">Grand Total (Rs.)</td>
                <td className="text-right font-bold">{fmtMoney(competitor.amount)}</td>
              </tr>
            </tbody>
          </table>

          {isNesconStyle ? (
            <>
              <div className={`${closingSpacing} text-[0.98em]`}>
                <p>Yours Obidiently</p>
              </div>
              <div className={`${signatureSpacing} text-[0.98em]`}>
                <p>For and on Behalf of </p>
                <p className="font-bold">{competitor.vendor_name}</p>
              </div>
            </>
          ) : (
            <>
              <div className={`${closingSpacing} text-[0.98em] font-bold`}>
                <p>Looking forward in anticipation</p>
              </div>
              <div className={`${signatureSpacing} text-[0.98em]`}>
                <p>Director,</p>
                <p className="font-bold uppercase">{competitor.vendor_name}</p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
