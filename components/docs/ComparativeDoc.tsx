import { MRRecord } from "@/lib/types";
import { CompanyProfile } from "@/lib/companies";
import { fmtDate, fmtMoney } from "@/lib/format";

// Body of the Comparative Statement print page, extracted so it can be
// rendered either on its own (app/print/[id]/comparative/page.tsx) or
// alongside other documents in the combined multi-doc print
// (app/print/combined/page.tsx) — same markup either way, no duplication.
export default function ComparativeDoc({ mr, company }: { mr: MRRecord; company: CompanyProfile }) {
  const isMultiple = mr.particular_mode === "multiple";
  const particulars = mr.particulars || [];
  const competitors = mr.competitors || [];

  const ownTotal = particulars.reduce((s, p) => s + Number(p.qty) * Number(p.rate), 0);
  const slot2 = competitors.find((c) => c.slot === 2);
  const slot3 = competitors.find((c) => c.slot === 3);

  const topDescription = isMultiple
    ? mr.header_description || ""
    : particulars[0]?.description || mr.header_description || "";

  const unitOf = (p?: { qty: number; unit: string }) =>
    p ? `${p.qty} ${p.unit}` : particulars.length ? `${particulars[0].qty} ${particulars[0].unit}` : "—";

  const rateFor = (competitor: typeof slot2, particularId?: number) => {
    if (!competitor) return null;
    const item = (competitor.items || []).find((it) => it.particular_id === particularId);
    return item ? Number(item.rate) : null;
  };

  const rows = isMultiple
    ? particulars.map((p) => {
        const ownRate = Number(p.rate);
        const r2 = rateFor(slot2, p.id);
        const r3 = rateFor(slot3, p.id);
        return {
          description: p.description,
          unit: unitOf(p),
          ownAmount: Number(p.qty) * ownRate,
          amount2: r2 !== null ? Number(p.qty) * r2 : null,
          amount3: r3 !== null ? Number(p.qty) * r3 : null,
        };
      })
    : [
        {
          description: topDescription,
          unit: unitOf(),
          ownAmount: ownTotal,
          amount2: slot2 ? slot2.amount : null,
          amount3: slot3 ? slot3.amount : null,
        },
      ];

  const rowCount = rows.length;
  const totalChars = rows.reduce((s, r) => s + (r.description?.length || 0), 0);
  const weight = rowCount + totalChars / 45;
  const sizeClass =
    weight > 110 ? "compact-3xl" :
    weight > 62 ? "compact-2xl" :
    weight > 42 ? "compact-xl" :
    weight > 28 ? "compact-more" :
    weight > 13 ? "compact" : "";
  const signatureSpacing =
    weight > 110 ? "mt-2" :
    weight > 62 ? "mt-3" :
    weight > 42 ? "mt-4" :
    weight > 28 ? "mt-6" :
    weight > 13 ? "mt-8" : "mt-16";

  const amounts = [
    { name: company.signatureName, amount: ownTotal },
    ...(slot2 ? [{ name: slot2.vendor_name, amount: slot2.amount }] : []),
    ...(slot3 ? [{ name: slot3.vendor_name, amount: slot3.amount }] : []),
  ];
  const lowest = amounts.length ? amounts.reduce((a, b) => (b.amount < a.amount ? b : a)) : null;

  return (
    <div className={`doc-page comparative ${sizeClass}`}>
      <div className="duhs-header">
        <img src="/duhs-logo.png" alt="DUHS" />
        <div className="duhs-title">
          <div className="l1">DOW UNIVERSITY OF HEALTH SCIENCES, KARACHI</div>
          <div className="l2">COMPARATIVE STATEMENT FOR QUOTATIONS</div>
        </div>
      </div>

      <div className="doc-refdate">
        <div>Ref: {mr.ref_no || `DUHS/OJHA/${company.refPrefix}/${new Date().getFullYear()}/S.No:`}</div>
        <div>Date: {fmtDate(null)}</div>
      </div>

      <p className="mt-3 mb-2 font-bold text-[1.02em]">{topDescription}</p>
      <p className="mb-3 text-[0.98em]">
        We have received following three quoted amounts against the above mentioned subject as requested
      </p>

      <table className="doc-table">
        <thead>
          <tr>
            <th rowSpan={3} style={{ width: "5%" }}>S. NO.</th>
            <th style={{ width: "37%" }}></th>
            <th colSpan={2}>I</th>
            <th colSpan={2}>II</th>
            <th colSpan={2}>III</th>
          </tr>
          <tr>
            <th className="text-left normal-case">Name of Service Provide</th>
            <th colSpan={2} className="font-normal normal-case" style={{ fontFamily: company.fontDisplay }}>M/S {company.signatureName}</th>
            <th colSpan={2} className="font-normal normal-case">{slot2 ? `M/S. ${slot2.vendor_name}` : "—"}</th>
            <th colSpan={2} className="font-normal normal-case">{slot3 ? `M/S. ${slot3.vendor_name}` : "—"}</th>
          </tr>
          <tr>
            <th className="text-left normal-case">Description of work</th>
            <th style={{ width: "7%" }}>Unit</th>
            <th style={{ width: "11%" }}>Total</th>
            <th style={{ width: "7%" }}>Unit</th>
            <th style={{ width: "11%" }}>Total</th>
            <th style={{ width: "7%" }}>Unit</th>
            <th style={{ width: "11%" }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td className="text-center">{i + 1}</td>
              <td>{row.description}</td>
              <td className="text-center">{row.unit}</td>
              <td className="text-right">{fmtMoney(row.ownAmount)}</td>
              <td className="text-center">{slot2 ? row.unit : "—"}</td>
              <td className="text-right">{row.amount2 !== null ? fmtMoney(row.amount2) : "—"}</td>
              <td className="text-center">{slot3 ? row.unit : "—"}</td>
              <td className="text-right">{row.amount3 !== null ? fmtMoney(row.amount3) : "—"}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2} className="text-right font-bold">Total Amount</td>
            <td></td>
            <td className="text-right font-bold">{fmtMoney(ownTotal)}</td>
            <td></td>
            <td className="text-right font-bold">{slot2 ? fmtMoney(slot2.amount) : "—"}</td>
            <td></td>
            <td className="text-right font-bold">{slot3 ? fmtMoney(slot3.amount) : "—"}</td>
          </tr>
        </tbody>
      </table>

      <p className="mt-4 text-[0.98em]">
        From above said quoted amounts, M/S {lowest?.name || "—"} lowest quote is approved
      </p>

      <div className={`flex justify-between ${signatureSpacing} text-[0.98em] font-semibold`}>
        <div>Prepared by:</div>
        <div>Reviewed By:</div>
        <div>Approved by</div>
      </div>
      <div className="mt-1">
        <div className="border-t border-black w-56"></div>
        <div className="text-[0.85em]">Procurement/PD Dept/Store Department.</div>
        <div className="text-[0.85em]">(Signature with stamp)</div>
      </div>
    </div>
  );
}
