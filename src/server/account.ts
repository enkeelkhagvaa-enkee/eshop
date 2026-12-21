"use server";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { auth, requireUser } from "@/lib/auth/server";

/**
 * Deletes the signed-in shopper's account. Neon's managed auth has no self-serve delete (POST /delete-user is 404),
 * so the auth row is removed directly: Postgres cascades sessions, linked accounts, cart, wishlist and reviews,
 * and unlinks orders (user_id → null) so they stay in the books.
 */
export async function deleteAccount() {
  const user = await requireUser();
  await auth.signOut(); // clears this browser's session cookies while the session still exists
  await db.execute(sql`delete from neon_auth."user" where id = ${user.id}`);
}
