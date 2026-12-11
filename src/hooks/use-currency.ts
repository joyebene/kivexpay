"use client";
import { useCallback, useEffect, useState } from "react";
import { isCurrency, type Currency } from "@/lib/utils/money";

const KEY = "kx_currency";
/** Selected wallet currency, remembered per browser (a convenience only — the server never trusts it). */
export function useCurrency(): [Currency, (c: Currency) => void] {
  const [currency, set] = useState<Currency>("USD");
  useEffect(() => {
    try { const v = localStorage.getItem(KEY); if (isCurrency(v)) set(v); } catch { /* storage unavailable */ }
  }, []);
  const update = useCallback((c: Currency) => { set(c); try { localStorage.setItem(KEY, c); } catch { /* ignore */ } }, []);
  return [currency, update];
}
