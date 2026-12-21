// Client-safe shapes, constants and helpers shared by the storefront, account and admin UIs.
// Money is whole tugrik (MNT, VAT included). Data comes from src/server/*; nothing here touches the database.
import type { Address, Color, EbarimtRecipient, OrderStatus, PaymentStatus, ProductStatus } from "@/db/schema";
import { formatPrice } from "@/lib/utils";

export type { Address, Color, EbarimtRecipient, OrderStatus, PaymentStatus, ProductStatus };

export const LOW_STOCK = 5;
/**
 * Fabricated placeholder copy (homepage testimonials, review summary) is shown in development and previews, labelled
 * "Sample", and hidden on the production deployment until real content replaces it.
 */
export const SHOW_SAMPLE_CONTENT = process.env.NEXT_PUBLIC_VERCEL_ENV !== "production";
/** Free standard delivery inside Ulaanbaatar at or above this subtotal. */
export const FREE_SHIPPING_MNT = 300_000;
/** Stored as the address city for Ulaanbaatar; anything else is an aimag (countryside delivery). */
export const UB = "Улаанбаатар";
export const GIFT_PRICE_MAX = 300_000;
export const SHIPPING_OPTIONS = {
  ub_standard: { label: "Улаанбаатар · Энгийн (1–2 хоног)", amountMnt: 7_000, freeOver: true },
  ub_express: { label: "Улаанбаатар · Тухайн өдөртөө", amountMnt: 15_000, freeOver: false },
  countryside: { label: "Орон нутаг · Карго (3–7 хоног)", amountMnt: 15_000, freeOver: false },
} as const;
export type ShippingMethod = keyof typeof SHIPPING_OPTIONS;
export const STANDARD_SHIPPING_MNT = SHIPPING_OPTIONS.ub_standard.amountMnt;
export const shippingFor = (method: ShippingMethod, subtotalMnt: number) => {
  const o = SHIPPING_OPTIONS[method];
  return o.freeOver && subtotalMnt >= FREE_SHIPPING_MNT ? 0 : o.amountMnt;
};
/** VAT (10%) already contained in a VAT-inclusive amount. */
export const vatOf = (grossMnt: number) => Math.round((grossMnt * 10) / 110);
/** Listing price filter: [URL value "min-max" in tugrik, label]. Shared by the server listing and the client filter form. */
export const PRICE_RANGES = [
  ["0-300000", "₮300,000-аас доош"],
  ["300000-1000000", "₮300,000 – ₮1,000,000"],
  ["1000000-3000000", "₮1,000,000 – ₮3,000,000"],
  ["3000000-", "₮3,000,000-аас дээш"],
] as const;

export type Variant = {
  id: number;
  sku: string;
  color?: string;
  size?: string;
  priceMnt: number;
  compareAtMnt?: number;
  stock: number;
  lowStockThreshold: number;
};

export type Product = {
  id: number;
  slug: string;
  name: string;
  category: string; // category slug
  categoryName: string;
  priceMnt: number; // lowest variant price
  compareAtMnt?: number;
  rating: number;
  reviewCount: number;
  image: string;
  gallery: string[];
  video?: string;
  colors?: Color[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number; // sum over variants; ≤ LOW_STOCK shows "Only N left"
  isNew?: boolean;
  description: string;
  highlights: string[];
  specs: [label: string, value: string][];
  variants: Variant[];
};

export type AdminProduct = Product & {
  status: ProductStatus;
  updatedAt: string;
  brand: string;
  tags: string[];
  totalStock: number;
  seoTitle?: string;
  seoDescription?: string;
};

export type Category = { id: number; slug: string; name: string; image: string; blurb: string; count: number };
export type Catalog = { products: Product[]; categories: Category[] };

export type CartLine = { slug: string; color?: string; size?: string; qty: number };
export const lineKey = (l: Omit<CartLine, "qty">) => [l.slug, l.color, l.size].join("|");

export type Order = {
  id: string;
  number: string;
  date: string;
  status: OrderStatus;
  items: { slug: string; name: string; image: string; options?: string; unitPriceMnt: number; qty: number }[];
  subtotalMnt: number;
  shippingMnt: number;
  taxMnt: number;
  discountMnt: number;
  totalMnt: number;
  refundedMnt: number;
  carrier?: string;
  trackingNumber?: string;
  events: { status: OrderStatus; at: string; note?: string; actor: string }[];
  /** Hold deadline while pending: the pay page counts down to it. */
  holdExpiresAt?: string;
  payment?: { status: PaymentStatus; invoiceId?: string; expiresAt?: string; paidAt?: string };
  ebarimt?: { ddtd: string; lottery?: string; amountMnt: number; issuedAt?: string };
};

export type AdminOrder = Order & {
  customer: { name: string; email: string; phone?: string };
  shippingAddress: Address;
  shippingMethod?: string;
  paymentLabel: string;
  confirmationSentAt?: string;
  refunds: { amountMnt: number; reason: string; bankReference: string; createdBy: string; at: string }[];
  ebarimtRecipient?: EbarimtRecipient;
  jobErrors: string[];
};

export type InventoryRow = Variant & { productId: number; productSlug: string; productName: string; image: string };

export const orderNumber = (id: number) => `ORD-${id}`;

/** order_events.actor stores these codes (or an admin's name); shown in Mongolian. */
const ACTOR_LABEL: Record<string, string> = { System: "Систем", Customer: "Үйлчлүүлэгч", QPay: "QPay", Store: "Дэлгүүр", Carrier: "Хүргэгч" };
export const actorLabel = (actor: string) => ACTOR_LABEL[actor] ?? actor;

/** Status moves an admin may make by hand (see updateOrder). `paid` and refunds are never manual. */
export const MANUAL_NEXT: Partial<Record<OrderStatus, OrderStatus[]>> = {
  pending: ["cancelled"],
  paid: ["processing", "shipped"],
  processing: ["shipped"],
  shipped: ["delivered"],
};

export const CARRIERS = ["Өөрийн жолооч", "Автобусны карго", "Монгол Шуудан", "Бусад"];

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  creating: "Эхлүүлж байна",
  open: "Төлбөр хүлээгдэж байна",
  paid: "Төлөгдсөн",
  expired: "Нэхэмжлэхийн хугацаа дууссан",
  create_failed: "Эхлүүлж чадсангүй",
  amount_mismatch: "Дүн зөрсөн · шалгах",
  paid_needs_refund: "Хоцорч төлсөн · буцаалт хэрэгтэй",
};

export const productStatusLabel: Record<ProductStatus, string> = { active: "Идэвхтэй", draft: "Ноорог", archived: "Архивласан" };

export const orderStatusLabel: Record<OrderStatus, string> = {
  pending: "Хүлээгдэж буй",
  paid: "Төлөгдсөн",
  processing: "Бэлтгэж байна",
  shipped: "Илгээсэн",
  delivered: "Хүргэгдсэн",
  cancelled: "Цуцлагдсан",
  refunded: "Буцаан олгосон",
  partially_refunded: "Хэсэгчлэн буцаасан",
};

/** Instant client-side matching for the search box: every word must appear in name, category, description or a color. */
export function searchProducts(q: string, pool: Product[]) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const inName = (p: Product) => words.filter((w) => p.name.toLowerCase().includes(w)).length;
  return pool
    .filter((p) => {
      const text = [p.name, p.categoryName, p.description, ...(p.colors?.map((c) => c.name) ?? [])].join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => inName(b) - inName(a)); // name hits first
}

/** The variant a cart line points at (color/size are undefined for products without that option). */
export const variantOf = (p: Product, l: Omit<CartLine, "qty" | "slug">) =>
  p.variants.find((v) => v.color === l.color && v.size === l.size) ?? p.variants[0];

/** Human-readable activity log for the admin order page, newest first. */
export function activityOf(o: AdminOrder) {
  const msg: Record<OrderStatus, string> = {
    pending: "Захиалга эхэлсэн, төлбөр хүлээгдэж байна",
    paid: `${formatPrice(o.totalMnt)}-ийн QPay төлбөрийг Verify.MN баталгаажуулсан`,
    processing: "Бэлтгэж байна гэж тэмдэглэсэн",
    shipped: o.carrier ? `${o.carrier}-аар илгээсэн · ${o.trackingNumber}` : "Илгээсэн гэж тэмдэглэсэн",
    delivered: "Хүргэгдсэн",
    cancelled: "Захиалга цуцлагдсан",
    refunded: `${formatPrice(o.refundedMnt)} буцаан олгосон`,
    partially_refunded: `${formatPrice(o.refundedMnt)} буцаан олгосон (хэсэгчлэн)`,
  };
  const rows = o.events.map((e) => {
    const text = msg[e.status];
    return { at: e.at, title: orderStatusLabel[e.status], actor: actorLabel(e.actor), text: e.note ? `${text}. ${e.note}` : text };
  });
  // Only an email Resend actually accepted is logged (the old log claimed a send that never happened).
  if (o.confirmationSentAt) rows.push({ at: o.confirmationSentAt, title: "И-мэйл", actor: "Систем", text: `Захиалгын баталгаажуулалтыг ${o.customer.email} хаяг руу илгээсэн` });
  for (const r of o.refunds)
    rows.push({ at: r.at, title: "Буцаалт бүртгэсэн", actor: actorLabel(r.createdBy), text: `${formatPrice(r.amountMnt)} дансаар · гүйлгээ ${r.bankReference} · ${r.reason}` });
  if (o.ebarimt) rows.push({ at: o.ebarimt.issuedAt ?? o.date, title: "И-баримт", actor: "Систем", text: `${formatPrice(o.ebarimt.amountMnt)}-ийн ${o.ebarimt.ddtd} баримт гаргасан` });
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
