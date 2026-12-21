"use server";

import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth/server";
import { sendOrderEmail } from "@/lib/email";
import { formatPrice } from "@/lib/utils";
import { queueEbarimtSync, runOrderJobs } from "@/server/payments";
import { getAdminOrder } from "@/server/orders";
import { MANUAL_NEXT, orderStatusLabel } from "@/lib/catalog";

// Every action re-checks the admin role: server actions are public endpoints.

const mnt = z.number().int().min(0).max(100_000_000);
const ProductInput = z.object({
  id: z.number().int().optional(),
  name: z.string().trim().min(1, "Бүтээгдэхүүний нэр заавал").max(200),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug зөвхөн латин жижиг үсэг, тоо, зураас агуулна")
    .max(200),
  category: z.string().min(1),
  brand: z.string().trim().max(100),
  status: z.enum(s.PRODUCT_STATUSES),
  description: z.string().trim().max(10_000),
  highlights: z.array(z.string().trim().min(1).max(300)).max(20),
  tags: z.array(z.string().trim().min(1).max(50)).max(30),
  specs: z.array(z.tuple([z.string().trim().min(1).max(100), z.string().trim().min(1).max(500)])).max(40),
  images: z.array(z.string().max(2000).regex(/^(\/|https:\/\/)/, "Эхлээд зургаа байршуулна уу")).max(20),
  video: z.string().max(2000).regex(/^(\/|https:\/\/)/, "Эхлээд видеогоо байршуулна уу").optional(),
  seoTitle: z.string().trim().max(200),
  seoDescription: z.string().trim().max(500),
  variants: z
    .array(
      z.object({
        id: z.number().int().optional(),
        sku: z.string().trim().min(1, "Хувилбар бүр SKU-тэй байх ёстой").max(64),
        color: z.string().trim().max(100),
        size: z.string().trim().max(20),
        priceMnt: mnt.min(1, "Хувилбар бүр үнэтэй байх ёстой"),
        compareAtMnt: mnt.optional(),
        stock: z.number().int().min(0).max(1_000_000),
        lowStockThreshold: z.number().int().min(0).max(10_000),
      }),
    )
    .min(1, "Дор хаяж нэг хувилбар нэмнэ үү")
    .max(100),
});
export type ProductInput = z.infer<typeof ProductInput>;

const NEUTRAL_HEX = "#d6cfc4";

/** Create or update a product with its variants and images, in one transaction. */
export async function saveProduct(input: ProductInput): Promise<{ id?: number; error?: string }> {
  await requireAdmin();
  const parsed = ProductInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;

  const [category] = await db.select({ id: s.categories.id }).from(s.categories).where(eq(s.categories.slug, p.category));
  if (!category) return { error: "Ангилал сонгоно уу" };
  const combos = p.variants.map((v) => `${v.color}|${v.size}`);
  if (new Set(combos).size !== combos.length) return { error: "Хоёр хувилбар ижил өнгө, хэмжээтэй байна" };

  try {
    const id = await db.transaction(async (tx) => {
      const existing = p.id ? (await tx.select({ colors: s.products.colors }).from(s.products).where(eq(s.products.id, p.id)))[0] : undefined;
      if (p.id && !existing) throw new UserError("Энэ бүтээгдэхүүн устгагдсан байна");
      // Keep swatch hex/images for colors that still exist; new color names get a neutral swatch.
      const colors = [...new Set(p.variants.map((v) => v.color).filter(Boolean))].map(
        (name) => existing?.colors.find((c) => c.name === name) ?? { name, hex: NEUTRAL_HEX },
      );
      const values = {
        slug: p.slug,
        name: p.name,
        description: p.description,
        highlights: p.highlights,
        categoryId: category.id,
        brand: p.brand,
        tags: p.tags,
        specs: p.specs,
        colors,
        status: p.status,
        seoTitle: p.seoTitle || null,
        seoDescription: p.seoDescription || null,
        updatedAt: new Date(),
      };
      const id = p.id
        ? (await tx.update(s.products).set(values).where(eq(s.products.id, p.id)).returning({ id: s.products.id }))[0].id
        : (await tx.insert(s.products).values(values).returning({ id: s.products.id }))[0].id;

      // Variants: drop removed rows (cart lines cascade; order history keeps its snapshot), update the rest, insert new ones.
      const keep = p.variants.flatMap((v) => (v.id ? [v.id] : []));
      await tx.delete(s.productVariants).where(and(eq(s.productVariants.productId, id), keep.length ? notInArray(s.productVariants.id, keep) : undefined));
      for (const [position, v] of p.variants.entries()) {
        const row = {
          sku: v.sku.toUpperCase(),
          color: v.color || null,
          size: v.size || null,
          priceMnt: v.priceMnt,
          compareAtMnt: v.compareAtMnt || null,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold,
          position,
        };
        if (v.id) await tx.update(s.productVariants).set(row).where(and(eq(s.productVariants.id, v.id), eq(s.productVariants.productId, id)));
        else await tx.insert(s.productVariants).values({ ...row, productId: id });
      }

      // Media: replace with what was submitted (images in order, then the one video).
      await tx.delete(s.productMedia).where(eq(s.productMedia.productId, id));
      const media = [
        ...p.images.map((url, position) => ({ productId: id, url, alt: p.name, position })),
        ...(p.video ? [{ productId: id, url: p.video, alt: p.name, type: "video" as const, position: 0 }] : []),
      ];
      if (media.length) await tx.insert(s.productMedia).values(media);
      return id;
    });
    updateTag("products");
    return { id };
  } catch (err) {
    if (err instanceof UserError) return { error: err.message };
    const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
    const code = e.code ?? e.cause?.code;
    const constraint = e.constraint ?? e.cause?.constraint ?? "";
    if (code === "23505") return { error: constraint.includes("sku") ? "Энэ SKU өөр хувилбарт ашиглагдсан байна" : "Энэ slug аль хэдийн ашиглагдсан байна" };
    console.error("[saveProduct]", err);
    return { error: "Бүтээгдэхүүнийг хадгалж чадсангүй. Дахин оролдоно уу." };
  }
}

class UserError extends Error {}

export async function setProductStatus(id: number, status: s.ProductStatus) {
  await requireAdmin();
  await db.update(s.products).set({ status: z.enum(s.PRODUCT_STATUSES).parse(status), updatedAt: new Date() }).where(eq(s.products.id, id));
  updateTag("products");
}

export async function setVariantStock(variantId: number, stock: number) {
  await requireAdmin();
  const n = z.number().int().min(0).max(1_000_000).parse(stock);
  const [v] = await db.update(s.productVariants).set({ stock: n }).where(eq(s.productVariants.id, variantId)).returning({ sku: s.productVariants.sku });
  if (!v) throw new Error("Хувилбар олдсонгүй");
  updateTag("products");
}

/**
 * Allowed manual moves. `paid` is set only by server-side payment verification, and refunds only through
 * recordRefund(), so neither is reachable from here. Cancelling is only for unpaid orders (a paid order is
 * refunded instead).
 */

const OrderUpdate = z.object({
  status: z.enum(s.ORDER_STATUSES),
  carrier: z.string().trim().max(50),
  trackingNumber: z.string().trim().max(100),
  notify: z.boolean(),
});

/**
 * Status / carrier / tracking edits. A status change appends to the order's timeline; moving to
 * Shipped or Delivered also emails the customer when `notify` is set. Cancelling puts the stock back.
 */
export async function updateOrder(orderId: number, input: z.infer<typeof OrderUpdate>) {
  const admin = await requireAdmin();
  const u = OrderUpdate.parse(input);
  const result = await db.transaction(async (tx) => {
    const [before] = await tx.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, orderId)).for("update");
    if (!before) throw new Error("Захиалга олдсонгүй");
    const changed = before.status !== u.status;
    if (changed && !MANUAL_NEXT[before.status]?.includes(u.status))
      return { error: `Захиалгыг «${orderStatusLabel[before.status]}»-аас «${orderStatusLabel[u.status]}» руу гараар шилжүүлэх боломжгүй.`, changed: false };
    await tx
      .update(s.orders)
      .set({ status: u.status, carrier: u.carrier || null, trackingNumber: u.trackingNumber || null, holdExpiresAt: u.status === "cancelled" ? null : undefined, updatedAt: new Date() })
      .where(eq(s.orders.id, orderId));
    if (changed && u.status === "cancelled")
      await tx.execute(sql`update product_variants v set stock = v.stock + i.qty from order_items i where i.order_id = ${orderId} and i.variant_id = v.id`);
    if (changed) await tx.insert(s.orderEvents).values({ orderId, status: u.status, actor: admin.name, note: u.status === "cancelled" ? "Дэлгүүр цуцалсан; бараа нөөцөд буцсан" : undefined });
    return { error: null, changed };
  });
  if (result.error) return { emailed: false, emailError: null, error: result.error };
  if (result.changed && u.status === "cancelled") updateTag("products");
  refresh();

  if (!result.changed || !u.notify || (u.status !== "shipped" && u.status !== "delivered")) return { emailed: false, emailError: null, error: null };
  const emailError = await sendOrderEmail(u.status, (await getAdminOrder(String(orderId)))!);
  return { emailed: !emailError, emailError, error: null };
}

/** Re-sends the order confirmation. Resolves to an error message, or null once sent. */
export async function resendConfirmation(orderId: number) {
  const order = await getAdminOrder(String(orderId)); // checks the admin role
  if (!order) throw new Error("Захиалга олдсонгүй");
  if (order.status === "pending" || order.status === "cancelled") return "Энэ захиалга төлөгдөөгүй байна.";
  const error = await sendOrderEmail("confirmation", order);
  if (!error)
    await db
      .insert(s.orderJobs)
      .values({ orderId, kind: "confirmation_email", done: true, attempts: 1 })
      .onConflictDoUpdate({ target: [s.orderJobs.orderId, s.orderJobs.kind], set: { done: true, lastError: null, updatedAt: new Date() } });
  refresh();
  return error;
}

const RefundInput = z.object({
  amountMnt: mnt.min(1),
  reason: z.string().trim().min(3, "Шалтгааныг товч бичнэ үү").max(300),
  bankReference: z.string().trim().min(3, "Банкны гүйлгээний дугаарыг оруулна уу").max(100),
  restockSlugs: z.array(z.string().max(200)).max(100),
});

/**
 * Records a refund the admin has ALREADY sent by bank transfer (Verify.MN and QPay cannot refund). Locks the order so
 * two admins can't refund past what was paid; the bank reference can only be used once. Resolves to an error message,
 * or null once recorded.
 */
export async function recordRefund(orderId: number, input: z.input<typeof RefundInput>) {
  const admin = await requireAdmin();
  const parsed = RefundInput.safeParse(input);
  if (!parsed.success) return parsed.error.issues[0].message;
  const r = parsed.data;

  let restocked = false;
  const outcome = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(s.orders).where(eq(s.orders.id, orderId)).for("update");
    if (!o) return "Захиалга олдсонгүй.";
    // Money came in for this order: a normal paid order, or a late payment that couldn't be fulfilled.
    const [late] = await tx.select({ id: s.payments.id }).from(s.payments).where(and(eq(s.payments.orderId, o.id), inArray(s.payments.status, ["paid_needs_refund", "amount_mismatch"])));
    const refundable = ["paid", "processing", "shipped", "delivered", "partially_refunded"].includes(o.status) || (o.status === "cancelled" && late);
    if (!refundable) return "Энэ захиалгад төлбөр ороогүй тул буцаах зүйл алга.";
    if (r.amountMnt > o.totalMnt - o.refundedMnt) return `Ердөө ${formatPrice(o.totalMnt - o.refundedMnt)} буцаах боломжтой үлдсэн.`;

    const [dup] = await tx.select({ id: s.refunds.id }).from(s.refunds).where(eq(s.refunds.bankReference, r.bankReference));
    if (dup) return "Энэ гүйлгээний дугаар өөр буцаалтад бүртгэгдсэн байна.";
    await tx.insert(s.refunds).values({ orderId: o.id, amountMnt: r.amountMnt, reason: r.reason, bankReference: r.bankReference, createdBy: admin.name });

    const refundedMnt = o.refundedMnt + r.amountMnt;
    const fully = refundedMnt >= o.totalMnt;
    // A late payment on a cancelled order stays cancelled: there was never a sale to mark refunded.
    const status: s.OrderStatus = o.status === "cancelled" ? "cancelled" : fully ? "refunded" : "partially_refunded";
    await tx.update(s.orders).set({ refundedMnt, status, updatedAt: new Date() }).where(eq(s.orders.id, o.id));
    await tx.insert(s.orderEvents).values({ orderId: o.id, status, note: `${formatPrice(r.amountMnt)} refunded by bank transfer (ref ${r.bankReference})`, actor: admin.name });
    if (late && fully) await tx.update(s.payments).set({ error: "refunded", updatedAt: new Date() }).where(eq(s.payments.id, late.id));

    // Only stock this order actually took can go back (a late, unfulfilled payment never took any).
    if (r.restockSlugs.length && o.status !== "cancelled") {
      await tx.execute(sql`update product_variants set stock = product_variants.stock + order_items.qty
        from order_items join products on products.id = order_items.product_id
        where order_items.order_id = ${o.id} and order_items.variant_id = product_variants.id and ${inArray(s.products.slug, r.restockSlugs)}`);
      restocked = true;
    }
    return null;
  });
  if (outcome) return outcome;

  if (restocked) updateTag("products");
  await queueEbarimtSync(orderId);
  after(async () => {
    await runOrderJobs(orderId);
    const order = await getAdminOrder(String(orderId)).catch(() => undefined);
    if (order) await sendOrderEmail("refunded", order, r.amountMnt);
  });
  refresh();
  return null;
}
