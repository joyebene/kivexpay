# KivexPay — Banking Without Borders

USD digital-wallet platform: registration & KYC, two-factor auth, wallet funding via a payment provider, KivexPay-to-KivexPay transfers, a double-entry ledger, PDF receipts/statements, email + in-app notifications, support desk and a role-based admin console.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · MongoDB + Mongoose 9 · Zod · React Hook Form · Recharts · PDFKit · Stripe (pluggable) · Resend/SMTP.

> KivexPay is a financial *technology* platform, **not a bank**. Nothing in the code or copy claims deposit insurance, licences, partnerships or certifications. Before taking real money you must obtain legal/regulatory advice for every jurisdiction you serve (money-transmission licensing, KYC/AML, sanctions screening, privacy). The legal pages are **templates** for a lawyer to review.

## What is and isn't live out of the box

| Area | Status |
|---|---|
| Auth, sessions, 2FA (TOTP/email/recovery), KYC *manual review*, wallet, ledger, transfers, notifications, support, admin | Fully functional with only MongoDB configured |
| Email | Works when `EMAIL_PROVIDER=resend` or `smtp` is configured. Default `log` **does not deliver** — it only logs. |
| Wallet funding | Needs `PAYMENT_PROVIDER=stripe` + keys + webhook. Until then Add Money returns an honest "not available" error. Stripe account/country approval is yours to obtain. |
| KYC | Documents are reviewed by staff. **No automated identity-verification vendor is connected** (see `src/services/kyc-service.ts` for the integration point). |
| Rate limiting | In-memory (per instance). Back with Redis/Upstash for multi-instance production. |
| Document storage | Local disk (`FILE_STORAGE_DIR`). On Vercel the filesystem is ephemeral — swap `src/lib/storage/index.ts` for S3/R2/GCS before production. |

## 1. Install

Requires Node.js ≥ 20.19 (22 recommended) and a MongoDB **replica set** (Atlas free tier works) — ledger operations use multi-document transactions.

```bash
npm install
cp .env.example .env.local
```

## 2. Configure environment (`.env.local`)

Generate secrets:

```bash
openssl rand -base64 48   # AUTH_SECRET, SESSION_SECRET, FILE_STORAGE_SECRET (each different)
openssl rand -hex 32      # TWO_FACTOR_ENCRYPTION_KEY (exactly 64 hex chars)
```

**Back up `TWO_FACTOR_ENCRYPTION_KEY`.** Losing it makes every stored TOTP secret and KYC identity number unreadable. Changing it invalidates them.

### MongoDB Atlas
1. Create a cluster (M0 is fine for development) → *Database Access*: create a user → *Network Access*: allow your IP (or Vercel's egress / `0.0.0.0/0` with a strong password).
2. *Connect → Drivers*: copy the SRV string into `MONGODB_URI`, e.g. `mongodb+srv://USER:PASS@cluster.mongodb.net/kivexpay?retryWrites=true&w=majority`.

### Email
- **Resend:** `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=…`, `EMAIL_FROM="KivexPay <no-reply@your-verified-domain>"` (verify the domain in Resend).
- **SMTP:** `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`.
- Emails are written to an outbox (`EmailLog`) and sent with retries (exponential back-off, 5 attempts). Failed sends are retried by `GET /api/jobs/process-emails` with header `Authorization: Bearer $CRON_SECRET` — call it every few minutes from Vercel Cron (Pro plan for sub-daily), GitHub Actions, or any scheduler.

### Payments (Stripe)
1. `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY=sk_…`.
2. Stripe Dashboard → *Developers → Webhooks* → add endpoint `https://YOUR_DOMAIN/api/webhooks/payment` with events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`; copy the signing secret to `STRIPE_WEBHOOK_SECRET`.
3. Local testing: `stripe listen --forward-to localhost:3000/api/webhooks/payment`.

Cards are entered on Stripe-hosted Checkout; KivexPay never sees card data. The wallet is credited **only** after the webhook (or a server-side re-check with Stripe) confirms payment *and* the amount/currency match. To add another processor, implement `PaymentProvider` (`src/lib/payments/types.ts`) and register it in `src/lib/payments/index.ts`.

## 3. Run locally

```bash
npm run dev          # http://localhost:3000
```

## 4. Create the initial super administrator

```bash
ADMIN_EMAIL=you@yourdomain.com ADMIN_PASSWORD='a-long-unique-passphrase-1A' npm run create-super-admin
```
The password exists only in that command's environment (never written to disk). Then sign in → **Dashboard → Security → enable 2FA** (staff cannot use `/admin` or disable 2FA without it) → open `/admin`.
Roles: `customer`, `support`, `compliance`, `finance`, `admin`, `super_admin` (permission matrix in `src/lib/auth/rbac.ts`). Staff accounts other than super admin are created by registering a user, then changing the `role` field in MongoDB (a UI for this is intentionally not provided).

## 5. Seed demo data (development only)

```bash
npm run seed
```
Creates `alice|bob|carol@demo.kivexpay.test` (password `DemoPassw0rd!`), funded through the real ledger, plus default fee/limit configuration. Demo accounts are clearly labelled; **never seed production** (the script refuses when `NODE_ENV=production`).

## 6. Tests and quality checks

```bash
npm run typecheck
npm run lint
npm test            # Vitest integration tests on an in-memory MongoDB replica set
npm run build
```
`mongodb-memory-server` downloads a `mongod` binary on first run. If that is blocked in your network, point it at a local binary: `MONGOMS_SYSTEM_BINARY=/path/to/mongod MONGOMS_VERSION=<its version> npm test`.

Covered: registration, email verification, login/lockout, password recovery, TOTP/recovery/email-OTP 2FA (incl. replay protection), KYC submission/encryption/review, wallet creation, funding (idempotency, concurrent confirmation, amount-mismatch, refunds), real Stripe webhook signature verification, transfers, duplicate-submission and concurrent double-spend prevention, negative-balance prevention, ledger balancing and reconciliation, reversals, adjustments, limits, step-up 2FA, statements/receipts, notifications & preferences, RBAC, suspension/restriction.

## 7. Build & deploy to Vercel

```bash
npm run build && npm start
```
1. Push to GitHub → import in Vercel. Framework: Next.js (auto).
2. Add every variable from `.env.example` in *Project → Settings → Environment Variables* (`NEXT_PUBLIC_APP_URL` = your production URL).
3. Atlas network access must allow Vercel.
4. Replace local file storage with object storage (see table above) — Vercel's filesystem is ephemeral.
5. Point the Stripe webhook at the production URL; schedule the email-retry job.
6. Create the super admin by running the script locally against the production `MONGODB_URI` (set it only for that command).

## Architecture notes

- `src/models` – 22 required Mongoose models + `EmailLog` outbox. Money is **integer cents** everywhere.
- `src/lib/ledger` – the only code that changes balances. Every operation runs in a MongoDB transaction: guarded atomic `$inc` (cannot go negative), a `Transaction`, and balanced, append-only `LedgerEntry` rows (`assertBalanced`). Corrections are mirrored reversal entries; admin adjustments use the same path and are audited. `verifyWalletAgainstLedger` reconciles a wallet to its entries.
- `src/services` – business logic (auth, funding, transfers, KYC, statements). `src/app/api` – thin REST handlers (Zod validation, rate limits, CSRF origin check, RBAC, uniform errors).
- Sessions: random 256-bit token in an HTTP-only, SameSite=Strict, Secure (prod) cookie; only its SHA-256 is stored. Passwords: Argon2id. TOTP secrets, KYC document/SSN/ITIN numbers: AES-256-GCM. Recovery codes, reset/verify tokens, OTPs: hashed.
- `src/proxy.ts` is a fast pre-check only; real authorisation is enforced in server layouts and every handler.
- Admin sensitive actions (suspend, freeze, adjust, reverse, settings, announcements, closures) require explicit confirmation + a written reason + a fresh 2FA code and are written to `AdminAuditLog`.
- Transfer receivers are matched by username, email, or account ID; only a privacy-safe display name ("Demo B.") is revealed.

## Known limitations / next steps

- Add a real KYC vendor and sanctions/PEP screening before onboarding the public.
- Add Redis-backed rate limiting and object storage for production scale.
- Fees default to 2.9% + $0.30 on funding and $0 on transfers until a super admin saves values under *Admin → Settings*.
- The legal pages are placeholders for counsel to replace.
#   k i v e x p a y  
 