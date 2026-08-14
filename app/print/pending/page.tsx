import { sql } from "@/lib/db";
import { getCompany } from "@/lib/companies";
import { MRRecord, STATUS_LABELS } from "@/lib/types";
import PrintBar from "@/components/PrintBar";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PendingPaymentsPage() {
  const records = (await sql`
    SELECT * FROM mr_records WHERE status != 'paid' ORDER BY mr_date ASC, id ASC
  `) as any as MRRecord[];

  const company = getCompany((records[0] as any)?.company);
  const total = records.reduce((s, r: any) => s + Number(r.total_amount || 0), 0);
  const today = new Date().toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });

  return (
    <div className="app-shell">
      <PrintBar title="Pending Payments Statement" backHref="/" />
      <div className="py-8 px-4 flex justify-center">
        <div className="doc-page pending-statement">
          <div className="pending-header">
            <p className="pending-company">{company.name}</p>
            <p className="pending-tagline">{company.tagline}</p>
            <p className="pending-title">Pending Payments Statement</p>
            <p className="pending-date">As on {today}</p>
          </div>

          <table className="doc-table pending-table">
            <thead>
              <tr>
                <th style={{ width: "5%" }}>S#</th>
                <th style={{ width: "14%" }}>MR No</th>
                <th style={{ width: "14%" }}>PR No</th>
                <th style={{ width: "14%" }}>PO No</th>
                <th style={{ width: "12%" }}>Inv No</th>
                <th style={{ width: "13%" }}>MR Date</th>
                <th style={{ width: "13%" }}>Status</th>
                <th style={{ width: "15%" }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "18px" }}>
                    No pending payments.
                  </td>
                </tr>
              ) : (
                records.map((r: any, i: number) => (
                  <tr key={r.id}>
                    <td style={{ textAlign: "center" }}>{i + 1}</td>
                    <td>{r.mr_no || "—"}</td>
                    <td>{r.pr_no || "—"}</td>
                    <td>{r.po_no || "—"}</td>
                    <td>{r.invoice_no || "—"}</td>
                    <td>{r.mr_date ? String(r.mr_date).slice(0, 10) : "—"}</td>
                    <td>{STATUS_LABELS[r.status as keyof typeof STATUS_LABELS] || r.status}</td>
                    <td style={{ textAlign: "right" }}>
                      Rs. {Number(r.total_amount || 0).toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {records.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={7} style={{ textAlign: "right", fontWeight: 700 }}>
                    Total Pending
                  </td>
                  <td style={{ textAlign: "right", fontWeight: 700 }}>
                    Rs. {total.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
