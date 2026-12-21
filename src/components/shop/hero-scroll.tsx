"use client";

import { useEffect, useRef } from "react";

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Scroll-scrubbed hero: the section pins (sticky) for one extra screen of scrolling while the
 * video plays day → night. Once the room is dark enough the wrapper gets data-night, and the
 * text, buttons and legibility wash flip with a short CSS transition (a scroll-linked color blend
 * would pass through a low-contrast mid-tone). Style it with group-data-night/hero:*.
 * Seeking needs frequent keyframes; the clip (Kling 3.0, 1080p) was encoded with:
 *   ffmpeg -i in.mp4 -an -vf scale=1280:-2 -c:v libx264 -preset slow -g 4 -bf 0 -crf 26 \
 *     -pix_fmt yuv420p -movflags +faststart hero-day-night.mp4
 * and the poster is its first frame (so there's no flash when the video takes over).
 */
export function HeroScroll({ src, poster, children }: { src: string; poster: string; children: React.ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wrap = wrapRef.current!;
    const video = videoRef.current!;
    // iOS Safari won't buffer a paused video; a muted play/pause primes it so seeking works.
    video.play().then(() => video.pause(), () => {});

    let target = 0;
    let current = 0;
    let raf = 0;

    const tick = () => {
      current += (target - current) * 0.12; // ease toward the scroll position
      if (Math.abs(target - current) < 0.001) current = target;
      wrap.toggleAttribute("data-night", current > 0.75); // the clip's left wall is dark by ~75%
      if (video.duration) video.currentTime = current * (video.duration - 0.05);
      raf = current === target ? 0 : requestAnimationFrame(tick);
    };
    const onScroll = () => {
      const r = wrap.getBoundingClientRect();
      target = clamp01(-r.top / (r.height - window.innerHeight));
      if (!raf) raf = requestAnimationFrame(tick);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    // -mt-18 slides the hero up under the frosted sticky header; the extra 100svh is the scrub distance.
    <div ref={wrapRef} className="group/hero relative -mt-18 h-svh motion-safe:h-[200svh]">
      <section className="sticky top-0 flex h-svh min-h-140 overflow-hidden">
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          muted
          playsInline
          preload="auto"
          aria-hidden
          className="absolute inset-0 size-full object-cover object-[65%_center] md:object-left"
        />
        {/* Legibility wash behind the headline: cream by day, dark by night */}
        <div className="absolute inset-0 bg-linear-to-b from-background/95 via-background/70 to-transparent transition-opacity duration-700 group-data-night/hero:opacity-0 md:bg-linear-to-r md:from-background/60 md:via-transparent" />
        <div className="absolute inset-0 bg-linear-to-b from-black/70 via-black/40 to-transparent opacity-0 transition-opacity duration-700 group-data-night/hero:opacity-100 md:bg-linear-to-r md:from-black/55 md:via-black/10" />
        {children}
      </section>
    </div>
  );
}
