import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { getLastCheckoutDetails } from "@/server/orders";

export const metadata: Metadata = { title: "Захиалах", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 pb-16 sm:px-6 md:pt-12">
      <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Захиалах</h1>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
          <Checkout />
        </Suspense>
      </div>
    </div>
  );
}

async function Checkout() {
  const user = await requireUser();
  const last = await getLastCheckoutDetails(user.id);
  return <CheckoutForm defaults={{ address: last?.address ?? null, method: last?.method ?? null, recipient: last?.recipient ?? null, name: user.name }} />;
}
