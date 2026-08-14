export type ParticularMode = "single" | "multiple";

export type MRStatus =
  | "mr_received"
  | "satisfactory_done"
  | "po_received"
  | "invoice_generated"
  | "paid";

export interface Particular {
  id?: number;
  sr_no: number;
  description: string;
  unit: string;
  qty: number;
  rate: number;
  amount?: number;
}

export interface CompetitorItem {
  id?: number;
  particular_id: number;
  rate: number;
}

export interface CompetitorQuote {
  id?: number;
  vendor_name: string;
  quote_no?: string;
  amount: number;
  slot: number; // 2 or 3
  items?: CompetitorItem[]; // per-particular rates, used when particular_mode = 'multiple'
}

export interface MRRecord {
  id?: number;
  mr_no: string;
  mr_date: string | null;
  ref_no?: string;
  location?: string;
  particular_mode: ParticularMode;
  header_description?: string;
  pr_no?: string;
  po_no?: string;
  po_date?: string;
  satisfactory_date?: string;
  invoice_no?: string;
  invoice_date?: string;
  quotation_no?: string;
  company: string;
  status: MRStatus;
  total_amount?: number;
  particulars?: Particular[];
  competitors?: CompetitorQuote[];
  created_at?: string;
  updated_at?: string;
}

export const STATUS_LABELS: Record<MRStatus, string> = {
  mr_received: "MR Received",
  satisfactory_done: "Satisfactory Done",
  po_received: "PO Received",
  invoice_generated: "Invoice Generated",
  paid: "Paid / Cleared",
};

export const STATUS_ORDER: MRStatus[] = [
  "mr_received",
  "satisfactory_done",
  "po_received",
  "invoice_generated",
  "paid",
];
