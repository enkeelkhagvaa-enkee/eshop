import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Fixed one-minute window counter in Postgres (works across serverless instances).
 * Returns false once `key` has been seen more than `perMinute` times this minute.
 */
export async function rateLimit(key: string, perMinute: number) {
  const window = Math.floor(Date.now() / 60_000);
  const res = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, "window", count) values (${key}, ${window}, 1)
    on conflict (key, "window") do update set count = rate_limits.count + 1
    returning count`);
  // Old windows are dead weight; trim occasionally.
  if (Math.random() < 0.01) await db.execute(sql`delete from rate_limits where "window" < ${window - 5}`);
  return Number(res.rows[0]?.count ?? 0) <= perMinute;
}
