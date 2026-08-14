import { MRRecord } from "@/lib/types";
import { CompanyProfile } from "@/lib/companies";
import { fmtDate } from "@/lib/format";

// Extracted so it can render standalone (app/print/[id]/satisfactory/page.tsx)
// or inside the combined multi-doc print (app/print/combined/page.tsx).
export default function SatisfactoryDoc({ mr, company }: { mr: MRRecord; company: CompanyProfile }) {
  const isMultiple = mr.particular_mode === "multiple";
  const particulars = mr.particulars || [];

  const topDescription = isMultiple
    ? mr.header_description || ""
    : particulars[0]?.description || mr.header_description || "";

  const rowCount = particulars.length;
  const totalChars = particulars.reduce((s, p) => s + (p.description?.length || 0), 0);
  const weight = rowCount + totalChars / 45;
  const sizeClass =
    weight > 140 ? "compact-3xl" :
    weight > 80 ? "compact-2xl" :
    weight > 50 ? "compact-xl" :
    weight > 30 ? "compact-more" :
    weight > 12 ? "compact" : "";
  const signatureSpacing =
    weight > 80 ? "mt-6" :
    weight > 50 ? "mt-10" :
    weight > 30 ? "mt-14" :
    "mt-16";

  const currentYear = new Date().getFullYear();

  return (
    <div className={`doc-page no-gap satisfactory ${sizeClass}`}>
      <div className="duhs-header">
        <img src="/duhs-logo.png" alt="DUHS" />
        <div className="duhs-title">
          <div className="l1">DOW UNIVERSITY OF HEALTH SCIENCES, KARACHI</div>
          <div className="l2">SATISFACTORY NOTE</div>
        </div>
      </div>

      <div className="doc-refdate-plain">
        <div>Ref: {mr.ref_no || `DUHS/OJHA/${company.refPrefix}/${currentYear}/S.No:`}</div>
        <div>Date: {fmtDate(null)}</div>
      </div>

      <div className="font-bold underline underline-offset-4 uppercase mb-4 mt-2 text-justify leading-snug">
        {topDescription}
      </div>

      <p className="text-[0.98em] mb-4">
        It is certified that the following works have been completed and found satisfactory.
      </p>

      <table className="doc-table">
        <thead>
          <tr>
            <th style={{ width: "8%" }}>Sr. No.</th>
            <th>Particulars</th>
            <th style={{ width: "14%" }}>QTY</th>
            <th style={{ width: "16%" }}>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {particulars.map((p, i) => (
            <tr key={i}>
              <td className="text-center">{String(i + 1).padStart(2, "0")}</td>
              <td>
                {p.description}
                {mr.mr_no ? <> <b>Through MR#</b> <b>{mr.mr_no}</b></> : ""}
              </td>
              <td className="text-center">
                {p.qty} {p.unit}
              </td>
              <td className="text-center font-semibold">Satisfactory</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={`flex justify-between ${signatureSpacing} text-[0.95em]`} style={{ paddingTop: "40px" }}>
        <div className="text-center">
          <div className="border-t border-black w-56 pt-1 font-bold">
            Dow University of Health Sciences
          </div>
        </div>
        <div className="text-center">
          <div className="border-t border-black w-56 pt-1">
            Recipient signature
            <div className="text-[0.85em]">(Signature with stamp)</div>
          </div>
        </div>
      </div>
    </div>
  );
}
