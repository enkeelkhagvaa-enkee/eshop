import { after } from "next/server";
import { getUser } from "@/lib/auth/server";
import { rateLimit } from "@/lib/rate-limit";
import { paymentStatusFor, runOrderJobs } from "@/server/payments";

// The pay page polls this every 3 s. Ownership-checked; Verify.MN itself is asked at most once per 3 s per invoice.
export async function GET(_req: Request, ctx: RouteContext<"/api/payments/[orderId]/status">) {
  const user = await getUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const orderId = Number((await ctx.params).orderId);
  if (!Number.isSafeInteger(orderId)) return Response.json({ error: "not found" }, { status: 404 });
  if (!(await rateLimit(`status:${user.id}`, 60))) return Response.json({ error: "slow down" }, { status: 429 });

  const status = await paymentStatusFor(orderId, user.id);
  if (!status) return Response.json({ error: "not found" }, { status: 404 });
  if (status.paymentStatus === "paid") after(() => runOrderJobs(orderId));
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}
