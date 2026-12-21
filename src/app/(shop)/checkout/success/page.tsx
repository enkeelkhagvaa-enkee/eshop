import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { AddressLines, OrderItems, OrderTotals } from "@/components/account/order";
import { Eyebrow } from "@/components/shop/section-heading";
import { buttonVariants } from "@/components/ui/button";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { getMyCheckout } from "@/server/orders";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Захиалга баталгаажлаа" };

const NEXT_STEPS = [
  ["Бид савлана", "Таны захиалгыг Улаанбаатар дахь агуулахад нэг ажлын өдрийн дотор савлана."],
  ["Хүргэлтэд гарна", "Улаанбаатарт жолооч хүргэхээсээ өмнө залгана; орон нутгийн захиалгыг автобусны каргогоор илгээж, тасалбарын мэдээллийг илгээнэ."],
  ["Хүссэн үедээ шалгаарай", "Бүртгэлийнхээ «Захиалгууд» хэсгээс алхам бүрийг хянах боломжтой."],
];

export default function CheckoutSuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-16 h-96 max-w-5xl rounded-2xl" />}>
      <Confirmation searchParams={searchParams} />
    </Suspense>
  );
}

async function Confirmation({ searchParams }: Pick<PageProps<"/checkout/success">, "searchParams">) {
  const [user, { order: id }] = await Promise.all([requireUser(), searchParams]);
  // Never trust the URL: the order is re-read from the DB (ownership-checked) and must be paid there.
  const order = typeof id === "string" ? await getMyCheckout(id) : undefined;
  if (!order) redirect("/account/orders");
  if (order.status === "pending") redirect(`/checkout/pay/${order.id}`);
  if (order.status === "cancelled") redirect(`/account/orders/${order.id}`);
  return (
    <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6 md:pt-16">
      <div className="flex flex-col items-center text-center">
        <span className="grid size-14 place-items-center rounded-full bg-foreground text-background">
          <CheckIcon className="size-6" strokeWidth={2.5} />
        </span>
        <Eyebrow className="mt-6">Захиалга баталгаажлаа</Eyebrow>
        <h1 className="mt-3 font-heading text-4xl font-medium tracking-tight md:text-5xl">Баярлалаа, {user.name.split(" ")[0]}.</h1>
        <p className="mt-3 max-w-md text-muted-foreground">
          <span className="font-medium text-foreground">{order.number}</span> захиалгын төлбөр төлөгдлөө. Баталгаажуулах и-мэйлийг{" "}
          <span className="font-medium text-foreground">{user.email}</span> хаяг руу илгээж байна
          {order.ebarimt ? ", и-баримт тань гарсан." : "; и-баримт удахгүй гарна."}
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
        <section className="rounded-2xl border bg-card p-5 sm:p-6">
          <h2 className="font-heading text-xl font-medium">Таны захиалга</h2>
          <div className="mt-5">
            <OrderItems order={order} />
          </div>
          <div className="mt-6 border-t pt-5">
            <OrderTotals order={order} />
          </div>
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="font-heading text-xl font-medium">Хүргэх хаяг</h2>
            <p className="mt-4 text-sm font-medium">{order.shippingAddress.name}</p>
            <AddressLines address={order.shippingAddress} />
          </section>
          <section className="rounded-2xl bg-secondary p-5 sm:p-6">
            <h2 className="font-heading text-xl font-medium">Дараа нь юу болох вэ</h2>
            <ol className="mt-5 space-y-4">
              {NEXT_STEPS.map(([title, body], i) => (
                <li key={title} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-background text-xs font-medium">{i + 1}</span>
                  <span className="text-sm">
                    <span className="block font-medium">{title}</span>
                    <span className="text-muted-foreground">{body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href={`/account/orders/${order.id}`} className={cn(buttonVariants(), "h-12 rounded-full px-7")}>
          Захиалга харах
        </Link>
        <Link href="/products" className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-full px-7")}>
          Худалдан авалтаа үргэлжлүүлэх
        </Link>
      </div>
    </div>
  );
}
