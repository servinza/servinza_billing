// Shared helpers for <input type="date"> fields across the app so every
// date picker behaves the same way: defaults to today, and can't go
// before year 2000 or after today (no accidental typo dates like 1902 or
// 2099).

/** Today's date as YYYY-MM-DD, in the browser's local timezone. */
export function todayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Earliest date any date picker in the app should allow. */
export const MIN_DATE = "2000-01-01";
