import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createNeonAuth } from "@neon/auth/next/server";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});

// One session lookup per request, however many components ask. Reads cookies, so render callers inside <Suspense>.
export const getUser = cache(async () => {
  await connection(); // stop prerendering here, before the SDK touches cookies (otherwise it logs a caught rejection)
  const user = (await auth.getSession()).data?.user;
  // `role` comes from Neon Auth's admin plugin ("admin" | "user"); the SDK's user type doesn't declare it yet.
  return user ? (user as typeof user & { role?: string | null }) : null;
});
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/auth/sign-in");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}
