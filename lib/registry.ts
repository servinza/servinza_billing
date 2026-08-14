import { sql } from "@/lib/db";
import {
  REGISTRY_FIELDS,
  FIELD_LABELS,
  NumberFieldKey,
  COMPANY_SCOPED_FIELDS,
  normalize,
} from "@/lib/numberRules";

export interface RegistryEntry {
  value: string;   // normalized
  field: NumberFieldKey;
  mrId: number;
  company: string | null; // which company this number belongs to
}

/**
 * Pulls EVERY currently-used MR No / PR No / PO No / Invoice No /
 * Quotation No / Comparative Quote No from the database, each tagged with
 * the company that owns it. This full set is pushed to every connected
 * client over socket.io so the browser can flag re-used values instantly
 * (in milliseconds, no round-trip) as someone types — and is also the
 * source of truth the server re-checks against right before any
 * INSERT/UPDATE, so a duplicate can never actually be saved even if a
 * client is offline/stale.
 */
export async function buildRegistry(): Promise<RegistryEntry[]> {
  const records = await sql`
    SELECT id, mr_no, pr_no, po_no, invoice_no, quotation_no, company FROM mr_records
  `;
  const quotes = await sql`
    SELECT cq.mr_id, cq.slot, cq.quote_no, mr.company
    FROM competitor_quotes cq
    JOIN mr_records mr ON mr.id = cq.mr_id
  `;

  const entries: RegistryEntry[] = [];
  for (const r of records as any[]) {
    for (const field of REGISTRY_FIELDS) {
      const v = r[field];
      if (v) entries.push({ value: normalize(v), field, mrId: r.id, company: r.company || null });
    }
  }
  for (const q of quotes as any[]) {
    if (q.quote_no) {
      const field: NumberFieldKey = q.slot === 3 ? "competitor3_quote_no" : "competitor2_quote_no";
      entries.push({ value: normalize(q.quote_no), field, mrId: q.mr_id, company: q.company || null });
    }
  }
  return entries;
}

/**
 * Final server-side gate. Given the set of number fields someone is trying
 * to save for `mrId` (null when creating a new MR), returns an error
 * message if any of them is ALREADY USED for that same field somewhere
 * else in the system.
 *
 * NOTE: fields are NOT checked against each other anymore — e.g. MR No
 * being equal to a PO No, or Comparative Quote II equal to Comparative
 * Quote III, is allowed. Only a straight "this exact field already has
 * this exact value on another record" duplicate is blocked.
 *
 * `companyKey` — the company this record belongs to. For company-scoped
 * fields (Invoice No, Quotation No, both Comparative Quote Nos) only a
 * clash against the SAME company's own number counts as a duplicate —
 * Servin2 Associates and Servin Associates each keep their own numbering series,
 * so "851" can exist once per company. MR No / PR No / PO No are still
 * checked system-wide regardless of company (they're DUHS's own numbers).
 */
export async function findDuplicate(
  candidates: Partial<Record<NumberFieldKey, string>>,
  mrId: number | null,
  companyKey?: string | null
): Promise<string | null> {
  const clean: Partial<Record<NumberFieldKey, string>> = {};
  for (const [k, v] of Object.entries(candidates)) {
    if (v && v.trim()) clean[k as NumberFieldKey] = normalize(v);
  }

  const registry = await buildRegistry();
  for (const [field, value] of Object.entries(clean) as [NumberFieldKey, string][]) {
    const scoped = (COMPANY_SCOPED_FIELDS || []).includes(field);
    for (const entry of registry) {
      if (entry.field !== field) continue;
      if (entry.value !== value) continue;
      if (entry.mrId === mrId) continue; // unchanged own value
      if (scoped && companyKey && entry.company !== companyKey) continue; // different company's own number — not a clash
      return `${FIELD_LABELS[field]} "${value}" already exists. This number cannot be reused.`;
    }
  }

  return null;
}
