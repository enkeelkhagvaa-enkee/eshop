"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, Loader2Icon, RefreshCwIcon, SmartphoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OrderStatus, PaymentStatus } from "@/lib/catalog";
import { cn, formatPrice } from "@/lib/utils";
import { cancelCheckout } from "@/server/checkout";

type Props = {
  orderId: string;
  number: string;
  amountMnt: number;
  qrImage: string | null;
  urls: { name: string; logo: string; link: string }[];
  holdExpiresAt: string | null;
  initial: { orderStatus: OrderStatus; paymentStatus: PaymentStatus | null };
  mock: boolean;
};

const POLL_MS = 3000;

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  const left = Math.max(0, Date.parse(until) - now);
  return { left, label: `${Math.floor(left / 60_000)}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, "0")}` };
}

/** QR + bank links; asks our server (never Verify.MN directly) every 3 s while the tab is visible. */
export function PayPanel(props: Props) {
  const router = useRouter();
  const [state, setState] = useState(props.initial);
  const [holdUntil, setHoldUntil] = useState(props.holdExpiresAt);
  const [checking, setChecking] = useState(false);
  const [cancelling, startCancel] = useTransition();
  const countdown = useCountdown(state.orderStatus === "pending" ? holdUntil : null);
  const inFlight = useRef(false);

  const done = state.paymentStatus === "paid" || state.paymentStatus === "paid_needs_refund" || state.paymentStatus === "amount_mismatch";

  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(`/api/payments/${props.orderId}/status`, { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as { orderStatus: OrderStatus; paymentStatus: PaymentStatus | null; holdExpiresAt: string | null };
      setState({ orderStatus: next.orderStatus, paymentStatus: next.paymentStatus });
      setHoldUntil(next.holdExpiresAt);
      if (next.paymentStatus === "paid") router.replace(`/checkout/success?order=${props.orderId}`);
    } catch {
      // network blip: the next tick tries again
    } finally {
      inFlight.current = false;
    }
  }, [props.orderId, router]);

  useEffect(() => {
    if (done || state.paymentStatus === "expired" || state.paymentStatus === "create_failed") return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const startPolling = () => {
      clearInterval(timer);
      if (document.visibilityState === "visible") timer = setInterval(check, POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check(); // back from the bank app: check right away
      startPolling();
    };
    startPolling();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [check, done, state.paymentStatus]);

  async function checkNow() {
    setChecking(true);
    await check();
    setChecking(false);
  }

  const cancel = () =>
    startCancel(async () => {
      await cancelCheckout(Number(props.orderId)).catch(() => false);
      router.push("/checkout/cancel");
    });

  if (state.paymentStatus === "paid_needs_refund" || state.paymentStatus === "amount_mismatch")
    return (
      <Notice title="Таны төлбөр орж ирсэн ч шийдвэрлэх асуудал гарлаа" tone="bad">
        Таны төлбөр барааг хадгалах хугацаа дууссаны дараа орж ирсэн, эсвэл дүн нь зөрсөн байна. Бид мөнгийг тань дансаар буцааж,
        удахгүй холбогдоно. Танаас өөр зүйл шаардлагагүй.
      </Notice>
    );
  if (state.paymentStatus === "create_failed")
    return <Notice title="Төлбөр эхэлж чадсангүй">Төлбөр хасагдаагүй. Сагс руугаа буцаж, хэсэг хүлээгээд дахин оролдоно уу.</Notice>;

  const closed = state.orderStatus !== "pending";
  return (
    <div className="grid gap-8 md:grid-cols-[18rem_1fr] md:items-start">
      <div className="mx-auto w-full max-w-72">
        <div className={cn("relative aspect-square overflow-hidden rounded-2xl border bg-white p-3", closed && "opacity-40")}>
          {props.qrImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- base64 PNG from QPay
            <img src={`data:image/png;base64,${props.qrImage}`} alt={`${props.number}-ийн QPay QR код`} className="size-full object-contain [image-rendering:pixelated]" />
          ) : (
            <div className="grid size-full place-items-center">
              <Loader2Icon className="animate-spin text-muted-foreground" />
            </div>
          )}
          {props.mock && <span className="absolute top-2 left-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">MOCK</span>}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">Монголын аль ч банкны аппаар уншуулна уу</p>
      </div>

      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-4 rounded-2xl border bg-card p-5 text-sm">
          <div>
            <dt className="text-muted-foreground">Дүн</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatPrice(props.amountMnt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Захиалга</dt>
            <dd className="mt-1 text-2xl font-semibold">{props.number}</dd>
          </div>
          <div className="col-span-2">
            {closed ? (
              <p className="text-destructive">
                Хадгалж байсан барааг чөлөөллөө. Хэрэв та аль хэдийн төлсөн бол энэ хуудсыг хаалгүй байгаарай: бараа байгаа тохиолдолд
                төлбөрийг тань хүлээн авч баталгаажуулна.
              </p>
            ) : (
              <p className="text-muted-foreground">
                Барааг хадгалах хугацаа: <span className="font-medium text-foreground tabular-nums">{countdown?.label ?? "30:00"}</span>
              </p>
            )}
          </div>
        </dl>

        <div className="rounded-2xl bg-secondary p-5 text-sm">
          <p className="font-medium">Хүлээн авагч «БАТУ МАЙНД» гэж харагдана</p>
          <p className="mt-1 text-muted-foreground">
            Төлбөрийг Verify.MN-ээр дамжуулан хүлээн авдаг тул банкны апп дээр хүлээн авагч «БАТУ МАЙНД» гэж харагдана. Гүйлгээний утга
            дээр “{props.number}” гэж бичигдэнэ.
          </p>
        </div>

        {props.urls.length > 0 && !closed && (
          <div className={props.mock ? "" : "md:hidden"}>
            <p className="mb-3 flex items-center gap-2 text-sm font-medium">
              <SmartphoneIcon className="size-4" /> Банкны аппаа нээх
            </p>
            <ul className="grid grid-cols-2 gap-2">
              {props.urls.map((u) => (
                <li key={u.name}>
                  <a href={u.link} className="flex items-center gap-2 rounded-xl border bg-card p-3 text-sm hover:border-foreground/40">
                    {u.logo && (
                      // eslint-disable-next-line @next/next/no-img-element -- bank logos come from qpay.mn
                      <img src={u.logo} alt="" className="size-7 rounded-md object-contain" loading="lazy" />
                    )}
                    <span className="truncate">{u.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button size="lg" className="h-12 flex-1 rounded-full" onClick={checkNow} disabled={checking}>
            {checking ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            Төлсөн · одоо шалгах
          </Button>
          {!closed && (
            <Button size="lg" variant="outline" className="h-12 rounded-full" onClick={cancel} disabled={cancelling}>
              {cancelling && <Loader2Icon className="animate-spin" />}
              Цуцлах
            </Button>
          )}
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <CheckIcon className="size-3.5" /> QPay төлбөрийг баталгаажуулмагц энэ хуудас автоматаар шинэчлэгдэнэ.
        </p>
        {props.mock && (
          <p className="text-xs text-amber-800">
            Туршилтын горим: төлбөр хийснийг дуурайхын тулд «Туршилтын банк» холбоосыг дарна уу, эсвэл <code>/api/verify/qpay/mock-pay?invoice=…</code> хаягийг нээнэ үү.
          </p>
        )}
      </div>
    </div>
  );
}

function Notice({ title, children, tone }: { title: string; children: React.ReactNode; tone?: "bad" }) {
  return (
    <div className={cn("rounded-2xl border p-6", tone === "bad" ? "border-destructive/30 bg-destructive/5" : "bg-card")}>
      <p className="font-heading text-2xl">{title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
