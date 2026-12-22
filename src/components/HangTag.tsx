/**
 * A kraft paper name tag (made in Google Flow) hanging by its jute thread from a gold eyelet
 * punched into the card, just under the photo, so the photo stays fully clear. The tag stretches
 * to fit the name; the thread, hole and rounded end never stretch. It sways gently (globals.css,
 * .hang-tag); Admin → Card designs can switch the tags or the swaying off.
 */
export function HangTag({ text }: { text: string }) {
  return (
    <span className="hang-wrap">
      <span className="hang-hole" aria-hidden="true" />
      <span className={`hang-tag ${text.length > 13 ? "hang-long" : ""}`}>
        <span className="hang-text">{text}</span>
      </span>
    </span>
  );
}
