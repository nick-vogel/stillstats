/**
 * A list row's swatch of its launch chart line's color, by color position, so the list is the
 * chart's legend. An SVG rect takes the fill, as no background may name a warm-hued token, and the
 * row's title already names the video, so a screen reader skips it.
 */
export function LaunchSwatch({ position }: { position: number }) {
  return (
    <svg
      className="launch-swatch"
      data-launch-position={position}
      viewBox="0 0 1 1"
      aria-hidden="true"
    >
      <rect width="1" height="1" />
    </svg>
  )
}
