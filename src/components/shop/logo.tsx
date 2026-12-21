import Link from "next/link";
import { cn } from "@/lib/utils";

export const STORE_NAME = "Maison";

// A shopping bag whose handle is an arch. Stroke-only so it inherits text color.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden className={className}>
      <path d="M6.5 11h19v14.5a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5z" />
      <path d="M11.5 14.5V9a4.5 4.5 0 0 1 9 0v5.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${STORE_NAME} нүүр хуудас`} className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="size-8" />
      {/* Newsreader's capitals sit ~0.09em above the line box's middle; nudge them onto the mark's center. */}
      <span className="translate-y-[0.09em] font-heading text-2xl leading-none font-medium tracking-tight">{STORE_NAME}</span>
    </Link>
  );
}
