import type { Metadata } from "next";
import { OrderCard } from "@/components/account/order";
import { SectionHeading } from "@/components/shop/section-heading";
import { getMyOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Захиалгууд" };

export default async function OrdersPage() {
  const orders = await getMyOrders();
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <SectionHeading as="h1" eyebrow="Миний бүртгэл" title="Захиалгууд" />
        <p className="text-sm text-muted-foreground">{orders.length ? `${orders.length} захиалга, шинэ нь эхэндээ.` : "Захиалга алга."}</p>
      </div>
      <div className="space-y-3">
        {orders.map((o) => (
          <OrderCard key={o.id} order={o} />
        ))}
      </div>
    </div>
  );
}
