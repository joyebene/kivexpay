import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { connectDB } from "@/lib/db/connect";
import { AppError, tooMany } from "@/lib/utils/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { logger } from "@/lib/security/logger";
import { env } from "@/config/env";

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (req: Request, ctx: Ctx) => Promise<Response | object>;

export function ip(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
}

/** CSRF defence for cookie-authenticated mutations: Origin must match the app origin (plus SameSite=Strict cookies). */
function checkOrigin(req: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (webhooks, curl) carry no ambient cookie authority
  const allowed = new URL(env().NEXT_PUBLIC_APP_URL).origin;
  const host = req.headers.get("host");
  if (origin !== allowed && !(host && new URL(origin).host === host)) throw new AppError(403, "Cross-origin request blocked", "csrf");
}

export function limit(req: Request, name: string, max: number, windowMs: number, extra = "") {
  const r = rateLimit(`${name}:${ip(req)}:${extra}`, max, windowMs);
  if (!r.ok) throw tooMany(r.retryAfter);
}

export function api(handler: Handler, opts: { skipOriginCheck?: boolean } = {}) {
  return async (req: Request, ctx: Ctx) => {
    const started = Date.now();
    try {
      if (!opts.skipOriginCheck) checkOrigin(req);
      await connectDB();
      const result = await handler(req, ctx);
      logger.info("request", { method: req.method, path: new URL(req.url).pathname, ms: Date.now() - started });
      return result instanceof Response ? result : NextResponse.json(result);
    } catch (e) {
      if (e instanceof ZodError) {
        return NextResponse.json({ error: "Validation failed", code: "validation", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
      }
      if (e instanceof AppError) {
        const headers: Record<string, string> = e.status === 429 ? { "Retry-After": String(e.extra?.retryAfter ?? 60) } : {};
        return NextResponse.json({ error: e.message, code: e.code }, { status: e.status, headers });
      }
      logger.error("unhandled", { path: new URL(req.url).pathname, error: e instanceof Error ? e.message : String(e) });
      return NextResponse.json({ error: "Something went wrong. Please try again.", code: "internal" }, { status: 500 });
    }
  };
}

export async function body<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new AppError(400, "Invalid JSON body", "bad_json"); }
  return schema.parse(json);
}

export function pageParams(req: Request, max = 100) {
  const u = new URL(req.url);
  const page = Math.max(1, Number(u.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(max, Math.max(1, Number(u.searchParams.get("pageSize") ?? 20) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, sp: u.searchParams };
}

/** Escape user input before placing it in a RegExp. */
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
