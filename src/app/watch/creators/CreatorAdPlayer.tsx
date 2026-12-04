"use client";

import { ArrowRight, RotateCcw, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const APPLY = "/creators";

/**
 * Full-screen vertical ad. Tapping the video opens the Creator Programme page; the sound button
 * only turns the sound on/off. When the ad ends, a big Apply button and Watch again appear.
 */
export function CreatorAdPlayer({ src, poster, hasSound }: { src: string; poster: string; hasSound: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(true);
  const [ended, setEnded] = useState(false);

  const toggleSound = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (!v.muted && v.paused) v.play().catch(() => {});
  };

  const replay = () => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = 0;
    setEnded(false);
    v.play().catch(() => {});
  };

  return (
    <main className="fixed inset-0 flex flex-col items-center justify-center gap-3 p-3" style={{ background: "linear-gradient(160deg,#0d5f6b,#12737d 55%,#0b4f5a)" }}>
      {/* the whole 9:16 video always shows (never cropped); the Apply button sits under it */}
      <div className="relative overflow-hidden rounded-2xl shadow-2xl" style={{ aspectRatio: "9 / 16", height: "min(calc(100dvh - 92px), calc((100vw - 24px) * 16 / 9))" }}>
        <video
          ref={ref}
          src={src}
          poster={poster}
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={() => setEnded(true)}
          onClick={() => router.push(APPLY)}
          className="absolute inset-0 h-full w-full cursor-pointer object-contain"
          aria-label="Sanchari Creators ad. Tap to open the Creator Programme page."
        />

        {hasSound && !ended && (
          <button
            type="button"
            onClick={toggleSound}
            className="absolute right-3 top-3 z-10 inline-flex min-h-11 items-center gap-2 rounded-full bg-black/45 px-4 text-sm font-semibold text-white backdrop-blur"
            aria-pressed={!muted}
          >
            {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            {muted ? "Tap for sound" : "Sound on"}
          </button>
        )}


        {/* End of the ad */}
        {ended && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-3 bg-gradient-to-t from-[#0b2f2c]/85 via-[#0b2f2c]/30 to-transparent p-5 pb-8">
            <Link
              href={APPLY}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#e8600f] px-6 text-lg font-bold text-white shadow-xl"
            >
              Apply as a creator <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <button type="button" onClick={replay} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/90 px-5 text-sm font-semibold text-[#13302e]">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Watch again
            </button>
          </div>
        )}
      </div>
      {!ended && (
        <Link
          href={APPLY}
          className="inline-flex min-h-14 w-full max-w-md items-center justify-center gap-2 rounded-full bg-[#e8600f] px-5 text-base font-bold text-white shadow-lg"
        >
          Apply now: sancharitrips.com/creators <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </main>
  );
}
