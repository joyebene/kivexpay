/** All money is handled as integer cents. Never use floating point for balances. */
export function dollarsToCents(input: string | number): number {
  const str = typeof input === "number" ? input.toFixed(2) : input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) throw new Error("Invalid USD amount");
  const [whole, frac = ""] = str.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export function formatUSD(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString("en-US");
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, "0")}`;
}

/** Percentage fee in basis points (100 bps = 1%), rounded half up, in cents. */
export function percentFee(amountCents: number, bps: number): number {
  return Math.floor((amountCents * bps + 5000) / 10000);
}
