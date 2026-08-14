import { getFullMR } from "@/lib/getMR";
import { getCompany } from "@/lib/companies";
import PrintBar from "@/components/PrintBar";
import ComparativeQuoteDoc from "@/components/docs/ComparativeQuoteDoc";
import { notFound } from "next/navigation";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ComparativeQuotePage({
  params,
}: {
  params: { id: string; slot: string };
}) {
  const mr = await getFullMR(params.id);
  if (!mr) return notFound();
  const company = getCompany(mr.company);
  const slotNum = Number(params.slot);
  const competitor = (mr.competitors || []).find((c) => c.slot === slotNum);
  if (!competitor) return notFound();

  const isNesconStyle = slotNum === 2;
  const isAlHabibStyle = !isNesconStyle && mr.company === "zims";

  return (
    <div className="app-shell">
      <PrintBar
        title={`Quotation ${isNesconStyle ? "II" : "III"}${isAlHabibStyle ? " (Al Habib format)" : ""} — ${competitor.vendor_name} — MR# ${mr.mr_no}`}
        backHref={`/mr/${mr.id}`}
      />
      <div className="py-8 px-4">
        <ComparativeQuoteDoc mr={mr} company={company} slotNum={slotNum} />
      </div>
    </div>
  );
}
