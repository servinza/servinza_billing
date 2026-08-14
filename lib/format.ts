export function fmtDate(d?: string | null): string {
  if (!d) return "________";
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function fmtMoney(n?: number | null): string {
  const v = Number(n || 0);
  return v.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtMoneyShort(n?: number | null): string {
  const v = Number(n || 0);
  return v.toLocaleString("en-PK", { maximumFractionDigits: 0 });
}
