"use server";

import { and, eq, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";

const Review = z.object({
  slug: z.string().min(1).max(200),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(4000),
});

/** Verified purchases only: the shopper needs a delivered order containing the product. One review per product (re-posting edits it). */
export async function submitReview(input: z.infer<typeof Review>): Promise<{ error?: string }> {
  const user = await getUser();
  if (!user) return { error: "Дахин нэвтэрнэ үү." };
  const parsed = Review.safeParse(input);
  if (!parsed.success) return { error: "Үнэлгээ, гарчиг болон хэдэн үг бичнэ үү." };
  const { slug, rating, title, body } = parsed.data;

  const [bought] = await db
    .select({ productId: s.products.id })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .innerJoin(s.products, eq(s.products.id, s.orderItems.productId))
    .where(and(eq(s.orders.userId, user.id), eq(s.orders.status, "delivered"), eq(s.products.slug, slug)))
    .limit(1);
  if (!bought) return { error: "Зөвхөн хүргэгдсэн захиалгын бараанд сэтгэгдэл үлдээх боломжтой." };

  const productId = bought.productId;
  await db
    .insert(s.reviews)
    .values({ productId, userId: user.id, authorName: shortName(user.name), rating, title, body })
    .onConflictDoUpdate({ target: [s.reviews.userId, s.reviews.productId], set: { rating, title, body, createdAt: new Date() } });
  await db.execute(sql`update products set
      rating_avg = (select round(avg(rating)::numeric, 1)::real from reviews where product_id = ${productId}),
      rating_count = (select count(*)::int from reviews where product_id = ${productId})
    where id = ${productId}`);
  updateTag("products");
  return {};
}

/** "Hannah Wells" → "Hannah W." */
const shortName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest.at(-1)![0]}.` : first || "Үйлчлүүлэгч";
};
