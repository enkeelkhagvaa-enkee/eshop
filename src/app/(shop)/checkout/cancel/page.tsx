import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBagIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Захиалга цуцлагдлаа" };

export default function CheckoutCancelPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 pt-16 text-center sm:px-6 md:pt-24">
      <span className="grid size-14 place-items-center rounded-full bg-secondary">
        <ShoppingBagIcon className="size-6 text-caramel" />
      </span>
      <h1 className="mt-6 font-heading text-3xl font-medium tracking-tight md:text-4xl">Захиалга цуцлагдлаа</h1>
      <p className="mt-3 text-muted-foreground">
        Таны сагс хэвээрээ хадгалагдсан, хадгалж байсан бараа нөөцөд буцсан тул цөөн үлдсэн бараа сонирхож байвал удалгүй
        захиалаарай. Хэрэв та QPay нэхэмжлэхийг аль хэдийн төлсөн бол санаа зовох хэрэггүй: бид илрүүлж, баталгаажуулах эсвэл буцаан олгоно.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/cart" className={cn(buttonVariants(), "h-12 rounded-full px-7")}>
          Сагс руу буцах
        </Link>
        <Link href="/products" className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-full px-7")}>
          Үргэлжлүүлэн үзэх
        </Link>
      </div>
    </div>
  );
}
