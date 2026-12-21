import type { Metadata } from "next";
import Link from "next/link";
import { MapPinIcon, SparklesIcon } from "lucide-react";
import { DeleteAccountDialog, ProfileForm } from "@/components/account/account-forms";
import { AddressLines, OrderCard } from "@/components/account/order";
import { SectionHeading } from "@/components/shop/section-heading";
import { requireUser } from "@/lib/auth/server";
import { formatDate } from "@/lib/utils";
import { getMyOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Миний бүртгэл" };

const card = "rounded-2xl border bg-card p-5 sm:p-6";
const cardTitle = "font-heading text-xl font-medium";

export default async function AccountPage() {
  const [user, orders] = await Promise.all([requireUser(), getMyOrders()]);
  const address = orders.find((o) => o.shippingAddress.line1)?.shippingAddress;
  const firstName = user.name.split(" ")[0] || "there";
  return (
    <div className="space-y-12">
      <div className="space-y-2">
        <SectionHeading as="h1" eyebrow="Миний бүртгэл" title={`Сайн байна уу, ${firstName}.`} />
        <p className="text-sm text-muted-foreground">{formatDate(user.createdAt)}-аас хойш гишүүн</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className={card}>
          <h2 className={cardTitle}>Профайл</h2>
          <div className="mt-5">
            <ProfileForm name={user.name} email={user.email} />
          </div>
        </section>
        <section className={card}>
          <div className="flex items-center justify-between">
            <h2 className={cardTitle}>Үндсэн хаяг</h2>
            <MapPinIcon className="size-4 text-caramel" />
          </div>
          {address ? (
            <>
              <p className="mt-5 text-sm font-medium">{address.name || user.name}</p>
              <AddressLines address={address} />
              <p className="mt-5 border-t pt-4 text-xs leading-5 text-muted-foreground">
                Сүүлийн захиалгаас хадгалсан. Захиалах үедээ өөр хаяг оруулж болно.
              </p>
            </>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">Хаяг алга. Захиалахдаа оруулсан хаяг энд хадгалагдана.</p>
          )}
        </section>
      </div>

      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-heading text-2xl font-medium">Сүүлийн захиалгууд</h2>
          <Link href="/account/orders" className="text-sm font-medium underline-offset-4 hover:underline">
            Бүгдийг харах
          </Link>
        </div>
        <div className="space-y-3">
          {orders.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">Захиалга алга.</p>}
          {orders.slice(0, 2).map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <div>
          <h2 className="font-heading text-2xl font-medium">AI зөвлөхтэй хийсэн яриа</h2>
          <p className="mt-1 text-sm text-muted-foreground">Maison зөвлөхтэй хийсэн яриа таны бүртгэлд хадгалагдана.</p>
        </div>
        {/* ponytail: chats aren't persisted yet (PLAN.md Phase 8); list them here once they are. */}
        <p className="flex items-center gap-3 rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
          <SparklesIcon className="size-4 shrink-0 text-caramel" /> Хадгалсан яриа алга.
        </p>
      </section>

      <section className="rounded-2xl border border-destructive/30 p-5 sm:p-6">
        <h2 className="font-heading text-xl font-medium">Бүртгэл устгах</h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Профайл, хадгалсан бараа, сэтгэгдэл, AI яриагаа бүрмөсөн устгана. Өмнөх захиалгууд нягтлан бодох бүртгэлд
          хадгалагдах боловч тантай холбоогүй болно.
        </p>
        <div className="mt-5">
          <DeleteAccountDialog />
        </div>
      </section>
    </div>
  );
}
