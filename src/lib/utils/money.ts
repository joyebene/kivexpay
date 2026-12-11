/**
 * All money is handled as integer minor units (cents / pence). Never use floating point for balances.
 * USD, GBP and EUR all have two decimal places, so one parser/formatter serves every supported currency.
 */
export const CURRENCIES = ["USD", "GBP", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_SYMBOL: Record<Currency, string> = { USD: "$", GBP: "£", EUR: "€" };
export const CURRENCY_NAME: Record<Currency, string> = { USD: "US Dollar", GBP: "British Pound", EUR: "Euro" };

export const isCurrency = (v: unknown): v is Currency => typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);

/** Parses a decimal string ("12", "12.5", "12.50") into integer minor units. Throws on anything else. */
export function toMinorUnits(input: string | number): number {
  const str = typeof input === "number" ? input.toFixed(2) : input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) throw new Error("Invalid amount");
  const [whole, frac = ""] = str.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) throw new Error("Invalid amount");
  return minor;
}

export function formatMoney(minor: number, currency: Currency = "USD"): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const major = Math.floor(abs / 100).toLocaleString("en-US");
  return `${sign}${CURRENCY_SYMBOL[currency] ?? ""}${major}.${String(abs % 100).padStart(2, "0")}`;
}

/** Backwards-compatible USD helpers. */
export function dollarsToCents(input: string | number): number {
  try { return toMinorUnits(input); } catch { throw new Error("Invalid USD amount"); }
}
export const formatUSD = (cents: number) => formatMoney(cents, "USD");

/** Percentage fee in basis points (100 bps = 1%), rounded half up, in minor units. */
export function percentFee(amountCents: number, bps: number): number {
  return Math.floor((amountCents * bps + 5000) / 10000);
}
