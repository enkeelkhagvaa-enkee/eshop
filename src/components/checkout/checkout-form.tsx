"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2Icon, LockIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyBag } from "@/components/shop/cart";
import { useCartDetails, useStore } from "@/components/shop/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { SHIPPING_OPTIONS, shippingFor, UB, vatOf, type Address, type EbarimtRecipient, type ShippingMethod } from "@/lib/catalog";
import { cn, formatPrice } from "@/lib/utils";
import { startCheckout } from "@/server/checkout";

export const REGIONS = [
  UB, "Архангай", "Баян-Өлгий", "Баянхонгор", "Булган", "Говь-Алтай", "Говьсүмбэр", "Дархан-Уул", "Дорноговь", "Дорнод",
  "Дундговь", "Завхан", "Орхон", "Өвөрхангай", "Өмнөговь", "Сүхбаатар", "Сэлэнгэ", "Төв", "Увс", "Ховд", "Хөвсгөл", "Хэнтий",
];
const UB_DISTRICTS = ["Багануур", "Багахангай", "Баянгол", "Баянзүрх", "Налайх", "Сонгинохайрхан", "Сүхбаатар", "Хан-Уул", "Чингэлтэй"];

type Defaults = { address: Address | null; method: string | null; recipient: EbarimtRecipient | null; name: string };

const field = "grid gap-1.5";
const select = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

export function CheckoutForm({ defaults }: { defaults: Defaults }) {
  const { lines, subtotalMnt, count } = useCartDetails();
  const { ready } = useStore();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  const a = defaults.address;
  const [form, setForm] = useState({
    name: a?.name ?? defaults.name,
    phone: a?.phone ?? "",
    city: a?.city ?? UB,
    district: a?.district ?? "",
    khoroo: a?.khoroo ?? "",
    line1: a?.line1 ?? "",
  });
  const inUb = form.city === UB;
  const [ubMethod, setUbMethod] = useState<ShippingMethod>(defaults.method === "ub_express" ? "ub_express" : "ub_standard");
  const method: ShippingMethod = inUb ? ubMethod : "countryside";
  const [receiptType, setReceiptType] = useState<"person" | "organization">(defaults.recipient?.type ?? "person");
  const [consumerNo, setConsumerNo] = useState(defaults.recipient?.type === "person" ? (defaults.recipient.consumerNo ?? "") : "");
  const [regNo, setRegNo] = useState(defaults.recipient?.type === "organization" ? defaults.recipient.regNo : "");

  if (!ready) return <Skeleton className="h-[32rem] rounded-2xl" />;
  if (!lines.length) return <EmptyBag />;

  const shippingMnt = shippingFor(method, subtotalMnt);
  const totalMnt = subtotalMnt + shippingMnt;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const invalid = (name: string) => error?.field === name || undefined;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await startCheckout({
        ...form,
        shippingMethod: method,
        receipt: receiptType === "organization" ? { type: "organization", regNo } : { type: "person", consumerNo },
      }).catch(() => ({ error: "Алдаа гарлаа. Дахин оролдоно уу." }) as const);
      if ("orderId" in res) return router.push(`/checkout/pay/${res.orderId}`);
      if ("signIn" in res) return router.push("/auth/sign-in?next=/checkout");
      setError({ message: res.error, field: "field" in res ? res.field : undefined });
      toast.error("Төлбөр рүү шилжиж чадсангүй", { description: res.error });
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_24rem] lg:gap-16">
      <div className="space-y-8">
        <section className="space-y-4">
          <h2 className="font-heading text-2xl">Хүргэлтийн мэдээлэл</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={field}>
              <Label htmlFor="name">Хүлээн авагчийн нэр</Label>
              <Input id="name" autoComplete="name" value={form.name} onChange={set("name")} aria-invalid={invalid("name")} required />
            </div>
            <div className={field}>
              <Label htmlFor="phone">Утас</Label>
              <Input id="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="8 оронтой" value={form.phone} onChange={set("phone")} aria-invalid={invalid("phone")} required />
            </div>
            <div className={field}>
              <Label htmlFor="city">Хот / аймаг</Label>
              <select id="city" className={select} value={form.city} onChange={set("city")} aria-invalid={invalid("city")}>
                {REGIONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className={field}>
              <Label htmlFor="district">{inUb ? "Дүүрэг" : "Сум"}</Label>
              {inUb ? (
                <select id="district" className={select} value={form.district} onChange={set("district")} aria-invalid={invalid("district")} required>
                  <option value="" disabled>
                    Дүүрэг сонгох
                  </option>
                  {UB_DISTRICTS.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              ) : (
                <Input id="district" value={form.district} onChange={set("district")} aria-invalid={invalid("district")} required />
              )}
            </div>
            <div className={field}>
              <Label htmlFor="khoroo">{inUb ? "Хороо" : "Баг"}</Label>
              <Input id="khoroo" placeholder={inUb ? "жишээ нь 11-р хороо" : ""} value={form.khoroo} onChange={set("khoroo")} />
            </div>
            <div className={cn(field, "sm:col-span-2")}>
              <Label htmlFor="line1">Дэлгэрэнгүй хаяг</Label>
              <Input id="line1" autoComplete="street-address" placeholder="Байр, орц, давхар, тоот; жолоочид зориулсан тэмдэглэгээ" value={form.line1} onChange={set("line1")} aria-invalid={invalid("line1")} required />
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="font-heading text-2xl">Хүргэлт</h2>
          <div className="grid gap-3">
            {(inUb ? (["ub_standard", "ub_express"] as const) : (["countryside"] as const)).map((m) => {
              const price = shippingFor(m, subtotalMnt);
              return (
                <label key={m} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-4 text-sm", method === m && "border-foreground")}>
                  <input type="radio" name="method" className="accent-foreground" checked={method === m} onChange={() => m !== "countryside" && setUbMethod(m)} />
                  <span className="flex-1">{SHIPPING_OPTIONS[m].label}</span>
                  <span className="tabular-nums">{price ? formatPrice(price) : "Үнэгүй"}</span>
                </label>
              );
            })}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="font-heading text-2xl">И-баримт</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["person", "organization"] as const).map((t) => (
              <label key={t} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-4 text-sm", receiptType === t && "border-foreground")}>
                <input type="radio" name="receipt" className="accent-foreground" checked={receiptType === t} onChange={() => setReceiptType(t)} />
                {t === "person" ? "Хувь хүн" : "Байгууллага"}
              </label>
            ))}
          </div>
          {receiptType === "person" ? (
            <div className={field}>
              <Label htmlFor="consumerNo">И-баримтын хэрэглэгчийн дугаар (заавал биш)</Label>
              <Input id="consumerNo" inputMode="numeric" placeholder="8 оронтой: баримтыг таны и-баримтын бүртгэл рүү илгээнэ" value={consumerNo} onChange={(e) => setConsumerNo(e.target.value)} aria-invalid={invalid("receipt.consumerNo")} />
            </div>
          ) : (
            <div className={field}>
              <Label htmlFor="regNo">Байгууллагын регистрийн дугаар</Label>
              <Input id="regNo" inputMode="numeric" placeholder="7 оронтой" value={regNo} onChange={(e) => setRegNo(e.target.value)} aria-invalid={invalid("receipt.regNo")} required />
            </div>
          )}
        </section>
      </div>

      <aside className="h-fit space-y-5 rounded-2xl border bg-card p-6 lg:sticky lg:top-28">
        <h2 className="font-heading text-2xl">Таны захиалга</h2>
        <ul className="space-y-3">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-3 text-sm">
              <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                <Image src={l.product.image} alt={l.product.name} fill sizes="48px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.product.name}</span>
                <span className="text-muted-foreground">{[l.color, l.size, `${l.qty} ширхэг`].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="tabular-nums">{formatPrice(l.lineTotalMnt)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-3 border-t pt-5 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Барааны дүн ({count} бараа)</dt>
            <dd className="tabular-nums">{formatPrice(subtotalMnt)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Хүргэлт</dt>
            <dd className="tabular-nums">{shippingMnt ? formatPrice(shippingMnt) : "Үнэгүй"}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>Үүнд НӨАТ</dt>
            <dd className="tabular-nums">{formatPrice(vatOf(totalMnt))}</dd>
          </div>
          <div className="flex justify-between border-t pt-4 text-base font-semibold">
            <dt>Нийт</dt>
            <dd className="tabular-nums">{formatPrice(totalMnt)}</dd>
          </div>
        </dl>
        {error && !error.field && <p className="text-sm text-destructive">{error.message}</p>}
        <Button type="submit" size="lg" className="h-12 w-full rounded-full" disabled={pending}>
          {pending ? <Loader2Icon className="animate-spin" /> : <LockIcon />}
          QPay-ээр төлөх
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Таныг төлбөр хийх хооронд барааг 30 минут хадгална. Эцсийн үнийг дараагийн алхамд баталгаажуулна.
        </p>
      </aside>
    </form>
  );
}
