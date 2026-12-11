import { z } from "zod";

const schema = z.object({
  MONGODB_URI: z.string().min(10),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  AUTH_SECRET: z.string().min(32),
  SESSION_SECRET: z.string().min(32),
  TWO_FACTOR_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, "must be 64 hex chars"),
  EMAIL_PROVIDER: z.enum(["resend", "smtp", "log"]).default("log"),
  EMAIL_FROM: z.string().default("KivexPay <no-reply@localhost>"),
  RESEND_API_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SUPPORT_EMAIL: z.string().default("support@localhost"),
  PAYMENT_PROVIDER: z.enum(["stripe", "disabled"]).default("disabled"),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // Currencies offered for card funding. Defaults to all three; narrow it to what your Stripe account can actually settle.
  FUNDING_CURRENCIES: z.string().default("USD,GBP,EUR"),
  FILE_STORAGE_PROVIDER: z.enum(["local"]).default("local"),
  FILE_STORAGE_SECRET: z.string().min(32),
  FILE_STORAGE_DIR: z.string().default("./storage"),
  CRON_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

/** Validated lazily so `next build` works without secrets; throws clearly at first runtime use. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export function fundingCurrencies(): ("USD" | "GBP" | "EUR")[] {
  const all = ["USD", "GBP", "EUR"] as const;
  const want = env().FUNDING_CURRENCIES.split(",").map((c) => c.trim().toUpperCase());
  return all.filter((c) => want.includes(c));
}

export function resetEnvCache() {
  cached = null;
}
