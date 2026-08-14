// Shared rules for MR No / PR No / PO No / Invoice No / Quotation No /
// Comparative Quote Nos. Used on BOTH the client (instant, socket.io-driven
// feedback) and the server (final, unbypassable guard before any INSERT).

export type NumberFieldKey =
  | "mr_no"
  | "pr_no"
  | "po_no"
  | "invoice_no"
  | "quotation_no"
  | "competitor2_quote_no"
  | "competitor3_quote_no";

export const FIELD_LABELS: Record<NumberFieldKey, string> = {
  mr_no: "MR No",
  pr_no: "PR No",
  po_no: "PO No",
  invoice_no: "Invoice No",
  quotation_no: "Quotation No",
  competitor2_quote_no: "Comparative Quotation No (II)",
  competitor3_quote_no: "Comparative Quotation No (III)",
};

// Every field that participates in the shared "already used" pool — used to
// build the live/server registry that the duplicate check runs against.
// NOTE: there is NO restriction anymore on these fields matching each other
// (e.g. MR No == PO No is fine). The only thing checked is whether a value
// already exists somewhere (same field, same value, different record).
export const REGISTRY_FIELDS: NumberFieldKey[] = [
  "mr_no",
  "pr_no",
  "po_no",
  "invoice_no",
  "quotation_no",
];

// MR No / PR No / PO No are issued by DUHS itself and apply to the whole
// file regardless of which vendor company is doing the work, so they stay
// unique across BOTH companies. Invoice No / Quotation No / both
// Comparative Quotation Nos are each company's OWN numbering series (each
// company keeps its own INV-WSA-xxx / INV-ZMS-xxx sequence, etc.) — so the
// same plain number is allowed to exist once per company instead of once
// system-wide. Duplicate checks and auto-suggested next numbers for these
// fields are scoped to the record's own company.
export const COMPANY_SCOPED_FIELDS: NumberFieldKey[] = [
  "invoice_no",
  "quotation_no",
  "competitor2_quote_no",
  "competitor3_quote_no",
];

// Minimum digit requirement per field. MR No and PO No stay at 6; PR No is
// lowered to 5 — a lot of the old (pre-app) PR numbers are only 5 digits,
// and the 6-digit rule was rejecting those as errors. Invoice No,
// Quotation No, and both Comparative Quotation Nos have NO minimum.
export const MIN_DIGIT_REQUIREMENTS: Partial<Record<NumberFieldKey, number>> = {
  mr_no: 6,
  pr_no: 5,
  po_no: 6,
};

/** At least `min` numbers (digits) are required — dashes allowed but don't count. */
export function hasMinDigits(value: string, min: number): boolean {
  const digitsOnly = (value || "").replace(/[^0-9]/g, "");
  return digitsOnly.length >= min;
}

/**
 * Format check — only enforced for MR No / PR No / PO No, each against its
 * own minimum (see MIN_DIGIT_REQUIREMENTS). Invoice No, Quotation No, and
 * the Comparative Quotation Nos have no minimum-length restriction.
 */
export function formatError(field: NumberFieldKey, value: string): string | null {
  const v = (value || "").trim();
  if (!v) return null; // empty is handled by required-field checks elsewhere
  const min = MIN_DIGIT_REQUIREMENTS[field];
  if (min == null) return null;
  if (!hasMinDigits(v, min)) {
    return `This number must be at least ${min} digits.`;
  }
  return null;
}

/** Normalize for equality comparisons (case/space-insensitive). */
export function normalize(value: string): string {
  return (value || "").trim().toUpperCase();
}

// Baseline numbers from before this app existed (last manually-issued
// number for each sequence), kept PER COMPANY since Invoice No / both
// Comparative Quote Nos are now each company's own series. Auto-suggestions
// start counting up from the record's own company's baseline.
export const NUMBER_SEQUENCE_BASELINE: Record<string, Partial<Record<NumberFieldKey, number>>> = {
  waqar: {
    invoice_no: 809,
    competitor2_quote_no: 801,
    competitor3_quote_no: 801,
  },
  zims: {
    invoice_no: 610,
    competitor2_quote_no: 892,
    competitor3_quote_no: 892,
  },
};

/**
 * Suggests the next number in a sequence for a given field: starts just
 * above the baseline and returns the first number NOT already used
 * anywhere in the registry — so if a number was skipped/missed earlier
 * (e.g. 813 never got entered while 814+ did), that gap is offered first
 * before continuing past the highest number seen. Purely a suggestion —
 * the field stays fully editable/clearable (e.g. to backfill old records
 * with their real historical number, including 0 or blank).
 */
export function computeNextNumber(
  entries: { value: string; field: NumberFieldKey; company?: string | null }[],
  field: NumberFieldKey,
  companyKey?: string | null
): number | null {
  const baseline = NUMBER_SEQUENCE_BASELINE[companyKey || "waqar"]?.[field];
  if (baseline == null) return null;

  const scoped = (COMPANY_SCOPED_FIELDS || []).includes(field);
  const used = new Set<number>();
  for (const e of entries) {
    if (e.field !== field) continue;
    if (scoped && companyKey && e.company !== companyKey) continue; // other company's number, doesn't block this one
    if (/^\d+$/.test(e.value)) used.add(parseInt(e.value, 10));
  }

  let n = baseline + 1;
  while (used.has(n)) n++;
  return n;
}
