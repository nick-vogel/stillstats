// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * The single source for every number the thumbnail preview tool asserts. Each comes from a
 * measurement file, so none may be "corrected" without measuring again.
 *
 * Box geometry comes from `docs/research/youtube-measured-sizes.md`, except the suggested row,
 * which that file marks as superseded. That row and every title value come from
 * `docs/research/youtube-title-typography.md`. Both files carry a 2026-12-17 amendment, the source
 * for the home feed, channel videos and Shorts grid tiles, and it wins over an older row.
 */

/**
 * `width / height`, matching CSS `aspect-ratio` order.
 *
 * Shorts carry TWO ratios and that is the feature's headline finding: a Shorts
 * cover is authored at 9:16, and YouTube crops it to 2:3 in every desktop grid.
 * It survives at 9:16 only in mobile suggested. A tool rendering Shorts at 9:16
 * alone shows a frame YouTube never displays on desktop.
 */
export type TileRatio = '16/9' | '2/3' | '9/16'

export const RATIO_VALUE: Record<TileRatio, number> = {
  '16/9': 16 / 9,
  '2/3': 2 / 3,
  '9/16': 9 / 16,
}

/** Where YouTube puts the title. `overlay` is a phone's Shorts title, drawn on the cover. */
export type TitlePlacement = 'below' | 'beside' | 'overlay'

/** How YouTube sets the title on one surface, from `docs/research/youtube-title-typography.md`. */
export type TitleSpec = {
  fontSizePx: number
  fontWeight: 400 | 500
  lineHeightPx: number
  /** Lines before YouTube clips. Per surface: 2 on most, 3 on four of them. */
  lineClamp: number
  placement: TitlePlacement
  /**
   * What it measures depends on the placement:
   * - `below`: image bottom edge to title top edge.
   * - `beside`: image right edge to title left edge.
   * - `overlay`: image bottom edge up to the title block's bottom edge, so the value does not
   *   depend on how many lines the title takes.
   */
  gapPx: number
  /**
   * The title column's width, which decides which word the clamp cuts. Rarely the tile's width:
   * YouTube gives some of it to an avatar or a menu button, which the tool reserves but does not
   * draw.
   */
  columnPx: number
  /** Overlay or below: px from the cover's LEFT edge to the title's start. Beside ignores it. */
  insetLeftPx?: number
  /** A property name, never a literal. Overlay titles are white, whatever the page's ink. */
  colorVar: '--text-primary' | '--yt-overlay-fg'
}

export type TileSize = {
  /** The true CSS pixel width. A true-pixel tile never scales to fit. */
  width: number
  /**
   * YouTube's own rounded height. Asserted against the box's computed
   * `aspect-ratio` result at plus or minus 1px, never against this label, since
   * 186 x 1.5 is 279 against a measured 278.
   */
  height: number
  ratio: TileRatio
  /** The rail header's first element. */
  context: string
  /** The rail header's second element. Derived, never hand-written. */
  dimensions: string
  /** The stress tile, on a sunken plate that never scrolls, so it takes no tab stop. */
  plate?: true
  /** Every tile has one. The scaled references have none: YouTube shows no title at those sizes. */
  title: TitleSpec
  /**
   * Placeholder lines for the description under the title, on the one surface that shows one. Not
   * measured, so it stays out of `title`. Four is Nick's choice (2026-08-13), against the two lines
   * YouTube draws.
   */
  descriptionLines?: number
  /**
   * How far YouTube rounds the cover's corners on THIS surface, in px. Absent on
   * the stress tiles, which stand for no YouTube surface.
   *
   * Source: `docs/research/youtube-corner-radius.md`, measured 2026-12-26. Two
   * are inferred, as that file says: the home feed and the phone's suggested
   * Shorts tile could not be read signed out.
   */
  cornerRadiusPx?: number
  /**
   * Where the duration badge sits, from the thumbnail's bottom-right corner. Absent where YouTube
   * draws none. The rest of the badge does not vary, so it is `DURATION_BADGE`.
   * Source: `docs/research/youtube-duration-badge.md`, with its 2026-12-17 amendment.
   */
  durationBadge?: { rightPx: number; bottomPx: number }
  /**
   * Where the New badge sits, from the thumbnail's top-left corner to the chip's. A tile carries it
   * only when `docs/research/youtube-new-badge.md` names its exact box, and
   * `test/badge-placement.test.ts` holds which do. The fill varies per surface too.
   */
  newBadge?: {
    leftPx: number
    topPx: number
    /**
     * The white skin is its own pair of names; the Shorts skin is the duration
     * badge's own black on white, so it reuses those two names rather than
     * minting a second copy of a value. The type admits both so a Shorts
     * lockup tile can carry the badge without touching this record.
     */
    backgroundVar: '--yt-new-badge-bg' | '--yt-badge-bg'
    colorVar: '--yt-new-badge-fg' | '--yt-overlay-fg'
  }
}

/**
 * What does not vary about the duration badge. It does not scale with the thumbnail: 12px type in a
 * 20px chip on a 160px thumbnail and on a 500px one. The width is not here, since it follows the
 * digits.
 * Source: `docs/research/youtube-duration-badge.md`.
 */
export const DURATION_BADGE = {
  fontSizePx: 12,
  fontWeight: 500,
  heightPx: 20,
  radiusPx: 4,
  paddingYPx: 1,
  paddingXPx: 4,
  /** A property name, never a literal: `youtube.css` holds the package's only colours. */
  backgroundVar: '--yt-badge-bg',
  /** White on a coloured cover, which is what this existing name already means. */
  colorVar: '--yt-overlay-fg',
} as const

/**
 * What the duration badge reads until the creator types a video length. A placeholder in the
 * `mm:ss` shape. An `h:mm:ss` time is wider and covers more, and a creator who needs one types it
 * (Nick, 2026-12-28, stillstats#890).
 */
export const DURATION_BADGE_TEXT = '12:34'

/**
 * What does not vary about the New badge: the duration badge's chip, in the top left corner. The
 * text is measured, not a placeholder, and the width follows it.
 * Source: `docs/research/youtube-new-badge.md`.
 */
export const NEW_BADGE = {
  text: 'New',
  fontSizePx: 12,
  fontWeight: 500,
  heightPx: 20,
  radiusPx: 4,
  paddingYPx: 1,
  paddingXPx: 4,
} as const

const NOT_A_CONTEXT = ' · not a YouTube context'

const tile = (
  width: number,
  height: number,
  ratio: TileRatio,
  context: string,
  title: TitleSpec,
  suffix = '',
  plate?: true,
): TileSize => ({
  width,
  height,
  ratio,
  context,
  title,
  dimensions: `${width} x ${height}${suffix}`,
  ...(plate ? { plate } : {}),
})

/**
 * One tile per measured landscape surface. Where a surface returned two values, the larger wins.
 *
 * The home feed and a channel's Videos tab are two tiles (Nick, 2026-12-17): their boxes differ,
 * and only the home feed indents its title by an avatar.
 */
export const LANDSCAPE_TILES: readonly TileSize[] = [
  // Row: "Search results @1280 and @1440". Weight 400, not 500: desktop search
  // is the one desktop surface YouTube sets lighter, and at 18px it is also the
  // largest title in the set.
  //
  // The one surface with a description: beside a suggested video YouTube puts a channel name and a
  // view count, so a placeholder there would draw the wrong element.
  {
    ...tile(500, 281, '16/9', 'Search results', {
      fontSizePx: 18,
      fontWeight: 400,
      lineHeightPx: 26,
      lineClamp: 2,
      placement: 'beside',
      gapPx: 16,
      columnPx: 481,
      colorVar: '--text-primary',
    }),
    descriptionLines: 4,
    cornerRadiusPx: 12,
    durationBadge: { rightPx: 8, bottomPx: 8 },
  },
  // Row: "Home feed, signed in @1280", the 2026-12-17 amendment. The measured
  // column is 331.99px, indented 44px by the avatar and its margin; it ships as
  // the tile less that indent, 376 - 44, so the column never outgrows the tile.
  {
    ...tile(376, 211, '16/9', 'Home feed', {
      fontSizePx: 16,
      fontWeight: 500,
      lineHeightPx: 22,
      lineClamp: 2,
      placement: 'below',
      gapPx: 12,
      columnPx: 332,
      insetLeftPx: 44,
      colorVar: '--text-primary',
    }),
    cornerRadiusPx: 12,
    durationBadge: { rightPx: 8, bottomPx: 8 },
  },
  // Row: "Channel Videos tab @1280, @1440", the 2026-12-17 amendment. No avatar
  // on a channel's own tab, so the title runs the cover's full width: 347.33px
  // on a 347.33px cover, shipped as the 347 tile's own width.
  {
    ...tile(347, 195, '16/9', 'Channel videos', {
      fontSizePx: 16,
      fontWeight: 500,
      lineHeightPx: 22,
      lineClamp: 2,
      placement: 'below',
      gapPx: 12,
      columnPx: 347,
      colorVar: '--text-primary',
    }),
    cornerRadiusPx: 12,
    durationBadge: { rightPx: 8, bottomPx: 8 },
  },
  // 220 x 124, NOT the 194 x 109 first recorded on 2026-08-10. The re-measurement
  // on 2026-08-11 did not reproduce that box, and the new one is stable across
  // window heights 720/900/1080 and across three videos. Source for THIS row is
  // `youtube-title-typography.md`, not the file the rest of this array cites.
  //
  // Row: "Watch page, suggested @1280". Its column is the ONE value in the
  // measurement file that did not reproduce exactly, reading 121px on two runs
  // and 126px on two others, so the file records it as a range and the gate
  // asserts it with tolerance. 126 is the value the final two runs produced.
  {
    ...tile(220, 124, '16/9', 'Suggested, beside a video', {
      fontSizePx: 14,
      fontWeight: 500,
      lineHeightPx: 20,
      lineClamp: 3,
      placement: 'beside',
      gapPx: 8,
      columnPx: 126,
      colorVar: '--text-primary',
    }),
    cornerRadiusPx: 8,
    durationBadge: { rightPx: 4, bottomPx: 4 },
    // The one tile with the New badge, at the duration badge's inset from the opposite corner. The
    // measurement found none on the other landscape tiles it read.
    newBadge: {
      leftPx: 4,
      topPx: 4,
      backgroundVar: '--yt-new-badge-bg',
      colorVar: '--yt-new-badge-fg',
    },
  },
  // STILL A LOGGED-OUT PROXY: measured off the channel Videos tab on a phone,
  // since the logged-out home feed renders no videos, and not re-measured
  // signed in on 2026-12-17, unlike the two desktop grid tiles above.
  //
  // Row: "Grid card @375, mobile UA". BESIDE, not below, and that is the row
  // that disproves transferring a placement across widths: the same surface is
  // below at 1280.
  {
    ...tile(160, 90, '16/9', 'Home feed on a phone', {
      fontSizePx: 14,
      fontWeight: 400,
      lineHeightPx: 17.5,
      lineClamp: 3,
      placement: 'beside',
      gapPx: 8,
      columnPx: 119,
      colorVar: '--text-primary',
    }),
    cornerRadiusPx: 8,
    durationBadge: { rightPx: 5, bottomPx: 5 },
  },
  // NO measurement row exists: 72px is not a YouTube context, so this whole
  // record is EXTRAPOLATED from the smallest measured type in the set. The
  // column is the full tile width, the one unmeasured use of the 1.0x ratio
  // it elsewhere calls a design defect, because the plate reserves no chrome and
  // a narrower column would clip a 72px title to nothing.
  tile(
    72,
    41,
    '16/9',
    'Stress test',
    {
      fontSizePx: 14,
      fontWeight: 400,
      lineHeightPx: 17.5,
      lineClamp: 2,
      placement: 'below',
      gapPx: 8,
      columnPx: 72,
      colorVar: '--text-primary',
    },
    NOT_A_CONTEXT,
    true,
  ),
]

/**
 * Four Shorts surfaces at TWO aspect ratios. The 2:3 tiles are the important
 * ones: they are where a Shorts design actually loses content.
 */
export const SHORTS_TILES: readonly TileSize[] = [
  // Row: "Channel Shorts tab @1280, @1440", the 2026-12-17 amendment, which
  // replaces 214 x 321. The cover is 207.59 x 311.39 and the column 171.59px,
  // 36px short of it for the menu button; it ships as 208 - 36.
  {
    ...tile(208, 311, '2/3', 'Shorts grid, cropped to 2:3', {
      fontSizePx: 16,
      fontWeight: 500,
      lineHeightPx: 22,
      lineClamp: 2,
      placement: 'below',
      gapPx: 8,
      columnPx: 172,
      colorVar: '--text-primary',
    }),
    cornerRadiusPx: 8,
  },
  // Row: "Channel Shorts tab @375, mobile UA". OVERLAY: on mobile YouTube draws
  // the title ON the cover in white, over a scrim, so it COVERS part of the
  // thumbnail. `gapPx` is measured from the cover's BOTTOM edge to the title
  // block's bottom edge, which is what makes it independent of line count.
  {
    ...tile(186, 278, '2/3', 'Shorts grid on a phone', {
      fontSizePx: 14,
      fontWeight: 400,
      lineHeightPx: 20,
      lineClamp: 3,
      placement: 'overlay',
      gapPx: 32,
      columnPx: 148,
      insetLeftPx: 8,
      colorVar: '--yt-overlay-fg',
    }),
    cornerRadiusPx: 8,
  },
  // Row: "Watch suggested Shorts @375, mobile UA". Also an overlay, and the same
  // 32px bottom anchor and 8px inset, which is what makes those two numbers a
  // property of the surface rather than of the sampled title.
  {
    ...tile(148, 263, '9/16', 'Suggested on a phone, full 9:16', {
      fontSizePx: 14,
      fontWeight: 400,
      lineHeightPx: 20,
      lineClamp: 3,
      placement: 'overlay',
      gapPx: 32,
      columnPx: 111,
      insetLeftPx: 8,
      colorVar: '--yt-overlay-fg',
    }),
    cornerRadiusPx: 8,
  },
  // NO measurement row: extrapolated, exactly as the landscape stress tile is.
  tile(
    72,
    108,
    '2/3',
    'Stress test',
    {
      fontSizePx: 14,
      fontWeight: 400,
      lineHeightPx: 17.5,
      lineClamp: 2,
      placement: 'below',
      gapPx: 8,
      columnPx: 72,
      colorVar: '--text-primary',
    },
    NOT_A_CONTEXT,
    true,
  ),
]

/** The authored sizes. Not render contexts, so they are the scaled references. */
export const MASTER_LANDSCAPE = { width: 1280, height: 720 } as const
export const MASTER_SHORTS = { width: 1080, height: 1920 } as const

/**
 * One crop band, as a fraction of the 9:16 reference's height. Cropping to 2:3 at constant width
 * takes 15.625% off it.
 *
 * The even split is assumed: the measurement took box sizes, not crop position. If YouTube crops
 * off-centre, the total still holds and only the split moves.
 */
export const SHORTS_CROP_TOTAL_FRACTION = (16 / 9 - 3 / 2) / (16 / 9)
export const SHORTS_CROP_BAND_FRACTION = SHORTS_CROP_TOTAL_FRACTION / 2

/**
 * Every tile width and height, and the master sizes. The site's tests allow no other pixel figure
 * in the tool page's copy, so no sentence contradicts a tile's label.
 */
export const ALLOWED_COPY_NUMBERS: ReadonlySet<number> = new Set([
  ...[...LANDSCAPE_TILES, ...SHORTS_TILES].flatMap((t) => [t.width, t.height]),
  MASTER_LANDSCAPE.width,
  MASTER_LANDSCAPE.height,
  MASTER_SHORTS.width,
  MASTER_SHORTS.height,
])
