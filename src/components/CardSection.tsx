import { TripRow } from "@/components/TripRow";
import type { CardLayout } from "@/lib/card-looks";

/**
 * A section's cards, laid out the way Admin → Card designs → Layouts says: a moving row, a grid,
 * a list, a zig-zag or one big card first; with the card size, photo shape, fit and focus, zoom,
 * films and buttons chosen there. Styled in globals.css (.card-section).
 */
export function CardSection({ layout, label, speed = 0, children }: { layout: CardLayout; label: string; speed?: number; children: React.ReactNode }) {
  const l = layout;
  return (
    <div
      className="card-section"
      data-format={l.format}
      data-size={l.size}
      data-shape={l.shape}
      data-fit={l.fit}
      data-focus={l.focus}
      data-zoom={l.zoom ? "" : undefined}
      data-novideo={l.video ? undefined : ""}
      data-nobutton={l.button ? undefined : ""}
      data-noslides={l.slides ? undefined : ""}
      style={{ "--pc": l.phoneCols, "--dc": l.desktopCols } as React.CSSProperties}
    >
      {l.format === "row" ? (
        <TripRow label={label} speed={speed}>
          {children}
        </TripRow>
      ) : (
        <div role="region" aria-label={label} className="card-grid">
          {children}
        </div>
      )}
    </div>
  );
}
