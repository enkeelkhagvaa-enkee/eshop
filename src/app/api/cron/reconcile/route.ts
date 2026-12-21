import { timingSafeEqual } from "node:crypto";
import { reconcile } from "@/server/payments";

// Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Also callable by hand with the same header.
export async function GET(req: Request) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`);
  if (!process.env.CRON_SECRET || given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("Unauthorized", { status: 401 });
  const summary = await reconcile();
  return Response.json(summary);
}
