import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ArrowUpRightIcon, CheckIcon, LifeBuoyIcon } from "lucide-react";
import { AddressLines, OrderItems, OrderStatusBadge, OrderTotals } from "@/components/account/order";
import { Skeleton } from "@/components/ui/skeleton";
import { orderStatusLabel, type Order, type OrderStatus } from "@/lib/catalog";
import { getMyOrder } from "@/server/orders";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatDate, formatPrice, formatTime } from "@/lib/utils";


export async function generateMetadata({ params }: PageProps<"/account/orders/[id]">): Promise<Metadata> {
  return { title: `Захиалга ORD-${(await params).id}` };
}

const STEPS: OrderStatus[] = ["paid", "processing", "shipped", "delivered"];

// Own drivers and bus cargo have no public tracking pages; the note is shown as text.
const TRACKING: Record<string, (n: string) => string> = {};

function Timeline({ order }: { order: Order }) {
  // Happy path shows all four steps (upcoming ones hollow); refunds/cancellations show what actually happened.
  const rows = STEPS.includes(order.status)
    ? STEPS.map((status) => ({ status, event: order.events.find((e) => e.status === status) }))
    : order.events.map((event) => ({ status: event.status, event }));
  const trackUrl = order.carrier && order.trackingNumber ? TRACKING[order.carrier]?.(order.trackingNumber) : undefined;

  return (
    <ol className="space-y-0">
      {rows.map(({ status, event }, i) => {
        const bad = status === "refunded" || status === "cancelled";
        return (
          <li key={status} className="relative flex gap-4 pb-7 last:pb-0">
            {i < rows.length - 1 && (
              <span className={cn("absolute top-7 bottom-1 left-3 w-px", rows[i + 1].event ? "bg-foreground/70" : "bg-border")} />
            )}
            <span
              className={cn(
                "relative grid size-6 shrink-0 place-items-center rounded-full border",
                event ? "border-foreground bg-foreground text-background" : "bg-background",
                bad && "border-destructive bg-destructive",
              )}
            >
              {event && <CheckIcon className="size-3.5" strokeWidth={3} />}
            </span>
            <div className={cn("-mt-0.5 min-w-0", !event && "text-muted-foreground")}>
              <p className="font-medium">{orderStatusLabel[status]}</p>
              {event ? (
                <p className="text-sm text-muted-foreground">
                  {formatDate(event.at)}
                  {event.note && <> · {event.note}</>}
                </p>
              ) : (
                <p className="text-sm">Хүлээгдэж буй</p>
              )}
              {status === "shipped" && event && order.carrier && (
                <p className="mt-1 text-sm">
                  {order.carrier}{" "}
                  {trackUrl ? (
                    <a
                      href={trackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-medium break-all underline underline-offset-4"
                    >
                      {order.trackingNumber}
                      <ArrowUpRightIcon className="size-3.5 shrink-0" />
                    </a>
                  ) : (
                    order.trackingNumber
                  )}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const card = "rounded-2xl border bg-card p-5 sm:p-6";
const cardTitle = "font-heading text-xl font-medium";

export default function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/account/orders" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" />
        Бүх захиалга
      </Link>
      {/* params is URL data: read it inside Suspense so the route's prefetch shell is shared across orders. */}
      <Suspense fallback={<OrderSkeleton />}>
        <OrderDetails params={params} />
      </Suspense>
    </div>
  );
}

function OrderSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-48" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

async function OrderDetails({ params }: { params: PageProps<"/account/orders/[id]">["params"] }) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">{order.number}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Захиалсан огноо {formatDate(order.date)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {order.status === "pending" && order.payment?.status === "open" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-caramel/40 bg-secondary p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-medium">Таны QPay төлбөрийг хүлээж байна.</span>{" "}
            <span className="text-muted-foreground">Барааг {order.holdExpiresAt ? `${formatTime(order.holdExpiresAt)} хүртэл` : "хадгалах хугацаа дуустал"} хадгална.</span>
          </p>
          <Link href={`/checkout/pay/${order.id}`} className={cn(buttonVariants(), "h-11 rounded-full px-6")}>
            Төлбөрөө үргэлжлүүлэх
          </Link>
        </div>
      )}
      {order.payment?.status === "paid_needs_refund" && order.refundedMnt < order.totalMnt && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
          <p className="font-medium">Таны төлбөр бараа дууссаны дараа орж ирсэн.</p>
          <p className="mt-1 text-muted-foreground">
            Барааг хадгалах хугацаа дууссаны дараа {formatPrice(order.totalMnt)} хүлээн авсан. Бид бүх мөнгийг тань дансаар буцааж,
            дансны мэдээллийг тань авахаар утас эсвэл и-мэйлээр холбогдоно.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="space-y-6">
          <section className={card}>
            <h2 className={cardTitle}>Бараа</h2>
            <div className="mt-5">
              <OrderItems order={order} reviewable={order.status === "delivered"} />
            </div>
          </section>
          <section className={card}>
            <h2 className={cardTitle}>Хураангуй</h2>
            <div className="mt-5">
              <OrderTotals order={order} />
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className={card}>
            <h2 className={cardTitle}>Төлөв</h2>
            <div className="mt-5">
              <Timeline order={order} />
            </div>
          </section>
          {order.ebarimt && (
            <section className={card}>
              <h2 className={cardTitle}>И-баримт</h2>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Дүн</dt>
                  <dd className="tabular-nums">{formatPrice(order.ebarimt.amountMnt)}</dd>
                </div>
                {order.ebarimt.lottery && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Сугалааны дугаар</dt>
                    <dd className="font-mono">{order.ebarimt.lottery}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted-foreground">ДДТД</dt>
                  <dd className="font-mono text-xs break-all">{order.ebarimt.ddtd}</dd>
                </div>
              </dl>
            </section>
          )}
          <section className={card}>
            <h2 className={cardTitle}>Хүргэх хаяг</h2>
            <p className="mt-4 text-sm font-medium">{order.shippingAddress.name}</p>
            <AddressLines address={order.shippingAddress} />
          </section>
          <section className="rounded-2xl bg-secondary p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <LifeBuoyIcon className="size-4 text-caramel" />
              <h2 className="font-medium">Тусламж хэрэгтэй юу?</h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Энэ захиалгын талаар асуулт байна уу, эсвэл буцаалт хийх үү?{" "}
              <a href={`mailto:help@maison.example?subject=${order.number}`} className="font-medium text-foreground underline underline-offset-4">
                help@maison.example
              </a>{" "}
              хаяг руу {order.number} дугаараа бичээд илгээнэ үү. Хүргэгдсэнээс хойш 14 хоногийн дотор буцаалт хүлээн авна.
            </p>
            <Link href="/legal/shipping-returns" className="mt-3 inline-block text-sm font-medium underline underline-offset-4">
              Хүргэлт ба буцаалтын бодлого
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
