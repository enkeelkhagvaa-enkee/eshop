import { redirect } from "next/navigation";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { env } from "@/lib/env";
import { getInvoice, mock } from "@/lib/verifymn";
import { runOrderJobs, settlePaid } from "@/server/payments";

// Development only (VERIFY_MN_MODE=mock): stands in for "the shopper paid in their bank app" and then behaves like
// the callback. env.ts refuses mock mode on the production deployment.
export async function GET(req: Request) {
  if (env.VERIFY_MN_MODE !== "mock") return new Response("Not found", { status: 404 });
  const user = await getUser();
  const invoiceId = new URL(req.url).searchParams.get("invoice") ?? "";
  const [p] = await db.select().from(s.payments).where(eq(s.payments.invoiceId, invoiceId));
  if (!user || !p) return new Response("Not found", { status: 404 });
  const [o] = await db.select({ userId: s.orders.userId }).from(s.orders).where(eq(s.orders.id, p.orderId));
  if (o?.userId !== user.id) return new Response("Not found", { status: 404 });

  mock.pay(invoiceId);
  const status = await settlePaid(p.id, await getInvoice(invoiceId), "callback");
  if (status === "paid") after(() => runOrderJobs(p.orderId));
  redirect(`/checkout/pay/${p.orderId}`);
}
