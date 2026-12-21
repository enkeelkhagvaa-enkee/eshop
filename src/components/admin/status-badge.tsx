import { orderStatusLabel, productStatusLabel, type OrderStatus, type ProductStatus } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "bg-muted text-muted-foreground ring-foreground/10",
  info: "bg-sky-50 text-sky-800 ring-sky-700/15",
  warn: "bg-amber-50 text-amber-800 ring-amber-700/20",
  good: "bg-emerald-50 text-emerald-800 ring-emerald-700/15",
  bad: "bg-red-50 text-red-700 ring-red-700/15",
};
type Tone = keyof typeof TONE;

export function Pill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center gap-1.5 rounded-full px-2 font-sans text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        TONE[tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {children}
    </span>
  );
}

const ORDER_TONE: Record<OrderStatus, Tone> = {
  pending: "warn",
  paid: "info",
  processing: "info",
  shipped: "info",
  delivered: "good",
  cancelled: "neutral",
  refunded: "bad",
  partially_refunded: "warn",
};

export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => (
  <Pill tone={ORDER_TONE[status]}>{orderStatusLabel[status]}</Pill>
);

const PRODUCT_TONE: Record<ProductStatus, Tone> = { active: "good", draft: "warn", archived: "neutral" };

export const ProductStatusBadge = ({ status }: { status: ProductStatus }) => (
  <Pill tone={PRODUCT_TONE[status]}>{productStatusLabel[status]}</Pill>
);

export function StockPill({ stock, threshold }: { stock: number; threshold: number }) {
  if (stock === 0) return <Pill tone="bad">Дууссан</Pill>;
  if (stock <= threshold) return <Pill tone="warn">Бага үлдэгдэл</Pill>;
  return <Pill tone="good">Бэлэн байгаа</Pill>;
}
