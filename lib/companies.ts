// Add more companies here later — every document template reads from this
// object so adding company #2 will NOT require touching the templates.

export interface CompanyProfile {
  key: string;
  name: string;
  tagline: string;
  address: string;
  phone?: string;
  ntn?: string;
  invoicePrefix: string; // e.g. INV-WSA
  quotationPrefix: string; // e.g. Q-WSA
  fontDisplay: string; // css font-family for the company name on documents
  accent: string; // hex accent used for rules/headers on this company's docs
  refPrefix: string; // e.g. "WS" in "DUHS/OJHA/WS/2026/S.No:" (Satisfactory / Comparative default ref)
  // Exact fields used on the printed formats (as-is from the reference files)
  ceoName: string;
  ceoTitle: string;
  clientAttn: string; // " Director"
  clientDept: string; // "Works and Services Department "
  clientName: string; // "Dow University of Health Sciences, Karachi."
  chequeInFavorOf: string; // "M/S WAQAR & SONS ASSOCIATES"
  signatureName: string; // "Waqar & Sons Associates" (title case, as on the reference signature block)
}

export const COMPANIES: Record<string, CompanyProfile> = {
  waqar: {
    key: "waqar",
    name: "SERVIN2 ASSOCIATES",
    tagline: "General Order Suppliers & Contractors",
    address: "Karachi, Pakistan",
    ntn: "NTN# 4205103-7",
    invoicePrefix: "INV-WSA",
    quotationPrefix: "Q-WSA",
    fontDisplay: "var(--font-display)",
    accent: "#1B2A3A",
    refPrefix: "WS",
    ceoName: "Engr. Shoaib Ahmed Sheikh",
    ceoTitle: "C.E.O",
    clientAttn: " Director",
    clientDept: "Works and Services Department ",
    clientName: "Dow University of Health Sciences, Karachi.",
    chequeInFavorOf: "M/S SERVIN2 ASSOCIATES",
    signatureName: "Servin2 Associates",
  },

  // Second company — same DUHS client, same CEO, own invoice/quotation
  // numbering series and its own accent color so the dashboard and every
  // printed document is unmistakably "Servin Associates" and never mixed up
  // with Servin2.
  zims: {
    key: "zims",
    name: "SERVIN ASSOCIATES",
    tagline: "General Order Suppliers & Contractors",
    address: "Karachi, Pakistan",
    ntn: "NTN# 4205103-7",
    invoicePrefix: "INV-ZMS",
    quotationPrefix: "Q-ZMS",
    fontDisplay: "'KodchiangUPC', 'Cormorant Garamond', serif",
    accent: "#5B3A29",
    refPrefix: "ZMS",
    ceoName: "Engr. Shoaib Ahmed Sheikh",
    ceoTitle: "C.E.O",
    clientAttn: " Director",
    clientDept: "Works and Services Department ",
    clientName: "Dow University of Health Sciences, Karachi.",
    chequeInFavorOf: "M/S SERVIN ASSOCIATES",
    signatureName: "Servin Associates",
  },
};

export function getCompany(key?: string): CompanyProfile {
  return COMPANIES[key || "waqar"] || COMPANIES.waqar;
}

export const COMPANY_LIST: CompanyProfile[] = Object.values(COMPANIES);
