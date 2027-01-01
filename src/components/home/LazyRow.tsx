"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A row of cards that is fetched only when the visitor scrolls near it (about two screens ahead),
 * so the home page's first load stays small. Until then it holds a card-row-sized space.
 */
export function LazyRow({ slugs, label, load }: { slugs: string[]; label: string; load: (slugs: string[], label: string) => Promise<ReactNode> }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [row, setRow] = useState<ReactNode>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let done = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting || done) return;
        done = true;
        io.disconnect();
        load(slugs, label)
          .then(setRow)
          .catch(() => setFailed(true));
      },
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
    // slugs come from the server render and do not change on the client
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} className={row ? undefined : "lazy-row-space"} aria-busy={row ? undefined : true}>
      {row}
      {failed && (
        <a href="/trips" className="text-sm font-semibold text-forest-900 underline underline-offset-4">
          See these trips
        </a>
      )}
    </div>
  );
}
