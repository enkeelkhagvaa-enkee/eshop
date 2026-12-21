import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { PayPanel } from "@/components/checkout/pay-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/lib/env";
import { getLiveInvoice, getMyCheckout } from "@/server/orders";

export const metadata: Metadata = { title: "QPay-ээр төлөх", robots: { index: false } };

export default function PayPage({ params }: PageProps<"/checkout/pay/[orderId]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6 md:pt-12">
      <Link href="/account/orders" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Миний захиалгууд
      </Link>
      <h1 className="mt-4 font-heading text-4xl font-medium tracking-tight md:text-5xl">QPay-ээр төлөх</h1>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
          <Pay params={params} />
        </Suspense>
      </div>
    </div>
  );
}

async function Pay({ params }: Pick<PageProps<"/checkout/pay/[orderId]">, "params">) {
  const { orderId } = await params;
  const order = await getMyCheckout(orderId); // ownership-checked
  if (!order) notFound();
  if (!["pending", "cancelled"].includes(order.status)) redirect(`/checkout/success?order=${order.id}`);
  const invoice = await getLiveInvoice(Number(order.id));
  if (!invoice || (order.status === "cancelled" && invoice.status !== "open" && invoice.status !== "paid_needs_refund" && invoice.status !== "amount_mismatch"))
    redirect("/cart");
  return (
    <PayPanel
      orderId={order.id}
      number={order.number}
      amountMnt={invoice.amountMnt}
      qrImage={invoice.qrImage}
      urls={invoice.urls}
      holdExpiresAt={order.holdExpiresAt ?? null}
      initial={{ orderStatus: order.status, paymentStatus: invoice.status }}
      mock={env.VERIFY_MN_MODE === "mock"}
    />
  );
}
