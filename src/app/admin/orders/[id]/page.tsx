import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FulfillmentCard, RefundDialog, ResendConfirmationButton } from "@/components/admin/order-actions";
import { PageHeader } from "@/components/admin/page-header";
import { DetailSkeleton } from "@/components/admin/skeletons";
import { OrderStatusBadge } from "@/components/admin/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { activityOf, paymentStatusLabel, SHIPPING_OPTIONS, type ShippingMethod } from "@/lib/catalog";
import { cn, formatDate, formatPrice, formatTime } from "@/lib/utils";
import { requireAdmin } from "@/lib/auth/server";
import { getAdminOrder } from "@/server/orders";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]">): Promise<Metadata> {
  return { title: `ORD-${(await params).id}` };
}

const stamp = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

// params are URL data: read them inside Suspense so the admin shell stays instant on navigation.
export default async function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  await requireAdmin();
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const order = await getAdminOrder((await params).id);
  if (!order) notFound();
  const a = order.shippingAddress;

  const totals: [string, number][] = [
    ["Барааны дүн", order.subtotalMnt],
    ...(order.discountMnt ? [["Хөнгөлөлт", -order.discountMnt] as [string, number]] : []),
    ["Хүргэлт", order.shippingMnt],
    ["Үүнд НӨАТ", order.taxMnt],
  ];

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {order.number} <OrderStatusBadge status={order.status} />
          </span>
        }
        description={`Захиалсан ${formatDate(order.date)} · ${order.paymentLabel}`}
        back={{ href: "/admin/orders", label: "Захиалга" }}
        actions={
          <>
            <ResendConfirmationButton order={order} />
            <RefundDialog order={order} />
          </>
        }
      />

      <div className="grid gap-6 p-8 xl:grid-cols-3">
        <div className="grid content-start gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Бараа</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {order.items.map((it) => (
                <div key={it.name + it.options} className="flex items-center gap-4">
                  <Image src={it.image} alt="" width={56} height={56} className="size-14 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/products/${it.slug}`} className="font-medium hover:underline">
                      {it.name}
                    </Link>
                    {it.options && <p className="text-xs text-muted-foreground">{it.options}</p>}
                  </div>
                  <span className="text-muted-foreground tabular-nums">
                    {formatPrice(it.unitPriceMnt)} × {it.qty}
                  </span>
                  <span className="w-20 text-right font-medium tabular-nums">{formatPrice(it.unitPriceMnt * it.qty)}</span>
                </div>
              ))}

              <Separator />

              <dl className="ml-auto grid w-full max-w-xs gap-1.5 text-sm">
                {totals.map(([label, cents]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="tabular-nums">{cents === 0 && label === "Хүргэлт" ? "Үнэгүй" : formatPrice(cents)}</dd>
                  </div>
                ))}
                <div className="flex justify-between border-t pt-2 font-medium">
                  <dt>Нийт</dt>
                  <dd className="tabular-nums">{formatPrice(order.totalMnt)}</dd>
                </div>
                {order.refundedMnt > 0 && (
                  <>
                    <div className="flex justify-between text-destructive">
                      <dt>Буцаасан</dt>
                      <dd className="tabular-nums">−{formatPrice(order.refundedMnt)}</dd>
                    </div>
                    <div className="flex justify-between font-medium">
                      <dt>Цэвэр</dt>
                      <dd className="tabular-nums">{formatPrice(order.totalMnt - order.refundedMnt)}</dd>
                    </div>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Үйл явдал</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-5 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-border">
                {activityOf(order).map((e, i) => (
                  <li key={i} className="relative grid grid-cols-[1fr_auto] gap-x-4 pl-6">
                    <span
                      className={cn(
                        "absolute top-1.5 left-0 size-[11px] rounded-full border-2 border-background ring-1 ring-foreground/20",
                        i === 0 ? "bg-caramel" : "bg-muted",
                      )}
                    />
                    <p className="font-medium">{e.title}</p>
                    <time className="text-xs text-muted-foreground tabular-nums">{stamp(e.at)}</time>
                    <p className="col-span-2 text-muted-foreground">
                      {e.text} <span className="text-xs">· {e.actor}</span>
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          <FulfillmentCard order={order} />

          <Card>
            <CardHeader>
              <CardTitle>Үйлчлүүлэгч</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <div>
                <p className="font-medium">{order.customer.name}</p>
                <a href={`mailto:${order.customer.email}`} className="text-muted-foreground hover:text-foreground hover:underline">
                  {order.customer.email}
                </a>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Хүргэх хаяг</p>
                <address className="not-italic">
                  {a.name || order.customer.name}
                  <br />
                  {a.phone}
                  <br />
                  {a.line1}
                  <br />
                  {[a.khoroo, a.district, a.city].filter(Boolean).join(", ")}
                </address>
                {order.shippingMethod && <p className="mt-1 text-xs text-muted-foreground">{SHIPPING_OPTIONS[order.shippingMethod as ShippingMethod]?.label ?? order.shippingMethod}</p>}
              </div>
              <div>
                <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Төлбөр</p>
                <p>
                  {order.paymentLabel}
                  {order.payment && <span className="text-muted-foreground"> · {paymentStatusLabel[order.payment.status]}</span>}
                </p>
                {order.payment?.invoiceId && <p className="font-mono text-xs break-all text-muted-foreground">Нэхэмжлэх {order.payment.invoiceId}</p>}
                {order.payment?.paidAt && <p className="text-xs text-muted-foreground">Төлсөн {stamp(order.payment.paidAt)}</p>}
              </div>
              <div>
                <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">И-баримт</p>
                {order.ebarimt ? (
                  <p className="font-mono text-xs break-all">
                    {order.ebarimt.ddtd}
                    {order.ebarimt.lottery && <span className="block">Сугалаа {order.ebarimt.lottery}</span>}
                  </p>
                ) : (
                  <p className="text-muted-foreground">Гаргаагүй</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {order.ebarimtRecipient?.type === "organization" ? `Байгууллага · ${order.ebarimtRecipient.regNo}` : "Хувь хүн"}
                </p>
              </div>
              {order.jobErrors.length > 0 && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                  {order.jobErrors.map((e) => (
                    <p key={e}>{e}</p>
                  ))}
                  <p className="mt-1 text-muted-foreground">Тулгалтын ажил эдгээрийг автоматаар дахин оролдоно.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
