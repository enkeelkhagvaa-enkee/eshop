import { Suspense } from "react";
import { FingerprintProvider } from "@fingerprint/react";
import { SiteHeader } from "@/components/shop/site-header";
import { SiteFooter } from "@/components/shop/site-footer";
import { SessionStore } from "@/components/shop/session-store";
import { StoreProvider } from "@/components/shop/store";
import { CartSheet } from "@/components/shop/cart";
import { CompareTray } from "@/components/shop/compare";
import { StylistChat } from "@/components/shop/stylist-chat";
import { getCatalog } from "@/server/catalog";

export default async function ShopLayout({ children }: LayoutProps<"/">) {
  // ponytail: the whole (cached) active catalog goes to the client for instant search, cart and compare; fine for
  // a few hundred products, switch those to server lookups past that.
  return (
    <StoreProvider catalog={await getCatalog()}>
      <SessionStore />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <CartSheet />
      {/* usePathname: dynamic routes (e.g. order pages) only know it at request time */}
      <Suspense>
        <CompareTray />
      </Suspense>
      {/* One identification per tab per hour: the server re-checks the event on every message.
          Without the public key (local dev only: env.ts requires it in production) the stylist is not rendered. */}
      {process.env.NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY && (
        <FingerprintProvider
          apiKey={process.env.NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY}
          region={process.env.NEXT_PUBLIC_FINGERPRINT_REGION as "us" | "eu" | "ap" | undefined}
          cache={{ storage: "sessionStorage", duration: "optimize-cost" }}
        >
          <StylistChat />
        </FingerprintProvider>
      )}
    </StoreProvider>
  );
}
