import { env } from "@/config/env";
import { AppError } from "@/lib/utils/errors";
import { stripeProvider } from "./stripe";
import type { PaymentProvider } from "./types";

/** Returns the configured provider. To add a processor, implement PaymentProvider and register it here. */
export function getProvider(): PaymentProvider {
  const cfg = env();
  if (cfg.PAYMENT_PROVIDER === "stripe") {
    if (!cfg.STRIPE_SECRET_KEY || !cfg.STRIPE_WEBHOOK_SECRET) throw new AppError(503, "Payment provider is not fully configured", "payments_unconfigured");
    return stripeProvider;
  }
  throw new AppError(503, "Wallet funding is not available right now", "payments_disabled");
}

export const paymentsEnabled = () => env().PAYMENT_PROVIDER !== "disabled";
export type { PaymentProvider, ProviderEvent } from "./types";
