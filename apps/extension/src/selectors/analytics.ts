// Studio's markup for a video's analytics page, Overview tab: the older page as the fixture of
// 2026-10-10 shows it (test/fixtures/studio/video-analytics.html), and the new one as those of
// 2026-12-28 do (video-analytics-hub-*.html). Each surface keeps its selectors in its own file.

/**
 * The header of Studio's key metric card, which holds the metric tabs, when Views is among them.
 * Views is found by its id, `EXTERNAL_VIEWS-tab`, not by its label, which Studio translates. The
 * tabs' listbox treats every child as a tab, so the extension never adds a direct child to it: the
 * line goes before the whole card (`keyMetricCardOf`), and the figure goes inside the Views tab,
 * after its number row (`viewsNumberRowIn`).
 */
export function keyMetricHeaderIn(document: Document): Element | null {
  const header = document.querySelector('#key-metric-header')
  return header?.querySelector('#EXTERNAL_VIEWS-tab') ? header : null
}

/**
 * Studio's key metric card, `yta-key-metric-card`, that holds `header`: the metric tiles and the
 * chart under them. The extension's line goes directly before it, outside it, so it sits above the
 * tiles and the chart (creator-analytics#229). The card is found from the header, so the header
 * with its Views tab stays what proves the page.
 */
export function keyMetricCardOf(header: Element): Element | null {
  return header.closest('yta-key-metric-card')
}

/**
 * The row in Studio's Views tile that holds the tile's number, `#metric-total`. The tile is found by
 * the Views tab's id, not by its label. The row lays its children out side by side, so the
 * extension's figure goes after the row, on a line of its own under the number, never inside it.
 */
export function viewsNumberRowIn(document: Document): Element | null {
  return (
    document.querySelector('#key-metric-header #EXTERNAL_VIEWS-tab #metric-total')?.parentElement ??
    null
  )
}

/**
 * The href of Studio's "YouTube Studio dashboard" link in the page header, `/channel/<id>`. The
 * analytics page's URL carries no channel id, and this link does.
 */
export function dashboardHrefIn(document: Document): string | null {
  return document.querySelector('a#home-button')?.getAttribute('href') ?? null
}

/**
 * The new page's Key metrics section for `videoId`: its period chips and its cards. Studio names it
 * with the video's id, so a section left from another video is never this one's.
 */
export function hubSectionIn(document: Document, videoId: string): Element | null {
  return document.querySelector(
    `[data-target-id="video_overview_time_period_dependent_section_${videoId}"]`,
  )
}

/** All the cards of the new page's Key metrics section, which the extension's line goes before. */
export function hubCardsIn(section: Element): Element | null {
  return section.querySelector('.ytcpItemSectionRendererItems')
}

/**
 * The layout row that holds the number in the new page's Views card, which the extension's figure
 * goes after. The cards carry no id, and Studio translates their headings, so Views is found by its
 * place: the first card of the key metrics grid.
 */
export function hubViewsNumberRowIn(section: Element): Element | null {
  return (
    section
      .querySelector(
        '[data-target-id^="video_overview_time_period_dependent_key_metrics_grid_"] yt-card-view-model',
      )
      ?.querySelector('ytcp-simple-metric-view-model')
      ?.closest('yt-linear-layout-view-model') ?? null
  )
}

/**
 * Studio's Views chart on the new page, in the Views card (`hubViewsNumberRowIn`), once Studio has
 * drawn it: the element that holds its picture, its plot area, the grid lines at the top and the
 * bottom of its scale, and the labels along its edges, the scale's from the top down and the dates
 * from the start on. The labels are the one thing of the chart the extension reads, to place its own
 * line (stillstats#866), never the creator's line or its points. Studio draws the picture anew on a
 * change of period and of size.
 */
export function hubViewsChartIn(section: Element) {
  const card = section.querySelector(
    '[data-target-id^="video_overview_time_period_dependent_key_metrics_grid_"] yt-card-view-model',
  )
  const chart = card?.querySelector('svg.aplos-chart-svg')
  const holder = chart?.parentElement
  const plot = chart?.querySelector('.mouseCapturePane')
  const scale = [...(chart?.querySelectorAll('.y2.axis > .tick') ?? [])]
  const top = scale.at(0)?.querySelector('.gridline')
  const bottom = scale.at(-1)?.querySelector('.gridline')
  if (!chart || !holder || !plot || !top || !bottom) return null
  const dates = [...chart.querySelectorAll('.x.axis > .tick')]
  const [scaleLabels = [], dateLabels = []] = [scale, dates].map((ticks) =>
    ticks.map((tick) => tick.textContent.trim()),
  )
  return { holder, plot, top, bottom, scaleLabels, dateLabels }
}

/**
 * The card Studio opens on its Views chart under the creator's pointer, from the first hover on, and
 * the guide line that stands on the chart's hovered day: the element whose content Studio makes anew
 * for each day, the box in it that holds the day and its number, and the guide. Studio keeps all of
 * them, hidden, once the pointer leaves. Nothing in the card is read (stillstats#917).
 */
export function hubHoverCardIn({ holder }: { holder: Element }) {
  const content = holder.parentElement?.querySelector('.aplos-hovercard .aplos-hovercard-content')
  const body = content?.querySelector('ytcp-hover-card-view-model')
  const guide = holder.querySelector('line.dot-follow-domain-line')
  return content && body && guide ? { content, body, guide } : null
}

/**
 * The words of the selected period on the new page, and whether it was picked from the More menu,
 * whose chip then takes the period's words, or null while Studio marks none.
 */
export function hubPeriodIn(section: Element): { words: string; fromMenu: boolean } | null {
  const chip = section.querySelector('chip-bar-view-model button[aria-selected="true"]')
  return chip && { words: chip.textContent, fromMenu: chip.matches('[role="combobox"]') }
}
