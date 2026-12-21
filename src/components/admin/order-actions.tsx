"use client";

import { useState } from "react";
import { Loader2Icon, MailIcon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CARRIERS as CARRIER_NAMES, MANUAL_NEXT, orderStatusLabel, type AdminOrder, type OrderStatus } from "@/lib/catalog";
import { recordRefund, resendConfirmation, updateOrder } from "@/server/admin";
import { formatPrice } from "@/lib/utils";

const CARRIERS = CARRIER_NAMES.map((c) => ({ value: c, label: c }));

export function ResendConfirmationButton({ order }: { order: AdminOrder }) {
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    const error = await resendConfirmation(Number(order.id)).catch(() => "Алдаа гарлаа.");
    setSending(false);
    if (error) toast.error("Баталгаажуулалт илгээгдсэнгүй", { description: error });
    else toast.success("Баталгаажуулалт илгээлээ", { description: order.customer.email });
  }

  return (
    <Button variant="outline" onClick={send} disabled={sending || order.status === "pending" || order.status === "cancelled"}>
      {sending ? <Loader2Icon className="animate-spin" /> : <MailIcon />}
      Баталгаажуулалт дахин илгээх
    </Button>
  );
}

export function RefundDialog({ order }: { order: AdminOrder }) {
  const maxMnt = order.totalMnt - order.refundedMnt;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(maxMnt));
  const [restock, setRestock] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [refunding, setRefunding] = useState(false);
  const amountMnt = Math.round(Number(amount));
  const valid = amountMnt > 0 && amountMnt <= maxMnt;
  const lateUnfulfilled = order.status === "cancelled";
  const refundable =
    maxMnt > 0 &&
    (["paid", "processing", "shipped", "delivered", "partially_refunded"].includes(order.status) ||
      (lateUnfulfilled && (order.payment?.status === "paid_needs_refund" || order.payment?.status === "amount_mismatch")));

  async function confirm() {
    setRefunding(true);
    const error = await recordRefund(Number(order.id), { amountMnt, reason, bankReference, restockSlugs: restock }).catch(() => "Алдаа гарлаа.");
    setRefunding(false);
    if (error) return toast.error("Буцаалт бүртгэгдсэнгүй", { description: error });
    toast.success(`${formatPrice(amountMnt)}-ийн буцаалт бүртгэлээ`, { description: restock.length ? "Бараа нөөцөд буцлаа" : undefined });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" disabled={!refundable} />}>
        <RotateCcwIcon /> Буцаалт бүртгэх
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{order.number}-ийн буцаалт бүртгэх</DialogTitle>
          <DialogDescription>
            <strong className="text-foreground">Энэ үйлдэл мөнгө илгээхгүй.</strong> QPay төлбөрийг буцаах боломжгүй: эхлээд дэлгүүрийн
            данснаас үйлчлүүлэгч рүү мөнгийг шилжүүлээд, дараа нь энд бүртгэнэ. Дээд тал нь {formatPrice(maxMnt)} буцаах боломжтой.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="refund-amount">Дүн</Label>
            <button
              type="button"
              className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              onClick={() => setAmount(String(maxMnt))}
            >
              Дээд дүнгээр
            </button>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">₮</span>
            <Input
              id="refund-amount"
              type="number"
              min={1}
              max={maxMnt}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={!valid}
              className="pl-6 tabular-nums"
            />
          </div>
          {!valid && <p className="text-xs text-destructive">₮1-ээс {formatPrice(maxMnt)} хүртэлх дүн оруулна уу.</p>}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="refund-ref">Банкны гүйлгээний дугаар</Label>
          <Input id="refund-ref" value={bankReference} onChange={(e) => setBankReference(e.target.value)} placeholder="Банкны хуулганаас" className="font-mono text-xs" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="refund-reason">Шалтгаан</Label>
          <Input id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="жишээ нь: Хүргэлтээр эвдэрсэн" />
        </div>

        <fieldset className="grid gap-2" disabled={lateUnfulfilled}>
          <legend className="mb-2 text-sm font-medium">Барааг нөөцөд буцаах</legend>
          {order.items.map((it) => {
            const id = `restock-${it.slug}`;
            return (
              <label key={it.slug} htmlFor={id} className="flex items-center gap-3 rounded-lg border p-2.5 text-sm">
                <Checkbox
                  id={id}
                  checked={restock.includes(it.slug)}
                  onCheckedChange={(c) => setRestock((r) => (c ? [...r, it.slug] : r.filter((s) => s !== it.slug)))}
                />
                <span className="min-w-0 flex-1 truncate">
                  {it.qty} × {it.name}
                  {it.options && <span className="text-muted-foreground"> · {it.options}</span>}
                </span>
                <span className="text-muted-foreground tabular-nums">{formatPrice(it.unitPriceMnt * it.qty)}</span>
              </label>
            );
          })}
        </fieldset>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Болих</DialogClose>
          <Button variant="destructive" disabled={!valid || refunding || bankReference.trim().length < 3 || reason.trim().length < 3} onClick={confirm}>
            {refunding && <Loader2Icon className="animate-spin" />}
            {valid ? `${formatPrice(amountMnt)} буцаалт бүртгэх` : "Буцаалт бүртгэх"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FulfillmentCard({ order }: { order: AdminOrder }) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [carrier, setCarrier] = useState(order.carrier ?? CARRIER_NAMES[0]);
  const statusItems = [order.status, ...(MANUAL_NEXT[order.status] ?? [])].map((value) => ({ value, label: orderStatusLabel[value] }));
  const [tracking, setTracking] = useState(order.trackingNumber ?? "");
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await updateOrder(Number(order.id), { status, carrier, trackingNumber: tracking, notify }).catch(() => null);
    setSaving(false);
    if (!res) toast.error("Захиалгыг шинэчилж чадсангүй");
    else if (res.error) toast.error("Захиалгыг шинэчилж чадсангүй", { description: res.error });
    else if (res.emailError) toast.warning("Захиалга шинэчлэгдсэн ч и-мэйл илгээгдсэнгүй", { description: res.emailError });
    else toast.success("Захиалга шинэчлэгдлээ", { description: orderStatusLabel[status] + (res.emailed ? " · үйлчлүүлэгчид и-мэйл илгээсэн" : "") });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Биелэлт</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="order-status">Төлөв</Label>
            <Select items={statusItems} value={status} onValueChange={(v) => v && setStatus(v as OrderStatus)}>
              <SelectTrigger id="order-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusItems.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-[9rem_1fr] gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="carrier">Хүргэлтийн хэлбэр</Label>
              <Select items={CARRIERS} value={carrier} onValueChange={(v) => v && setCarrier(v)}>
                <SelectTrigger id="carrier" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CARRIERS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="tracking">Хяналтын дугаар / жолоочийн тэмдэглэл</Label>
              <Input id="tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} className="font-mono text-xs" />
            </div>
          </div>
          <Label className="font-normal text-muted-foreground">
            <Checkbox checked={notify} onCheckedChange={(c) => setNotify(c === true)} />
            Илгээх эсвэл хүргэх үед үйлчлүүлэгчид и-мэйл илгээх
          </Label>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2Icon className="animate-spin" />}
            Хадгалах
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
