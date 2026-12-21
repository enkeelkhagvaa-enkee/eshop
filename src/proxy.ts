import { auth } from "@/lib/auth/server";

// Redirects signed-out visitors only. Pages re-check with requireUser()/requireAdmin(); this is not the authorization layer.
// It also finishes Google sign-in (exchanges the OAuth verifier), so it runs on any page Google returns to with one.
export default auth.middleware({ loginUrl: "/auth/sign-in" });

export const config = {
  matcher: [
    "/account/:path*",
    "/wishlist",
    "/checkout/:path*",
    "/admin/:path*",
    { source: "/((?!api|_next).*)", has: [{ type: "query", key: "neon_auth_session_verifier" }] },
  ],
};
