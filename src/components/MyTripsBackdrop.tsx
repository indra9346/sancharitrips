"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** Film only where motion is welcome and the visitor is not saving data. */
const filmAllowed = () =>
  !window.matchMedia(QUERY).matches && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * Behind everything on My Trips: a see-through film of a Western Ghats drive, a travel pattern over it
 * and the Sanchari mark as a watermark. Decoration only, so it is hidden from screen readers and
 * stays faint enough for text to read normally on top.
 */
export function MyTripsBackdrop() {
  const film = useSyncExternalStore(subscribe, filmAllowed, () => false);
  return (
    <div aria-hidden="true" className="mt-back">
      <div className="mt-film">
        {film && <video src="/media/my-trips/ghats-drive-soft.mp4" autoPlay muted loop playsInline preload="metadata" disablePictureInPicture tabIndex={-1} />}
      </div>
      <div className="mt-pattern" />
      <Image src="/brand/sanchari-mark.png" alt="" width={420} height={420} className="mt-mark mt-mark-a" />
      <Image src="/brand/sanchari-mark.png" alt="" width={420} height={420} className="mt-mark mt-mark-b" />
    </div>
  );
}
