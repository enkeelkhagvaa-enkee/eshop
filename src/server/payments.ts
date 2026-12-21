import "server-only";
import { and, asc, eq, inArray, isNotNull, lt, lte, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";
import { sendAdminAlert, sendLowStockAlert, sendOrderEmail } from "@/lib/email";
import { env, isEbarimtEnabled } from "@/lib/env";
import { STORE_NAME } from "@/components/shop/logo";
import { orderNumber } from "@/lib/catalog";
import { cancelReceipt, createInvoice, createReceipt, getInvoice, VerifyError, type Invoice, type InvoiceInput, type ReceiptInput } from "@/lib/verifymn";
import { formatPrice } from "@/lib/utils";
import { loadOrder } from "./orders";

// Payment state machine for Verify.MN QPay. The callback, the shopper's status polling and the reconcile cron all
// funnel into refreshPayment() → settlePaid(), and every transition is a locked or conditional UPDATE, so any of
// them can run at the same time, any number of times, and each change still lands exactly once.

export const HOLD_MINUTES = 30;
const CHECK_THROTTLE_MS = 3000; // never ask Verify.MN about one invoice more than once per 3 s
type Source = "callback" | "poll" | "cron" | "checkout" | "admin";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const qpayFee = (amountMnt: number) => Math.round(amountMnt * 0.01) + 50; // 1% plan: 1% + 50 ₮ from balance

async function logEvent(e: { invoiceId?: string | null; orderId?: number; source: Source; type: string; error?: string | null }) {
  await db
    .insert(s.paymentEvents)
    .values({ invoiceId: e.invoiceId ?? null, orderId: e.orderId, source: e.source, type: e.type, error: e.error ?? null })
    .catch((err) => console.error("[payments] event log failed", err));
}

const errText = (err: unknown) => (err instanceof VerifyError ? `${err.code} (${err.status})` : err instanceof Error ? err.message : String(err));

/** Owner-actionable Verify.MN errors (balance, settings) page the admin by email. */
async function alertIfOwnerNeeded(err: unknown, context: string) {
  if (err instanceof VerifyError && err.needsOwner)
    await sendAdminAlert(`Verify.MN: ${err.code}`, `${context}\n\nVerify.MN ${err.code} (HTTP ${err.status}) гэж хариуллаа. Verify.MN console дээр засах хүртэл (үлдэгдэл цэнэглэх, банкны данс эсвэл үйлчилгээг асаах) худалдан авагчид төлбөр хийж чадахгүй.`);
}

/* ---------- Invoice creation ---------- */

export function invoiceInput(orderId: number, amount: number): InvoiceInput {
  return {
    amount,
    description: `${STORE_NAME} ${orderNumber(orderId)}`.slice(0, 100),
    callbackUrl: `${env.NEXT_PUBLIC_APP_URL}/api/verify/qpay/callback?order=${orderId}`,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Creates (or, after a crash/timeout, re-fetches) the QPay invoice for a `creating` payment. Same key + same body on
 * every attempt, so Verify.MN can never make a second invoice. Returns an error message for the shopper, or null.
 */
export async function openInvoice(paymentId: number, source: Source = "checkout"): Promise<string | null> {
  const [p] = await db.select().from(s.payments).where(eq(s.payments.id, paymentId));
  if (!p || p.status !== "creating") return null;
  const input = invoiceInput(p.orderId, p.amountMnt);

  let lastErr: unknown;
  for (const wait of [0, 700, 2000]) {
    if (wait) await sleep(wait);
    try {
      const inv = await createInvoice(p.idempotencyKey, input);
      await db
        .update(s.payments)
        .set({
          status: "open",
          invoiceId: inv.invoiceId,
          qrText: inv.qrText,
          qrImage: inv.qrImage,
          urls: inv.urls,
          expiresAt: new Date(inv.expiresAt),
          error: null,
          updatedAt: new Date(),
        })
        .where(and(eq(s.payments.id, p.id), eq(s.payments.status, "creating")));
      await logEvent({ invoiceId: inv.invoiceId, orderId: p.orderId, source, type: "invoice.created" });
      return null;
    } catch (err) {
      lastErr = err;
      if (!(err instanceof VerifyError) || !err.retryable) break;
    }
  }

  // IDEMPOTENCY_CONFLICT means our own body changed for this key: a bug, never retried blindly.
  await db
    .update(s.payments)
    .set({ status: "create_failed", error: errText(lastErr), updatedAt: new Date() })
    .where(and(eq(s.payments.id, p.id), eq(s.payments.status, "creating")));
  await logEvent({ orderId: p.orderId, source, type: "invoice.create_failed", error: errText(lastErr) });
  await releaseOrder(p.orderId, "Төлбөр эхэлж чадсангүй; бараа нөөцөд буцсан", "System");
  await alertIfOwnerNeeded(lastErr, `${orderNumber(p.orderId)}-ийн QPay нэхэмжлэх үүсгэж чадсангүй.`);
  console.error("[payments] invoice create failed", p.orderId, errText(lastErr));
  return lastErr instanceof VerifyError && lastErr.needsOwner
    ? "Төлбөр түр хугацаанд боломжгүй байна. Дараа дахин оролдоно уу; таны сагс хадгалагдсан."
    : "QPay-тэй холбогдож чадсангүй. Хэсэг хүлээгээд дахин оролдоно уу; таны сагс хадгалагдсан.";
}

/* ---------- Status checks ---------- */

/**
 * Asks Verify.MN for the invoice's state (at most once per 3 s per invoice) and applies it.
 * Returns the payment's status afterwards.
 */
export async function refreshPayment(paymentId: number, source: Source, opts: { timeoutMs?: number; force?: boolean } = {}) {
  const claimed = await db
    .update(s.payments)
    .set({ lastCheckedAt: new Date() })
    .where(
      and(
        eq(s.payments.id, paymentId),
        eq(s.payments.status, "open"),
        isNotNull(s.payments.invoiceId),
        opts.force ? undefined : sql`(${s.payments.lastCheckedAt} is null or ${s.payments.lastCheckedAt} < now() - make_interval(secs => ${CHECK_THROTTLE_MS / 1000}))`,
      ),
    )
    .returning();
  const p = claimed[0];
  if (!p) return (await db.select({ status: s.payments.status }).from(s.payments).where(eq(s.payments.id, paymentId)))[0]?.status;

  let inv: Invoice;
  try {
    inv = await getInvoice(p.invoiceId!, opts.timeoutMs);
  } catch (err) {
    await logEvent({ invoiceId: p.invoiceId, orderId: p.orderId, source, type: "invoice.check_failed", error: errText(err) });
    throw err;
  }
  return applyInvoice(p, inv, source);
}

async function applyInvoice(p: typeof s.payments.$inferSelect, inv: Invoice, source: Source) {
  if (inv.status === "PAID") return settlePaid(p.id, inv, source);
  if (inv.status === "EXPIRED") {
    await db.update(s.payments).set({ status: "expired", updatedAt: new Date() }).where(and(eq(s.payments.id, p.id), eq(s.payments.status, "open")));
    await logEvent({ invoiceId: p.invoiceId, orderId: p.orderId, source, type: "invoice.expired" });
    await releaseOrder(p.orderId, "Төлбөрийн хугацаа дууссан; бараа нөөцөд буцсан", "System");
    return "expired" as const;
  }
  return "open" as const;
}

/**
 * markPaid. Only a GET from Verify.MN with status PAID and the exact order amount marks an order paid.
 * - pending order → paid (stock already held)
 * - cancelled order (hold ran out, shopper cancelled) → late payment: re-take the stock atomically; if any line is gone,
 *   the order stays cancelled and the payment becomes paid_needs_refund for the admin to return the money.
 */
export async function settlePaid(paymentId: number, inv: Invoice, source: Source) {
  const result = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(s.payments).where(eq(s.payments.id, paymentId)).for("update");
    if (!p || p.invoiceId !== inv.invoiceId) throw new Error("invoice does not belong to this payment");
    if (p.status === "paid" || p.status === "paid_needs_refund" || p.status === "amount_mismatch") return { status: p.status, newlyPaid: false, orderId: p.orderId };

    const paidAt = inv.paidAt ? new Date(inv.paidAt) : new Date();
    if (inv.amount !== p.amountMnt) {
      await tx.update(s.payments).set({ status: "amount_mismatch", paidAt, error: `paid ${inv.amount}, expected ${p.amountMnt}`, updatedAt: new Date() }).where(eq(s.payments.id, p.id));
      return { status: "amount_mismatch" as const, newlyPaid: false, orderId: p.orderId, mismatch: inv.amount };
    }

    const [o] = await tx.select().from(s.orders).where(eq(s.orders.id, p.orderId)).for("update");
    if (!o) throw new Error("order missing");

    let ok = false;
    if (o.status === "pending") ok = true;
    else if (o.status === "cancelled" && o.totalMnt === p.amountMnt) ok = await retakeStock(tx, o.id);

    if (!ok) {
      await tx.update(s.payments).set({ status: "paid_needs_refund", paidAt, updatedAt: new Date() }).where(eq(s.payments.id, p.id));
      await tx.insert(s.orderEvents).values({
        orderId: o.id,
        status: o.status,
        note: `${formatPrice(inv.amount)}-ийн QPay төлбөр хоцорч орж ирсэн боловч бараа дууссан байна. Буцаан олгох шаардлагатай.`,
        actor: "QPay",
      });
      return { status: "paid_needs_refund" as const, newlyPaid: false, orderId: o.id };
    }

    await tx.update(s.payments).set({ status: "paid", paidAt, updatedAt: new Date() }).where(eq(s.payments.id, p.id));
    await tx.update(s.orders).set({ status: "paid", paymentMethod: "QPay", holdExpiresAt: null, updatedAt: new Date() }).where(eq(s.orders.id, o.id));
    await tx.insert(s.orderEvents).values({ orderId: o.id, status: "paid", actor: "QPay", note: o.status === "cancelled" ? "Хоцорсон төлбөр; барааг дахин нөөцөлсөн" : undefined });
    if (o.userId)
      await tx.execute(sql`delete from cart_items where cart_id = (select id from carts where user_id = ${o.userId})
        and variant_id in (select variant_id from order_items where order_id = ${o.id})`);
    const jobs: (typeof s.orderJobs.$inferInsert)[] = [{ orderId: o.id, kind: "confirmation_email" }];
    if (isEbarimtEnabled()) jobs.push({ orderId: o.id, kind: "ebarimt" });
    await tx.insert(s.orderJobs).values(jobs).onConflictDoNothing();
    return { status: "paid" as const, newlyPaid: true, orderId: o.id, late: o.status === "cancelled" };
  });

  await logEvent({ invoiceId: inv.invoiceId, orderId: result.orderId, source, type: `invoice.${result.status}`, error: result.status === "paid" ? null : result.status });
  if (result.status === "paid_needs_refund" || result.status === "amount_mismatch") {
    await sendAdminAlert(
      `Буцаалт хэрэгтэй: ${orderNumber(result.orderId)}`,
      result.status === "amount_mismatch"
        ? `QPay нэхэмжлэх ${inv.invoiceId}-д ${formatPrice(inv.amount)} төлөгдсөн нь захиалгын дүнтэй таарахгүй байна. Захиалгыг төлөгдсөн гэж ТЭМДЭГЛЭЭГҮЙ. Шалгаад дансаар буцаан олгоно уу.`
        : `${orderNumber(result.orderId)}-д QPay төлбөр (${formatPrice(inv.amount)}) бараа нь чөлөөлөгдөж зарагдсаны дараа хоцорч орж ирлээ. Үйлчлүүлэгчид дансаар буцаан олгоод захиалгын хуудсанд бүртгэнэ үү.`,
    );
    if (result.status === "paid_needs_refund") {
      const order = await loadOrder(result.orderId);
      if (order) await sendOrderEmail("payment_issue", order);
    }
  }
  if (result.newlyPaid) {
    revalidateTag("products", "max");
    // The sale is real now: alert for variants this order took to (or under) their threshold.
    const low = await db.execute<{ name: string; sku: string; stock: number }>(sql`
      select p.name, v.sku, v.stock from order_items i
      join product_variants v on v.id = i.variant_id join products p on p.id = v.product_id
      where i.order_id = ${result.orderId} and v.stock <= v.low_stock_threshold and v.stock + i.qty > v.low_stock_threshold`);
    if (low.rows.length) await sendLowStockAlert(low.rows);
  }
  return result.status;
}

/** Re-reserves every line of a cancelled order, all or nothing (savepoint). */
async function retakeStock(tx: Tx, orderId: number) {
  try {
    await tx.transaction(async (sp) => {
      const items = await sp.select({ variantId: s.orderItems.variantId, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, orderId));
      for (const it of items) {
        if (!it.variantId) throw new Error("variant gone");
        const [ok] = await sp
          .update(s.productVariants)
          .set({ stock: sql`${s.productVariants.stock} - ${it.qty}` })
          .where(and(eq(s.productVariants.id, it.variantId), sql`${s.productVariants.stock} >= ${it.qty}`))
          .returning({ id: s.productVariants.id });
        if (!ok) throw new Error("out of stock");
      }
    });
    return true;
  } catch {
    return false;
  }
}

/* ---------- Holds ---------- */

/** pending → cancelled; the held stock goes back. The invoice stays watched for 24 h in case of a late payment. */
export async function releaseOrder(orderId: number, note: string, actor: string) {
  const released = await db.transaction(async (tx) => {
    const [o] = await tx
      .update(s.orders)
      .set({ status: "cancelled", holdExpiresAt: null, updatedAt: new Date() })
      .where(and(eq(s.orders.id, orderId), eq(s.orders.status, "pending")))
      .returning({ id: s.orders.id });
    if (!o) return false;
    await tx.execute(sql`update product_variants v set stock = v.stock + i.qty from order_items i where i.order_id = ${o.id} and i.variant_id = v.id`);
    await tx.insert(s.orderEvents).values({ orderId: o.id, status: "cancelled", note, actor });
    return true;
  });
  if (released) revalidateTag("products", "max");
  return released;
}

/** Cheap, DB-only sweep: cancel pending orders whose hold ran out. Safe to call from any request. */
export async function releaseExpiredHolds(limit = 20) {
  const due = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.status, "pending"), lte(s.orders.holdExpiresAt, new Date())))
    .limit(limit);
  for (const o of due) await releaseOrder(o.id, `${HOLD_MINUTES} минутын дотор төлөгдөөгүй; бараа нөөцөд буцсан`, "System");
  return due.length;
}

/* ---------- Status for the pay page ---------- */

export async function paymentStatusFor(orderId: number, userId: string) {
  const [o] = await db
    .select({ id: s.orders.id, status: s.orders.status, holdExpiresAt: s.orders.holdExpiresAt })
    .from(s.orders)
    .where(and(eq(s.orders.id, orderId), eq(s.orders.userId, userId)));
  if (!o) return null;
  const [p] = await db.select().from(s.payments).where(eq(s.payments.orderId, o.id)).orderBy(sql`${s.payments.id} desc`).limit(1);
  let paymentStatus = p?.status;
  if (p?.status === "open") paymentStatus = (await refreshPayment(p.id, "poll").catch(() => p.status)) ?? p.status;
  else if (p?.status === "creating" && Date.now() - p.createdAt.getTime() > 60_000) await openInvoice(p.id, "poll");
  if (o.status === "pending" && o.holdExpiresAt && o.holdExpiresAt <= new Date())
    await releaseOrder(o.id, `${HOLD_MINUTES} минутын дотор төлөгдөөгүй; бараа нөөцөд буцсан`, "System");
  const [now] = await db.select({ status: s.orders.status, holdExpiresAt: s.orders.holdExpiresAt }).from(s.orders).where(eq(s.orders.id, o.id));
  return { orderStatus: now.status, paymentStatus: paymentStatus ?? null, holdExpiresAt: now.holdExpiresAt?.toISOString() ?? null };
}

/* ---------- After-payment jobs (email, eBarimt) ---------- */

const MAX_JOB_ATTEMPTS = 12;

export async function runOrderJobs(orderId: number) {
  const jobs = await db
    .select()
    .from(s.orderJobs)
    .where(and(eq(s.orderJobs.orderId, orderId), eq(s.orderJobs.done, false), lt(s.orderJobs.attempts, MAX_JOB_ATTEMPTS)));
  for (const job of jobs) {
    let error: string | null = null;
    try {
      if (job.kind === "confirmation_email") {
        const order = await loadOrder(orderId);
        if (!order) throw new Error("order missing");
        error = await sendOrderEmail("confirmation", order);
        if (error?.includes("sample address")) error = null; // seeded customers: nothing to send, nothing to retry
      } else {
        error = await syncEbarimt(orderId);
      }
    } catch (err) {
      error = errText(err);
    }
    await db
      .update(s.orderJobs)
      .set({ done: !error, attempts: sql`${s.orderJobs.attempts} + 1`, lastError: error, updatedAt: new Date() })
      .where(and(eq(s.orderJobs.orderId, orderId), eq(s.orderJobs.kind, job.kind)));
  }
}

/** Queue (or re-queue) the eBarimt sync, e.g. after a refund changed the amount. */
export async function queueEbarimtSync(orderId: number) {
  if (!isEbarimtEnabled()) return;
  await db
    .insert(s.orderJobs)
    .values({ orderId, kind: "ebarimt" })
    .onConflictDoUpdate({ target: [s.orderJobs.orderId, s.orderJobs.kind], set: { done: false, attempts: 0, lastError: null, updatedAt: new Date() } });
}

/**
 * Converges the order's eBarimt receipts on "one issued receipt for (total − refunded)". A changed amount cancels the
 * receipt and issues a new one; a receipt whose result is unknown is retried with the same key and body (24 h window).
 * Returns an error message to retry later, or null when settled.
 */
async function syncEbarimt(orderId: number): Promise<string | null> {
  const [o] = await db.select().from(s.orders).where(eq(s.orders.id, orderId));
  if (!o) return "order missing";
  const counts = ["paid", "processing", "shipped", "delivered", "partially_refunded"].includes(o.status);
  const target = counts ? o.totalMnt - o.refundedMnt : 0;
  const rows = await db.select().from(s.ebarimtReceipts).where(eq(s.ebarimtReceipts.orderId, orderId)).orderBy(asc(s.ebarimtReceipts.id));

  for (const r of rows.filter((r) => r.status === "issued" && r.amountMnt !== target)) {
    try {
      await cancelReceipt(r.ddtd!);
      await db.update(s.ebarimtReceipts).set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() }).where(eq(s.ebarimtReceipts.id, r.id));
    } catch (err) {
      return `cancel ${r.ddtd}: ${errText(err)}`;
    }
  }
  if (target <= 0 || rows.some((r) => r.status === "issued" && r.amountMnt === target)) return null;

  let row = rows.find((r) => (r.status === "pending" || r.status === "unknown") && r.amountMnt === target);
  if (!row)
    [row] = await db
      .insert(s.ebarimtReceipts)
      .values({ orderId, amountMnt: target, idempotencyKey: `ebarimt-${orderId}-${rows.length + 1}` })
      .returning();

  try {
    const receipt = await createReceipt(row.idempotencyKey, await receiptBody(o, target));
    await db
      .update(s.ebarimtReceipts)
      .set({
        status: "issued",
        ddtd: receipt.ddtd,
        vatMnt: Math.round(receipt.vat),
        // Verify.MN keeps neither: a repeat call answers null, so never overwrite what the first call gave us.
        lottery: row.lottery ?? receipt.lottery,
        qrData: row.qrData ?? receipt.qrData,
        issuedAt: new Date(),
        attempts: sql`${s.ebarimtReceipts.attempts} + 1`,
        error: null,
        updatedAt: new Date(),
      })
      .where(eq(s.ebarimtReceipts.id, row.id));
    return null;
  } catch (err) {
    const unknown = err instanceof VerifyError && err.retryable;
    await db
      .update(s.ebarimtReceipts)
      .set({ status: unknown ? "unknown" : "failed", error: errText(err), attempts: sql`${s.ebarimtReceipts.attempts} + 1`, updatedAt: new Date() })
      .where(eq(s.ebarimtReceipts.id, row.id));
    if (!unknown) {
      await alertIfOwnerNeeded(err, `${orderNumber(orderId)}-ийн и-баримт гаргаж чадсангүй.`);
      // A failed (not unknown) row is left as is; the next run makes a new row with a new key.
    }
    return errText(err);
  }
}

/** Deterministic for a given order + amount, so a retry with the same key sends the same body. */
async function receiptBody(o: typeof s.orders.$inferSelect, amount: number): Promise<ReceiptInput> {
  const r = o.ebarimtRecipient;
  const who = r?.type === "organization" ? { customerRegNo: r.regNo } : r?.consumerNo ? { consumerNo: r.consumerNo } : {};
  if (amount !== o.totalMnt)
    return { amount, items: [{ name: `${STORE_NAME} ${orderNumber(o.id)}`, qty: 1, unitPrice: amount }], paymentCode: "BANK_TRANSFER_QPAY", ...who };
  const items = await db.select({ name: s.orderItems.name, options: s.orderItems.options, qty: s.orderItems.qty, unitPrice: s.orderItems.unitPriceMnt }).from(s.orderItems).where(eq(s.orderItems.orderId, o.id)).orderBy(asc(s.orderItems.id));
  const lines = items.map((i) => ({ name: (i.options ? `${i.name} (${i.options})` : i.name).slice(0, 200), qty: i.qty, unitPrice: i.unitPrice }));
  if (o.shippingMnt > 0) lines.push({ name: "Хүргэлт", qty: 1, unitPrice: o.shippingMnt });
  if (o.discountMnt > 0) return { amount, items: [{ name: `${STORE_NAME} ${orderNumber(o.id)}`, qty: 1, unitPrice: amount }], paymentCode: "BANK_TRANSFER_QPAY", ...who };
  return { amount, items: lines, paymentCode: "BANK_TRANSFER_QPAY", ...who };
}

/* ---------- Reconcile (cron) ---------- */

export async function reconcile() {
  const summary = { resumed: 0, checked: 0, paid: 0, expired: 0, released: 0, jobs: 0, errors: 0 };

  // 1. Payments stuck in `creating` (the request died between the order transaction and Verify.MN's answer).
  const stuck = await db
    .select({ id: s.payments.id })
    .from(s.payments)
    .where(and(eq(s.payments.status, "creating"), lt(s.payments.createdAt, new Date(Date.now() - 2 * 60_000))))
    .limit(20);
  for (const p of stuck) {
    await openInvoice(p.id, "cron").catch(() => summary.errors++);
    summary.resumed++;
  }

  // 2. Every open invoice (including those of cancelled orders: a late payment is still possible for 24 h).
  const open = await db.select({ id: s.payments.id }).from(s.payments).where(eq(s.payments.status, "open")).orderBy(asc(s.payments.lastCheckedAt)).limit(200);
  for (const p of open) {
    try {
      const st = await refreshPayment(p.id, "cron");
      summary.checked++;
      if (st === "paid") summary.paid++;
      if (st === "expired") summary.expired++;
    } catch {
      summary.errors++;
    }
  }

  // 3. Holds that ran out without a payment.
  summary.released = await releaseExpiredHolds(200);

  // 4. Email / eBarimt that failed after payment.
  const pending = await db
    .selectDistinct({ orderId: s.orderJobs.orderId })
    .from(s.orderJobs)
    .where(and(eq(s.orderJobs.done, false), lt(s.orderJobs.attempts, MAX_JOB_ATTEMPTS)))
    .limit(50);
  for (const j of pending) {
    await runOrderJobs(j.orderId).catch(() => summary.errors++);
    summary.jobs++;
  }
  await logEvent({ source: "cron", type: "reconcile", error: summary.errors ? `${summary.errors} errors` : null });
  return summary;
}

/* ---------- Admin reads ---------- */

export async function paymentFailures(limit = 8) {
  return db.select().from(s.paymentEvents).where(isNotNull(s.paymentEvents.error)).orderBy(sql`${s.paymentEvents.processedAt} desc`).limit(limit);
}

export async function paymentsOf(orderIds: number[]) {
  if (!orderIds.length) return [];
  return db.select().from(s.payments).where(inArray(s.payments.orderId, orderIds)).orderBy(asc(s.payments.id));
}
