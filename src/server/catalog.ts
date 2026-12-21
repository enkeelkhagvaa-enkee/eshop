import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";
import { searchProducts, type AdminProduct, type Catalog, type Category, type Variant } from "@/lib/catalog";

// Every catalog read is cached under the "products" tag; admin writes and stock changes call updateTag("products").
// ponytail: loads the whole catalog (4 small queries) and assembles it in JS; page/filter in SQL past ~1k products.

/** Every product in every status, plus categories. Admin uses it directly; the storefront goes through getCatalog(). */
export async function getAllProducts(): Promise<{ products: AdminProduct[]; categories: Category[] }> {
  "use cache";
  cacheTag("products");
  cacheLife("hours");

  const [cats, rows, variants, media] = await Promise.all([
    db.select().from(s.categories).orderBy(asc(s.categories.position)),
    db.select().from(s.products).orderBy(asc(s.products.position), asc(s.products.id)),
    db.select().from(s.productVariants).orderBy(asc(s.productVariants.position), asc(s.productVariants.id)),
    db.select().from(s.productMedia).orderBy(asc(s.productMedia.position), asc(s.productMedia.id)),
  ]);

  const catById = new Map(cats.map((c) => [c.id, c]));
  const products = rows.map((p): AdminProduct => {
    const vs = variants
      .filter((v) => v.productId === p.id)
      .map(
        (v): Variant => ({
          id: v.id,
          sku: v.sku,
          color: v.color ?? undefined,
          size: v.size ?? undefined,
          priceMnt: v.priceMnt,
          compareAtMnt: v.compareAtMnt ?? undefined,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold,
        }),
      );
    const images = media.filter((m) => m.productId === p.id && m.type === "image").map((m) => m.url);
    const sizes = [...new Set(vs.flatMap((v) => (v.size ? [v.size] : [])))];
    const cheapest = vs.reduce<Variant | undefined>((a, v) => (!a || v.priceMnt < a.priceMnt ? v : a), undefined);
    const stock = vs.reduce((n, v) => n + v.stock, 0);
    const cat = catById.get(p.categoryId)!;
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: cat.slug,
      categoryName: cat.name,
      priceMnt: cheapest?.priceMnt ?? 0,
      compareAtMnt: cheapest?.compareAtMnt,
      rating: p.ratingAvg,
      reviewCount: p.ratingCount,
      image: images[0] ?? cat.imageUrl,
      gallery: images.length ? images : [cat.imageUrl],
      video: media.find((m) => m.productId === p.id && m.type === "video")?.url,
      colors: p.colors.length ? p.colors : undefined,
      sizes: sizes.length ? sizes : undefined,
      soldOutSizes: sizes.filter((size) => vs.filter((v) => v.size === size).every((v) => v.stock === 0)),
      stock,
      isNew: p.tags.includes("new-arrival"),
      description: p.description,
      highlights: p.highlights,
      specs: p.specs,
      variants: vs,
      status: p.status,
      updatedAt: p.updatedAt.toISOString(),
      brand: p.brand,
      tags: p.tags,
      totalStock: stock,
      seoTitle: p.seoTitle ?? undefined,
      seoDescription: p.seoDescription ?? undefined,
    };
  });

  const categories = cats.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    image: c.imageUrl,
    blurb: c.description,
    count: products.filter((p) => p.status === "active" && p.category === c.slug).length,
  }));
  return { products, categories };
}

/** What shoppers can see: active products only. */
export async function getCatalog(): Promise<Catalog> {
  const { products, categories } = await getAllProducts();
  return { products: products.filter((p) => p.status === "active"), categories };
}

export async function getProduct(slug: string) {
  return (await getCatalog()).products.find((p) => p.slug === slug);
}

/**
 * Postgres full-text hits first (ranked), then trigram (typo-tolerant) name matches, then looser in-memory matches on
 * category and color names. The 'simple' config doesn't stem, so it works for Mongolian (Cyrillic) text as well as English.
 */
export async function searchCatalog(q: string) {
  "use cache";
  cacheTag("products");
  cacheLife("hours");
  const { products } = await getCatalog();
  const query = sql`websearch_to_tsquery('simple', ${q})`;
  const [hits, fuzzy] = await Promise.all([
    db
      .select({ id: s.products.id })
      .from(s.products)
      .where(sql`${s.products.status} = 'active' and ${s.products.searchTsv} @@ ${query}`)
      .orderBy(sql`ts_rank(${s.products.searchTsv}, ${query}) desc`),
    db
      .select({ id: s.products.id })
      .from(s.products)
      .where(sql`${s.products.status} = 'active' and word_similarity(${q}, ${s.products.name}) > 0.4`)
      .orderBy(sql`word_similarity(${q}, ${s.products.name}) desc`)
      .limit(12),
  ]);
  const ids = [...new Set([...hits.map((h) => h.id), ...fuzzy.map((h) => h.id), ...searchProducts(q, products).map((p) => p.id)])];
  return ids.flatMap((id) => products.find((p) => p.id === id) ?? []);
}

export async function getProductReviews(productId: number) {
  "use cache";
  cacheTag("products", `reviews:${productId}`);
  cacheLife("hours");
  const rows = await db
    .select()
    .from(s.reviews)
    .where(eq(s.reviews.productId, productId))
    .orderBy(desc(s.reviews.createdAt));
  const reviews = rows.map((r) => ({ id: String(r.id), name: r.authorName, rating: r.rating, date: r.createdAt.toISOString(), title: r.title, body: r.body }));
  // % of reviews per star, 5 → 1
  const breakdown = [5, 4, 3, 2, 1].map((n) => (rows.length ? Math.round((rows.filter((r) => r.rating === n).length / rows.length) * 100) : 0));
  return { reviews, breakdown };
}
