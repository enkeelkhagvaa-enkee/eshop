import { sql, type SQL } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Money is whole tugrik (MNT, VAT included) everywhere; sums are taken as bigint. No relative/alias imports here: scripts/seed.ts runs this file with plain Node.

// Neon Auth owns this table (managed Better Auth). Declared only so app tables can reference it; drizzle.config.ts
// limits migrations to the public schema, so we never create or alter it.
export const authUsers = pgSchema("neon_auth").table("user", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role"),
});

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled", "refunded", "partially_refunded"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Color = { name: string; hex: string; image?: string };
/** Mongolian delivery address: city/aimag → district/soum → khoroo/bag → free-text details. */
export type Address = { name: string; phone: string; city: string; district: string; khoroo: string; line1: string };
export type EbarimtRecipient = { type: "person"; consumerNo?: string } | { type: "organization"; regNo: string; name?: string };
export const PAYMENT_STATUSES = ["creating", "open", "paid", "expired", "create_failed", "amount_mismatch", "paid_needs_refund"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const categories = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull(),
  position: integer("position").notNull().default(0),
});

export const products = pgTable(
  "products",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    highlights: text("highlights").array().notNull().default(sql`'{}'`),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    brand: text("brand").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`'{}'`),
    specs: jsonb("specs").$type<[string, string][]>().notNull().default([]),
    colors: jsonb("colors").$type<Color[]>().notNull().default([]),
    status: text("status").$type<ProductStatus>().notNull().default("draft"),
    position: integer("position").notNull().default(0),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    searchTsv: tsvector("search_tsv")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector('simple', ${products.name}), 'A') || setweight(to_tsvector('simple', ${products.brand}), 'C') || setweight(to_tsvector('simple', ${products.description}), 'B')`,
      ),
    ...timestamps,
  },
  (t) => [
    index("products_search_idx").using("gin", t.searchTsv),
    index("products_category_idx").on(t.categoryId),
    index("products_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
    check("products_status_check", sql`${t.status} in ('draft', 'active', 'archived')`),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    color: text("color"),
    size: text("size"),
    priceMnt: integer("price_mnt").notNull(),
    compareAtMnt: integer("compare_at_mnt"),
    stock: integer("stock").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    check("variants_stock_check", sql`${t.stock} >= 0`),
    check("variants_price_check", sql`${t.priceMnt} >= 0`),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    type: text("type").$type<"image" | "video">().notNull().default("image"),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("media_product_idx").on(t.productId)],
);

// A guest cart has no user and is found through the httpOnly cart_id cookie.
export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .unique()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.variantId] }), check("cart_items_qty_check", sql`${t.qty} > 0`)],
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

// The customer-facing number is `ORD-<id>`; ids start at 1001.
export const orders = pgTable(
  "orders",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity({ startWith: 1001 }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    phone: text("phone"),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    subtotalMnt: integer("subtotal_mnt").notNull(),
    shippingMnt: integer("shipping_mnt").notNull().default(0),
    taxMnt: integer("tax_mnt").notNull().default(0),
    discountMnt: integer("discount_mnt").notNull().default(0),
    totalMnt: integer("total_mnt").notNull(),
    refundedMnt: integer("refunded_mnt").notNull().default(0),
    currency: text("currency").notNull().default("mnt"),
    shippingAddress: jsonb("shipping_address").$type<Address>(),
    paymentMethod: text("payment_method"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    shippingMethod: text("shipping_method"),
    /** Hash of the priced bag; a second checkout of the same bag reuses the open order instead of making another. */
    cartHash: text("cart_hash"),
    /** Stock is held until this moment; after it the order is cancelled and the stock returns (a late payment re-takes it). */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    ebarimtRecipient: jsonb("ebarimt_recipient").$type<EbarimtRecipient>(),
    ...timestamps,
  },
  (t) => [
    index("orders_user_created_idx").on(t.userId, t.createdAt),
    uniqueIndex("orders_open_cart_unique").on(t.userId, t.cartHash).where(sql`${t.status} = 'pending'`),
    index("orders_created_idx").on(t.createdAt),
    check(
      "orders_status_check",
      sql`${t.status} in ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded', 'partially_refunded')`,
    ),
  ],
);

// Snapshot of what was bought, so later product edits never rewrite order history.
export const orderItems = pgTable(
  "order_items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    options: text("options"),
    imageUrl: text("image_url").notNull(),
    unitPriceMnt: integer("unit_price_mnt").notNull(),
    qty: integer("qty").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_product_idx").on(t.productId)],
);

// Drives the customer timeline and the admin activity log.
export const orderEvents = pgTable(
  "order_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").$type<OrderStatus>().notNull(),
    note: text("note"),
    actor: text("actor").notNull().default("System"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId)],
);

// author_name is a display snapshot; user_id is null for imported/seeded reviews.
export const reviews = pgTable(
  "reviews",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("reviews_user_product_unique").on(t.userId, t.productId),
    index("reviews_product_idx").on(t.productId),
    check("reviews_rating_check", sql`${t.rating} between 1 and 5`),
  ],
);

// Free AI credits per Fingerprint visitor per day (PLAN.md "AI quotas").
export const aiUsage = pgTable(
  "ai_usage",
  {
    visitorId: text("visitor_id").notNull(),
    feature: text("feature").notNull(),
    day: date("day").notNull().defaultNow(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.visitorId, t.feature, t.day] })],
);

/** One QPay invoice (Verify.MN) per payment attempt. At most one creating|open attempt per order. */
export const payments = pgTable(
  "payments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    invoiceId: text("invoice_id").unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    amountMnt: integer("amount_mnt").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("creating"),
    qrText: text("qr_text"),
    qrImage: text("qr_image"),
    urls: jsonb("urls").$type<{ name: string; logo: string; link: string }[]>().notNull().default([]),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    index("payments_order_idx").on(t.orderId),
    index("payments_status_idx").on(t.status),
    uniqueIndex("payments_one_live_per_order").on(t.orderId).where(sql`${t.status} in ('creating', 'open')`),
    check("payments_status_check", sql`${t.status} in ('creating', 'open', 'paid', 'expired', 'create_failed', 'amount_mismatch', 'paid_needs_refund')`),
  ],
);

/** Every callback / poll / cron touch of an invoice, plus failures for the admin dashboard. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    invoiceId: text("invoice_id"),
    orderId: integer("order_id"),
    source: text("source").$type<"callback" | "poll" | "cron" | "checkout" | "admin">().notNull(),
    type: text("type").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
    error: text("error"),
  },
  (t) => [index("payment_events_invoice_idx").on(t.invoiceId), index("payment_events_error_idx").on(t.processedAt).where(sql`${t.error} is not null`)],
);

/** Refunds are bank transfers the admin makes by hand; this is the record of them. */
export const refunds = pgTable(
  "refunds",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    amountMnt: integer("amount_mnt").notNull(),
    reason: text("reason").notNull(),
    method: text("method").notNull().default("bank_transfer"),
    bankReference: text("bank_reference").notNull().unique(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refunds_order_idx").on(t.orderId), check("refunds_amount_check", sql`${t.amountMnt} > 0`)],
);

/** eBarimt receipts. lottery/qrData come back only on the first response, so they are stored immediately. */
export const ebarimtReceipts = pgTable(
  "ebarimt_receipts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    ddtd: text("ddtd").unique(),
    status: text("status").$type<"pending" | "issued" | "cancelled" | "failed" | "unknown">().notNull().default("pending"),
    amountMnt: integer("amount_mnt").notNull(),
    vatMnt: integer("vat_mnt"),
    lottery: text("lottery"),
    qrData: text("qr_data"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    ...timestamps,
  },
  (t) => [index("ebarimt_order_idx").on(t.orderId)],
);

/** Side effects of a paid order that may fail and are retried by the reconcile cron. */
export const orderJobs = pgTable(
  "order_jobs",
  {
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"confirmation_email" | "ebarimt">().notNull(),
    done: boolean("done").notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.kind] })],
);

/** Rate limits for payment endpoints (fixed one-minute windows). */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    window: bigint("window", { mode: "number" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.window] })],
);
