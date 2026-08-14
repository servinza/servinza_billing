import { MRRecord } from "@/lib/types";

export type DocKey =
  | "satisfactory"
  | "invoice"
  | "quotation"
  | "comparative"
  | "quote2"
  | "quote3"
  | "contingent";

export interface DocEntry {
  key: DocKey;
  label: string;
  href: string; // single-doc print route, e.g. for the "Generate Documents" list
}

// Same document set / order everywhere a print list is shown. Quotation II
// / III only ever appear once a competitor quote for that slot has actually
// been saved — a Comparative Statement isn't ready until then, so there's
// nothing to print yet.
export function getDocList(id: number | string, mr: MRRecord): DocEntry[] {
  const c2 = mr.competitors?.find((c) => c.slot === 2);
  const c3 = mr.competitors?.find((c) => c.slot === 3);
  return [
    { key: "satisfactory", label: "Satisfactory", href: `/print/${id}/satisfactory` },
    { key: "invoice", label: "Invoice", href: `/print/${id}/invoice` },
    { key: "quotation", label: "Quotation", href: `/print/${id}/quotation` },
    { key: "comparative", label: "Comparative Statement", href: `/print/${id}/comparative` },
    ...(c2 ? [{ key: "quote2" as const, label: `Quotation II (${c2.vendor_name})`, href: `/print/${id}/comparative-quote/2` }] : []),
    ...(c3 ? [{ key: "quote3" as const, label: `Quotation III (${c3.vendor_name})`, href: `/print/${id}/comparative-quote/3` }] : []),
    { key: "contingent", label: "Contingent Bill", href: `/print/${id}/contingent` },
  ];
}
