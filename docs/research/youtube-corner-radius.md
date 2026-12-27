# YouTube's thumbnail corner radius, measured

Measured 2026-12-26 for stillstats#630, on YouTube's public pages, signed out, `en-US`. The value is
the computed `border-radius` that clips the cover, read off the cover's image or the nearest box
round it that clips it, with that box's own size read in the same step. The table below is the
source for `cornerRadiusPx` in `packages/thumbnail-preview/src/thumbnail-sizes.ts`.

The tool drew 2px on every tile, a value nothing had measured. No surface below uses it.

| Surface                | Window             | Cover at that window | Radius                                | Tile in the tool |
| ---------------------- | ------------------ | -------------------- | ------------------------------------- | ---------------- |
| Search results         | 1280x800, 1440x900 | 500 x 281            | **12px**, and 8px on a sponsored card | 500, 12px        |
| Channel Videos tab     | 1280x800, 1440x900 | 347 x 195            | **12px**                              | 347, 12px        |
| Watch page, suggested  | 1280x800           | 220 x 124            | **8px**                               | 220, 8px         |
| Watch page, suggested  | 1280x800           | 270 x 152            | 12px                                  | none             |
| Watch page, suggested  | 1440x900           | 248 x 139            | 8px                                   | none             |
| Channel Shorts tab     | 1280x800, 1440x900 | 208 x 311            | **8px**                               | 208, 8px         |
| Channel Videos, phone  | 375x812, mobile UA | 160 x 90             | **8px**                               | 160, 8px         |
| Channel Shorts, phone  | 375x812, mobile UA | 187 x 281            | **8px**                               | 186, 8px         |

**The watch page drew two sizes of suggested card at 1280, on two runs of the same day**, 220 x 124
with 8px corners and 270 x 152 with 12px. The tool draws the 220 x 124 one, so it takes that one's
8px.

## What is inferred, not measured

- **The home feed on a desktop (the 376 tile) draws 12px.** Signed out, the home feed renders no
  videos. The channel Videos tab is the nearest surface, the same grid and the same card, and it
  measured 12px.
- **The full 9:16 suggested Shorts tile on a phone (the 148 tile) draws 8px.** YouTube did not draw
  that tile on any of the 10 watch pages opened. Every Shorts cover that was measured has 8px.
- **The 160 tile is a proxy here too.** It is named for the home feed on a phone, and its box has
  always been the phone's channel Videos tab, which is where the 8px comes from.

The two 72px stress tiles and the full-size reference stand for no YouTube surface, so they have no
radius to measure and keep the look they had.

## Limits

One day, signed out, and one or two loads of each page. On the phone, YouTube now
also draws home feed, search and watch page videos across the full width with no radius, which are
surfaces the tool does not preview. Only sizes and radii were kept: no YouTube markup or screenshot
is committed.
