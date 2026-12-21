import { after } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getInvoice, verifySignature } from "@/lib/verifymn";
import { runOrderJobs, settlePaid } from "@/server/payments";

// Verify.MN calls this with GET when an invoice is paid: ?order=<id>&invoiceId=…&status=PAID&amount=…&paidAt=…
// The query is only a hint. We check the signature, then ask Verify.MN for the invoice and settle from that answer.
// Must answer within 3 s; any non-2xx makes Verify.MN retry (1, 5, 30 min, 2 h).

export async function GET(req: Request) {
  const url = new URL(req.url);
  // Exactly as received: no percent-decoding of path or query.
  const signed = `${url.pathname}${url.search}`;
  if (!verifySignature(signed, req.headers.get("x-verify-signature"))) return new Response("Invalid signature", { status: 401 });

  const invoiceId = url.searchParams.get("invoiceId");
  const orderId = Number(url.searchParams.get("order"));
  if (!invoiceId || !Number.isSafeInteger(orderId)) return new Response("Bad request", { status: 400 });

  const [payment] = await db.select().from(s.payments).where(eq(s.payments.invoiceId, invoiceId));
  if (!payment || payment.orderId !== orderId) {
    await db.insert(s.paymentEvents).values({ invoiceId, orderId, source: "callback", type: "callback.unknown_invoice", error: "invoice not found for order" });
    return new Response("Unknown invoice", { status: 404 });
  }
  if (payment.status === "paid" || payment.status === "paid_needs_refund" || payment.status === "amount_mismatch") return Response.json({ ok: true });

  try {
    // Leave room in the 3 s budget for the DB work after this call.
    const invoice = await getInvoice(invoiceId, 1800);
    if (invoice.status !== "PAID") return new Response("Not paid yet", { status: 409 });
    const status = await settlePaid(payment.id, invoice, "callback");
    if (status === "paid") after(() => runOrderJobs(orderId)); // email + eBarimt after the response
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[qpay callback] failed for order", orderId, err instanceof Error ? err.message : err);
    await db
      .insert(s.paymentEvents)
      .values({ invoiceId, orderId, source: "callback", type: "callback.failed", error: err instanceof Error ? err.message : String(err) })
      .catch(() => {});
    return new Response("Try again", { status: 503 });
  }
}
