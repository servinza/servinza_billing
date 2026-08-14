import { getFullMR } from "@/lib/getMR";
import { getCompany } from "@/lib/companies";
import PrintBar from "@/components/PrintBar";
import SatisfactoryDoc from "@/components/docs/SatisfactoryDoc";
import { notFound } from "next/navigation";

// Always fetch fresh data from the DB — without this Next.js will
// statically cache this route/page on first render and keep serving
// stale data (old rates/PR/PO/invoice numbers) after edits.
export const dynamic = "force-dynamic";
export const revalidate = 0;


export default async function SatisfactoryPage({
  params,
}: {
  params: { id: string };
}) {
  const mr = await getFullMR(params.id);
  if (!mr) return notFound();
  const company = getCompany(mr.company);

  return (
    <div className="app-shell">
      <PrintBar title={`Satisfactory — MR# ${mr.mr_no}`} backHref={`/mr/${mr.id}`} />
      <div className="py-8 px-4">
        <SatisfactoryDoc mr={mr} company={company} />
      </div>
    </div>
  );
}
