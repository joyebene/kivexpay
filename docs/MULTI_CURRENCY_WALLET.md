# Multi-currency wallets, funding sources and withdrawal restrictions

## Model
- One wallet per (user, currency): USD, GBP, EUR. No FX; transfers are same-currency only.
- Each wallet keeps integer minor units in two buckets: `personalBalance` (verified deposits, withdrawable) and
  `kivexPayBalance` (admin credits + internal transfers received, never withdrawable). `availableBalance` (= `totalBalance`)
  always equals their sum and is what users can spend/send.
- `Transaction` gains `fundingSource`, `withdrawalRestricted`, `allocation`, `initiatedBy`; types `admin_credit` and `withdrawal` were added
  (canonical names in `CANONICAL_TX_TYPE`). `LedgerEntry` gains `currency`, `fundingSource`, `legacySplit`.
- Ledger stays double-entry; new system accounts: `system:admin_funding`, `system:withdrawals`, `system:payout_settlement`.

## Rules (all enforced in `src/lib/ledger/ledger.ts`)
- Stripe deposit -> PERSONAL only. Admin credit -> KIVEXPAY only. Transfer in -> always KIVEXPAY.
- Transfer out debits KIVEXPAY first, then PERSONAL, in one atomic pipeline update (no overspend under concurrency).
- Withdrawal eligibility = `personalBalance` only, checked inside the atomic update. Restricted attempts return
  `withdrawal_restricted` with the required customer message (`src/lib/wallet/messages.ts`).
- Withdrawals hold funds at request time (wallet -> `system:withdrawals`); staff with `withdrawals:review` mark paid or reject (returns to PERSONAL).
- Admin Send Money: permission `wallets:fund` (finance, super_admin), staff 2FA, fresh second factor, written reason, idempotency key, audit log, notification.
- Reversals (`transactions:reverse`) mirror the original entries bucket-for-bucket; nothing is ever deleted.

## Deployment / migration (REQUIRED before deploying this version)
1. Back up the database.
2. `npx tsx scripts/migrate-multi-currency.ts` (dry run, writes a JSON report), review flagged wallets.
3. `npx tsx scripts/migrate-multi-currency.ts --apply` (drops the old unique index on `wallets.user`, adds `(user,currency)`, classifies balances, creates GBP/EUR wallets). Safe to re-run.
4. Deploy. Uncertain/unverified historical funds are classified as restricted KivexPay funds and listed in the report; they are never made withdrawable automatically.

## Operational notes / limits
- MongoDB must run as a replica set (transactions). Stripe account must be enabled for GBP/EUR; use `FUNDING_CURRENCIES` to hide currencies it cannot settle.
- Fee and limit configuration are numeric and shared by all currencies (e.g. 5.00 minimum = 5.00 in each currency).
- Payout destination details for withdrawals are stored AES-GCM encrypted; there is no automated payout provider, staff pay out manually.
