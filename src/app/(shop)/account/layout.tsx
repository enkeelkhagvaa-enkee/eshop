import { Suspense } from "react";
import { AccountNav } from "@/components/account/account-nav";
import { requireUser } from "@/lib/auth/server";

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 pt-8 sm:px-6 md:grid-cols-[13rem_1fr] md:gap-12 md:pt-14 lg:gap-16">
      <Suspense fallback={<AccountNav />}>
        <SignedInNav />
      </Suspense>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

async function SignedInNav() {
  return <AccountNav user={await requireUser()} />;
}
