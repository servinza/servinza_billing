// Converts a number to words in the Indian/Pakistani numbering style
// (Lac / Crore) used on contingent bills — e.g. 125000 -> "One Lac Twenty
// Five Thousand Rupees Only"

const ones = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const tens = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
];

function twoDigits(n: number): string {
  if (n < 20) return ones[n];
  return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
}

function threeDigits(n: number): string {
  if (n < 100) return twoDigits(n);
  const rem = n % 100;
  return ones[Math.floor(n / 100)] + " Hundred" + (rem ? " " + twoDigits(rem) : "");
}

export function numberToWords(amount: number): string {
  const num = Math.round(amount);
  if (num === 0) return "Zero Rupees Only";

  let n = num;
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lac = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = n;

  const parts: string[] = [];
  if (crore) parts.push(threeDigits(crore) + " Crore");
  if (lac) parts.push(threeDigits(lac) + " Lac");
  if (thousand) parts.push(threeDigits(thousand) + " Thousand");
  if (hundred) parts.push(threeDigits(hundred));

  return parts.join(" ") + " Rupees Only";
}
