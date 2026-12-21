"use server";

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { type CartLine } from "@/lib/catalog";

// Guest carts live behind an httpOnly cart_id cookie. A signed-in user's cart is found by user id; the first
// read after sign-in claims or merges the guest cart (PLAN.md "Cart merge"), so no auth hook is needed.

const COOKIE = "cart_id";
const uuid = z.uuid();
const lineSchema = z.object({
  slug: z.string().min(1).max(200),
  color: z.string().max(100).optional(),
  size: z.string().max(20).optional(),
  qty: z.number().int().min(1).max(99),
});

async function findCart(create: boolean): Promise<string | null> {
  const [user, jar] = await Promise.all([getUser(), cookies()]);
  const cookieId = jar.get(COOKIE)?.value;
  // Only an unowned cart may be reached through the cookie.
  const guest = uuid.safeParse(cookieId).success
    ? (await db.select({ id: s.carts.id }).from(s.carts).where(and(eq(s.carts.id, cookieId!), isNull(s.carts.userId))))[0]?.id
    : undefined;

  if (!user) {
    if (guest || !create) return guest ?? null;
    const [cart] = await db.insert(s.carts).values({}).returning({ id: s.carts.id });
    jar.set(COOKIE, cart.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return cart.id;
  }

  let mine = (await db.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, user.id)))[0]?.id;
  if (guest && !mine) {
    // First sign-in with a guest cart: it simply becomes theirs. If a concurrent request (a second render, a
    // prefetch) claimed it first, this update matches nothing, so read back the cart that request claimed.
    mine =
      (await db.update(s.carts).set({ userId: user.id, updatedAt: new Date() }).where(and(eq(s.carts.id, guest), isNull(s.carts.userId))).returning({ id: s.carts.id }))[0]?.id ??
      (await db.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, user.id)))[0]?.id;
  } else if (guest && mine) {
    // One statement: moving rows with DELETE … RETURNING can't double-count if two requests merge at once.
    await db.execute(sql`
      with moved as (delete from cart_items where cart_id = ${guest} returning variant_id, qty)
      insert into cart_items (cart_id, variant_id, qty) select ${mine}, variant_id, qty from moved
      on conflict (cart_id, variant_id) do update set qty = least(cart_items.qty + excluded.qty, 99)`);
    await db.delete(s.carts).where(and(eq(s.carts.id, guest), isNull(s.carts.userId)));
  }
  if (cookieId) {
    try {
      jar.delete(COOKIE);
    } catch {
      // Rendering can't write cookies; the stale id points at a claimed/deleted cart and is ignored until an action clears it.
    }
  }
  if (!mine && create) {
    mine = (
      await db
        .insert(s.carts)
        .values({ userId: user.id })
        .onConflictDoUpdate({ target: s.carts.userId, set: { updatedAt: new Date() } })
        .returning({ id: s.carts.id })
    )[0].id;
  }
  return mine ?? null;
}

async function linesOf(cartId: string | null): Promise<CartLine[]> {
  if (!cartId) return [];
  const rows = await db
    .select({ slug: s.products.slug, color: s.productVariants.color, size: s.productVariants.size, qty: s.cartItems.qty })
    .from(s.cartItems)
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.cartItems.variantId))
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(eq(s.cartItems.cartId, cartId), eq(s.products.status, "active")))
    .orderBy(asc(s.cartItems.createdAt));
  return rows.map((r) => ({ slug: r.slug, color: r.color ?? undefined, size: r.size ?? undefined, qty: r.qty }));
}

async function variantId(line: Omit<CartLine, "qty">) {
  const [v] = await db
    .select({ id: s.productVariants.id })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(
      and(
        eq(s.products.slug, line.slug),
        eq(s.products.status, "active"),
        line.color ? eq(s.productVariants.color, line.color) : isNull(s.productVariants.color),
        line.size ? eq(s.productVariants.size, line.size) : isNull(s.productVariants.size),
      ),
    );
  if (!v) throw new Error("Энэ сонголт боломжгүй болсон байна");
  return v.id;
}

export async function getCartLines() {
  return linesOf(await findCart(false));
}

export async function addToCart(input: CartLine) {
  const line = lineSchema.parse(input);
  const [cartId, vid] = await Promise.all([findCart(true), variantId(line)]);
  await db
    .insert(s.cartItems)
    .values({ cartId: cartId!, variantId: vid, qty: line.qty })
    .onConflictDoUpdate({ target: [s.cartItems.cartId, s.cartItems.variantId], set: { qty: sql`least(${s.cartItems.qty} + excluded.qty, 99)` } });
  return linesOf(cartId);
}

/** qty 0 removes the line. */
export async function setCartQty(input: CartLine) {
  const line = lineSchema.extend({ qty: z.number().int().min(0).max(99) }).parse(input);
  const [cartId, vid] = await Promise.all([findCart(false), variantId(line)]);
  if (!cartId) return [];
  const where = and(eq(s.cartItems.cartId, cartId), eq(s.cartItems.variantId, vid));
  if (line.qty === 0) await db.delete(s.cartItems).where(where);
  else await db.update(s.cartItems).set({ qty: line.qty }).where(where);
  return linesOf(cartId);
}

export async function getWishlistSlugs() {
  const user = await getUser();
  if (!user) return [];
  const rows = await db
    .select({ slug: s.products.slug })
    .from(s.wishlistItems)
    .innerJoin(s.products, eq(s.products.id, s.wishlistItems.productId))
    .where(and(eq(s.wishlistItems.userId, user.id), eq(s.products.status, "active")))
    .orderBy(asc(s.wishlistItems.createdAt));
  return rows.map((r) => r.slug);
}

/** Returns the new saved state, or null when signed out. */
export async function toggleWishlist(slug: string): Promise<boolean | null> {
  const user = await getUser();
  if (!user) return null;
  const [product] = await db.select({ id: s.products.id }).from(s.products).where(eq(s.products.slug, z.string().max(200).parse(slug)));
  if (!product) throw new Error("Бүтээгдэхүүн олдсонгүй");
  const removed = await db
    .delete(s.wishlistItems)
    .where(and(eq(s.wishlistItems.userId, user.id), eq(s.wishlistItems.productId, product.id)))
    .returning();
  if (removed.length) return false;
  await db.insert(s.wishlistItems).values({ userId: user.id, productId: product.id }).onConflictDoNothing();
  return true;
}
