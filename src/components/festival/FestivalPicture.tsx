"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { mediaKind, type FestivalMedia } from "@/lib/festival-theme";
import { classifyVideoLink, isOptimizableImage } from "@/lib/media";

/**
 * A silent, looping festival film. The file is asked for only when the film is near the screen, it
 * plays only while it can be seen, and it stays a still picture for visitors who save data or prefer
 * less motion.
 */
function QuietVideo({ src, poster, className }: { src: string; poster: string; className: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const sync = () => {
      if (seen) setLoad(true);
      if (seen && document.visibilityState === "visible") {
        v.muted = true;
        void v.play().catch(() => undefined);
      } else v.pause();
    };
    const io = new IntersectionObserver(
      (entries) => {
        seen = entries[entries.length - 1].isIntersecting;
        sync();
      },
      { rootMargin: "120px 0px" }
    );
    io.observe(v);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <video
      ref={ref}
      src={load ? src : undefined}
      poster={poster || undefined}
      autoPlay={load}
      muted
      loop
      playsInline
      preload="none"
      tabIndex={-1}
      aria-hidden="true"
      disablePictureInPicture
      className={className}
    />
  );
}

/** YouTube: a still with a play button. The player itself is loaded only when it is tapped. */
function TapVideo({ url, title }: { url: string; title: string }) {
  const [on, setOn] = useState(false);
  const v = classifyVideoLink(url);
  if (v.kind !== "youtube") return null;
  const id = v.embedUrl.split("/").pop()!;
  if (on) {
    return <iframe src={`${v.embedUrl}?autoplay=1&rel=0`} title={title || "Video"} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="absolute inset-0 h-full w-full border-0" />;
  }
  return (
    <button type="button" onClick={() => setOn(true)} aria-label={title ? `Play video: ${title}` : "Play video"} className="group absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      <span className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-forest-900 shadow-lg transition group-hover:scale-105">
        <Play className="ml-0.5 h-6 w-6" aria-hidden="true" />
      </span>
    </button>
  );
}

function One({ url, media, fit, sizes, className }: { url: string; media: FestivalMedia; fit: "cover" | "contain"; sizes: string; className: string }) {
  const kind = mediaKind(url);
  const cls = `absolute inset-0 h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"} ${className}`;
  if (kind === "none") return null;
  if (kind === "video") return <QuietVideo src={url} poster={media.posterUrl} className={cls} />;
  if (kind === "youtube") return <TapVideo url={url} title={media.alt} />;
  // Pictures come as a resized AVIF/WebP copy; GIFs pass through as they are (still cached near the visitor).
  return <Image src={url} alt={media.alt} fill sizes={sizes} loading="lazy" unoptimized={kind === "gif" || !isOptimizableImage(url)} className={cls} />;
}

/**
 * The owner's picture, GIF or video, with its own file for phones when there is one. Fills its
 * parent, which must be `relative` with a size, so nothing jumps when the file arrives.
 */
export function FestivalPicture({ media, fit = "cover", sizes = "100vw", phoneOnly = false }: { media: FestivalMedia; fit?: "cover" | "contain"; sizes?: string; phoneOnly?: boolean }) {
  if (phoneOnly && media.phoneUrl) return <One url={media.phoneUrl} media={media} fit={fit} sizes={sizes} className="" />;
  if (!media.phoneUrl) return <One url={media.url} media={media} fit={fit} sizes={sizes} className="" />;
  return (
    <>
      <One url={media.phoneUrl} media={media} fit={fit} sizes={sizes} className="sm:hidden" />
      <One url={media.url} media={media} fit={fit} sizes={sizes} className="max-sm:hidden" />
    </>
  );
}
