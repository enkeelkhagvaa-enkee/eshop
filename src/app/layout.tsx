import type { Metadata } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import { STORE_NAME } from "@/components/shop/logo";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// Mongolian needs Cyrillic plus Ө/Ү (U+04E8, U+04AE), which Google ships in "cyrillic-ext". Newsreader, the
// reference serif, has no Cyrillic, so Source Serif 4 (same optical-size axis and italics) replaces it.
// next/font needs literal options, so the subsets are repeated in each call.
const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const serif = Source_Serif_4({ variable: "--font-serif", subsets: ["latin", "cyrillic", "cyrillic-ext"], style: ["normal", "italic"], axes: ["opsz"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: STORE_NAME, template: `%s · ${STORE_NAME}` },
  description: "Өдөр тутмын амьдралд зориулан нямбай сонгосон гэр ахуйн бараа.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="mn" className={`${sans.variable} ${mono.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
