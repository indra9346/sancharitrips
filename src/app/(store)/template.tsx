import { ViewTransition } from "react";

/**
 * Every store page is wrapped here, so moving to another page is one smooth change: the old page
 * fades out and the new one rises in (styles: globals.css, "page-in" / "page-out"). It uses the
 * browser's own View Transitions, so it costs almost nothing; browsers without them just switch.
 * Admin → Card designs → "Smooth change between pages" turns it off (data-pages="still").
 * A template (not the layout) is made anew on every page change, which is what starts the effect.
 */
export default function StoreTemplate({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div className="page-frame">{children}</div>
    </ViewTransition>
  );
}
