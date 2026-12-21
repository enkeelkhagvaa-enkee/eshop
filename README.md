# Maison: Goods for living

Single-brand "minimal luxe" store for Mongolia. Next.js 16 (App Router, Cache Components) · Neon Postgres + Neon Auth · Drizzle ·
Tailwind 4 + shadcn/ui · ImageKit · OpenAI (Stylist) · Fingerprint · Resend · **Verify.MN (QPay + eBarimt)**. Hosted on Vercel.

Based on the reference app `burakorkmez/ai-ecomm-app@ecfd9b2`, with Stripe replaced by Verify.MN. Decisions and assumptions:
[docs/DECISIONS.md](docs/DECISIONS.md).

## Run locally

```bash
cp .env.example .env        # fill in your own values; VERIFY_MN_MODE=mock needs no Verify.MN account
npm install
npm run db:migrate          # needs DATABASE_URL_UNPOOLED
npm run db:seed             # add -- --reset to wipe app data (never touches neon_auth)
npm run dev
```

In mock mode the pay page shows a "Mock bank" link that simulates a QPay payment.

## Payments (Verify.MN)

| Piece | Where |
|---|---|
| Server-only API client, signature check, mock | `src/lib/verifymn.ts` |
| Checkout: price from DB, hold stock 30 min, one invoice per order | `src/server/checkout.ts` |
| State machine: refresh, idempotent markPaid, late payment, holds, eBarimt sync, reconcile | `src/server/payments.ts` |
| Callback (signed GET) | `src/app/api/verify/qpay/callback/route.ts` |
| Pay page polling (owner-checked, ≤1 Verify call / 3 s / invoice) | `src/app/api/payments/[orderId]/status/route.ts` |
| Reconcile cron (`Authorization: Bearer $CRON_SECRET`) | `src/app/api/cron/reconcile/route.ts`, `vercel.json` |

Only a server-side `GET /qpay/invoices/{id}` answering `PAID` with the exact order amount marks an order paid. The callback,
the pay page's polling and the cron all call the same idempotent `settlePaid()`. Refunds are bank transfers the admin
makes by hand and then records on the order page.

## Scripts

`npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test` (Vitest) · `npm run db:generate` · `npm run db:migrate` · `npm run db:seed`
