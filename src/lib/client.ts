"use client";
import { formatMoney, type Currency } from "@/lib/utils/money";
export type { Currency };

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public issues?: { path: string; message: string }[]) { super(message); }
}

export async function apiFetch<T = unknown>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(url, { ...rest, headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers }, body: json !== undefined ? JSON.stringify(json) : rest.body, credentials: "same-origin" });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    const data = type.includes("json") ? await res.json().catch(() => ({})) : {};
    throw new ApiError(res.status, data.error ?? "Request failed", data.code, data.issues);
  }
  return (type.includes("json") ? res.json() : res.blob()) as Promise<T>;
}

export async function downloadFile(url: string, filename: string, init?: RequestInit & { json?: unknown }) {
  const blob = await apiFetch<Blob>(url, init);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const money = (minor: number, currency: Currency = "USD") => formatMoney(minor, currency);
export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const usd = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtDate = (d: string | Date) => new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
