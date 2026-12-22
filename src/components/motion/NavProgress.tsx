"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * A slim bar across the very top while the next page loads: it starts the moment a link inside the
 * site is tapped, eases towards the end while waiting, and fills and fades once the new page is
 * there. Nothing shows for links to other sites, new tabs, or jumps within the same page.
 * Admin → Card designs → "Loading bar at the top".
 */
export function NavProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const from = useRef<string | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      from.current = window.location.pathname + window.location.search;
      setState("loading");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new page is in: fill the bar and let it fade away.
  useEffect(() => {
    if (from.current === null) return;
    from.current = null;
    const show = window.setTimeout(() => setState("done"), 0);
    const hide = window.setTimeout(() => setState("idle"), 650);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [pathname]);

  // Never stuck: a page that takes very long still clears the bar after 12 s.
  useEffect(() => {
    if (state !== "loading") return;
    const t = window.setTimeout(() => setState("idle"), 12000);
    return () => window.clearTimeout(t);
  }, [state]);

  return <div aria-hidden="true" className="nav-progress" data-state={state} />;
}
