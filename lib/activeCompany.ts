"use client";

// Which company's dashboard/documents are currently active on this
// browser. Stored in localStorage (client-only, per device) — every
// document template already reads the actual company off each MR record
// (`mr.company`) in the database, this is only used to (a) pre-select the
// company on the "New MR" form and (b) filter the dashboard list/stats.

export const ACTIVE_COMPANY_KEY = "dow_active_company";
export const ACTIVE_COMPANY_EVENT = "dow-active-company-change";

export function getActiveCompany(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_COMPANY_KEY);
}

export function setActiveCompany(key: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACTIVE_COMPANY_KEY, key);
  window.dispatchEvent(new Event(ACTIVE_COMPANY_EVENT));
}

export function clearActiveCompany() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACTIVE_COMPANY_KEY);
  window.dispatchEvent(new Event(ACTIVE_COMPANY_EVENT));
}
