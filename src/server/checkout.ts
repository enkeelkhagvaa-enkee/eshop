"use server";

import { createHash } from "node:crypto";
import { and, asc, eq, gte, ne, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { SHIPPING_OPTIONS, shippingFor, UB, vatOf, type ShippingMethod } from "@/lib/catalog";
import { rateLimit } from "@/lib/rate-limit";
import { HOLD_MINUTES, openInvoice, releaseExpiredHolds, releaseOrder } from "./payments";

// Checkout (replaces Stripe Checkout): the shopper fills our own form, we price the bag from the DB, hold the stock and
// open one QPay invoice. Prices from the client are never trusted.

const MIN_TOTAL = 100;
const MAX_TOTAL = 100_000_000;

const CheckoutInput = z.object({
  name: z.string().trim().min(2, "Хүлээн авагчийн нэрийг оруулна уу").max(100),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^[0-9]{8}$/, "8 оронтой утасны дугаар оруулна уу")),
  city: z.string().trim().min(2, "Хот эсвэл аймгаа сонгоно уу").max(60),
  district: z.string().trim().min(2, "Дүүрэг эсвэл сумаа оруулна уу").max(60),
  khoroo: z.string().trim().max(60),
  line1: z.string().trim().min(4, "Байр, орц, тоотоо оруулна уу").max(300),
  shippingMethod: z.enum(Object.keys(SHIPPING_OPTIONS) as [ShippingMethod, ...ShippingMethod[]]),
  receipt: z.discriminatedUnion("type", [
    z.object({ type: z.literal("person"), consumerNo: z.union([z.literal(""), z.string().regex(/^[0-9]{8}$/, "eBarimt customer number has 8 digits")]).optional() }),
    z.object({ type: z.literal("organization"), regNo: z.string().regex(/^[0-9]{7}$/, "Байгууллагын регистрийн дугаар 7 оронтой"), name: z.string().trim().max(200).optional() }),
  ]),
});
export type CheckoutForm = z.input<typeof CheckoutInput>;
export type CheckoutResult = { orderId: number } | { error: string; field?: string } | { signIn: true };

class UserError extends Error {}

export async function startCheckout(input: CheckoutForm): Promise<CheckoutResult> {
  const user = await getUser();
  if (!user) return { signIn: true };
  const parsed = CheckoutInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.message, field: issue.path.join(".") };
  }
  const f = parsed.data;
  if (f.city !== UB && f.shippingMethod !== "countryside") return { error: "Улаанбаатараас гадна бол орон нутгийн карго сонгоно уу.", field: "shippingMethod" };
  if (f.city === UB && f.shippingMethod === "countryside") return { error: "Улаанбаатар дотор энгийн эсвэл тухайн өдрийн хүргэлт сонгоно уу.", field: "shippingMethod" };
  if (!(await rateLimit(`checkout:${user.id}`, 6))) return { error: "Хэт олон оролдлого хийлээ. Нэг минут хүлээгээд дахин оролдоно уу." };

  // Hold slots from abandoned checkouts go back before we try to take stock.
  await releaseExpiredHolds();

  const [cart] = await db.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, user.id));
  if (!cart) return { error: "Таны сагс хоосон байна." };

  let result: { orderId: number; paymentId: number | null; reused: boolean };
  try {
    result = await db.transaction(async (tx) => {
      const lines = await tx
        .select({
          variantId: s.productVariants.id,
          productId: s.products.id,
          name: s.products.name,
          sku: s.productVariants.sku,
          color: s.productVariants.color,
          size: s.productVariants.size,
          priceMnt: s.productVariants.priceMnt,
          qty: s.cartItems.qty,
          colors: s.products.colors,
          image: sql<string | null>`(select url from product_media m where m.product_id = ${s.products.id} and m.type = 'image' order by m.position limit 1)`,
        })
        .from(s.cartItems)
        .innerJoin(s.productVariants, eq(s.productVariants.id, s.cartItems.variantId))
        .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
        .where(and(eq(s.cartItems.cartId, cart.id), eq(s.products.status, "active")))
        .orderBy(asc(s.cartItems.createdAt));
      if (!lines.length) throw new UserError("Таны сагс хоосон байна.");

      const subtotalMnt = lines.reduce((n, l) => n + l.priceMnt * l.qty, 0);
      const shippingMnt = shippingFor(f.shippingMethod, subtotalMnt);
      const totalMnt = subtotalMnt + shippingMnt;
      if (totalMnt < MIN_TOTAL || totalMnt > MAX_TOTAL) throw new UserError("QPay accepts orders from ₮100 to ₮100,000,000. Adjust your bag to continue.");

      const address: s.Address = { name: f.name, phone: f.phone, city: f.city, district: f.district, khoroo: f.khoroo, line1: f.line1 };
      const recipient: s.EbarimtRecipient =
        f.receipt.type === "organization" ? { type: "organization", regNo: f.receipt.regNo, name: f.receipt.name || undefined } : { type: "person", consumerNo: f.receipt.consumerNo || undefined };
      const cartHash = createHash("sha256")
        .update(JSON.stringify([lines.map((l) => [l.variantId, l.qty, l.priceMnt]), f.shippingMethod, address, recipient]))
        .digest("hex");

      // Serialize this shopper's checkouts so a double submit can't race past the duplicate check.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`checkout:${user.id}`}, 0))`);

      // Same bag, still held: send the shopper back to the invoice they already have.
      const [same] = await tx
        .select({ id: s.orders.id })
        .from(s.orders)
        .where(and(eq(s.orders.userId, user.id), eq(s.orders.status, "pending"), eq(s.orders.cartHash, cartHash), gte(s.orders.holdExpiresAt, new Date())));
      if (same) {
        const [p] = await tx.select({ id: s.payments.id, status: s.payments.status }).from(s.payments).where(eq(s.payments.orderId, same.id)).orderBy(sql`${s.payments.id} desc`).limit(1);
        if (p && (p.status === "open" || p.status === "creating")) return { orderId: same.id, paymentId: p.status === "creating" ? p.id : null, reused: true };
      }

      // Any other held checkout of theirs is superseded by this one: its stock goes back first.
      const older = await tx
        .select({ id: s.orders.id })
        .from(s.orders)
        .where(and(eq(s.orders.userId, user.id), eq(s.orders.status, "pending"), same ? ne(s.orders.id, same.id) : undefined));
      for (const o of older) {
        await tx.update(s.orders).set({ status: "cancelled", holdExpiresAt: null, updatedAt: new Date() }).where(and(eq(s.orders.id, o.id), eq(s.orders.status, "pending")));
        await tx.execute(sql`update product_variants v set stock = v.stock + i.qty from order_items i where i.order_id = ${o.id} and i.variant_id = v.id`);
        await tx.insert(s.orderEvents).values({ orderId: o.id, status: "cancelled", note: "Шинэ захиалгаар солигдсон; бараа нөөцөд буцсан", actor: "System" });
      }
      if (same) {
        // Same bag but its payment failed: retire it so the unique (user, cart_hash) slot is free.
        await tx.update(s.orders).set({ status: "cancelled", holdExpiresAt: null, updatedAt: new Date() }).where(eq(s.orders.id, same.id));
        await tx.execute(sql`update product_variants v set stock = v.stock + i.qty from order_items i where i.order_id = ${same.id} and i.variant_id = v.id`);
        await tx.insert(s.orderEvents).values({ orderId: same.id, status: "cancelled", note: "Төлбөр эхэлж чадсангүй; шинэ оролдлогоор солигдсон", actor: "System" });
      }

      for (const l of lines) {
        const [held] = await tx
          .update(s.productVariants)
          .set({ stock: sql`${s.productVariants.stock} - ${l.qty}` })
          .where(and(eq(s.productVariants.id, l.variantId), gte(s.productVariants.stock, l.qty)))
          .returning({ stock: s.productVariants.stock, threshold: s.productVariants.lowStockThreshold });
        if (!held) {
          const [{ stock }] = await tx.select({ stock: s.productVariants.stock }).from(s.productVariants).where(eq(s.productVariants.id, l.variantId));
          throw new UserError(stock ? `${l.name} ердөө ${stock} ширхэг үлдсэн. Үргэлжлүүлэхийн тулд тоо ширхгээ багасгана уу.` : `${l.name} дөнгөж сая дууслаа.`);
        }
      }

      const [o] = await tx
        .insert(s.orders)
        .values({
          userId: user.id,
          email: user.email,
          phone: f.phone,
          subtotalMnt,
          shippingMnt,
          taxMnt: vatOf(totalMnt),
          totalMnt,
          shippingAddress: address,
          shippingMethod: f.shippingMethod,
          paymentMethod: "QPay",
          cartHash,
          holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
          ebarimtRecipient: recipient,
        })
        .returning({ id: s.orders.id });
      await tx.insert(s.orderItems).values(
        lines.map((l) => ({
          orderId: o.id,
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          sku: l.sku,
          options: [l.color, l.size].filter(Boolean).join(" · ") || null,
          imageUrl: l.colors.find((c) => c.name === l.color)?.image ?? l.image ?? "",
          unitPriceMnt: l.priceMnt,
          qty: l.qty,
        })),
      );
      await tx.insert(s.orderEvents).values({ orderId: o.id, status: "pending", actor: "Customer" });
      const [p] = await tx.insert(s.payments).values({ orderId: o.id, amountMnt: totalMnt, idempotencyKey: `order-${o.id}-1` }).returning({ id: s.payments.id });
      return { orderId: o.id, paymentId: p.id, reused: false };
    });
  } catch (err) {
    if (err instanceof UserError) return { error: err.message };
    throw err;
  }

  // Outside the transaction: a slow or failing Verify.MN call never holds row locks.
  if (result.paymentId) {
    const error = await openInvoice(result.paymentId);
    if (error) {
      updateTag("products");
      return { error };
    }
  }
  // Low-stock alerts are sent from settlePaid(), on a real sale: an abandoned checkout gives its stock back.
  if (!result.reused) updateTag("products"); // stock moved
  return { orderId: result.orderId };
}

/** "Cancel" on the pay page: the stock goes back now; the invoice stays watched in case they paid anyway. */
export async function cancelCheckout(orderId: number) {
  const user = await getUser();
  if (!user) return false;
  const id = z.number().int().positive().parse(orderId);
  const [o] = await db.select({ id: s.orders.id }).from(s.orders).where(and(eq(s.orders.id, id), eq(s.orders.userId, user.id), eq(s.orders.status, "pending")));
  if (!o) return false;
  const released = await releaseOrder(o.id, "Үйлчлүүлэгч төлөхөөс өмнө цуцалсан; бараа нөөцөд буцсан", "Customer");
  if (released) updateTag("products");
  return released;
}
