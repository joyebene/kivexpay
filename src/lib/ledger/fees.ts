import { FeeConfiguration } from "@/models/FeeConfiguration";
import { TransferLimit } from "@/models/TransferLimit";
import { percentFee } from "@/lib/utils/money";

export type Operation = "funding" | "transfer";

// Defaults used until an admin configures FeeConfiguration / TransferLimit documents.
const DEFAULT_FEES: Record<Operation, { percentBps: number; flatCents: number; minFeeCents: number; maxFeeCents?: number }> = {
  funding: { percentBps: 290, flatCents: 30, minFeeCents: 0 },
  transfer: { percentBps: 0, flatCents: 0, minFeeCents: 0 },
};

export async function calculateFee(operation: Operation, amountCents: number): Promise<number> {
  const cfg = (await FeeConfiguration.findOne({ operation, active: true }).sort({ createdAt: -1 }).lean()) ?? DEFAULT_FEES[operation];
  let fee = percentFee(amountCents, cfg.percentBps ?? 0) + (cfg.flatCents ?? 0);
  fee = Math.max(fee, cfg.minFeeCents ?? 0);
  if (cfg.maxFeeCents != null) fee = Math.min(fee, cfg.maxFeeCents);
  return fee;
}

export type Limits = {
  minPerTransferCents: number;
  maxPerTransferCents: number;
  dailyLimitCents: number;
  monthlyLimitCents: number;
  twoFactorThresholdCents: number;
};

const DEFAULT_LIMITS: Record<string, Limits> = {
  kyc_unverified: { minPerTransferCents: 100, maxPerTransferCents: 50_000, dailyLimitCents: 100_000, monthlyLimitCents: 500_000, twoFactorThresholdCents: 20_000 },
  kyc_verified: { minPerTransferCents: 100, maxPerTransferCents: 1_000_000, dailyLimitCents: 2_500_000, monthlyLimitCents: 10_000_000, twoFactorThresholdCents: 50_000 },
};

export async function getLimits(kycVerified: boolean): Promise<Limits> {
  const scope = kycVerified ? "kyc_verified" : "kyc_unverified";
  const doc = await TransferLimit.findOne({ scope }).lean();
  return doc ? { ...DEFAULT_LIMITS[scope], ...doc } : DEFAULT_LIMITS[scope];
}
