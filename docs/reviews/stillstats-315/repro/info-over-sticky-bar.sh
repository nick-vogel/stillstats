#!/bin/sh
# Run from the repo root: sh docs/reviews/stillstats-315/repro/info-over-sticky-bar.sh
# Builds the web app into a temp folder and checks in headless Chrome whether a plain card's info
# button, scrolled under the stuck controls bar, is covered by the bar. The markup is what
# MetricCard and SummaryGrid render with release_summary_rhythm on: outside edit mode, in edit
# mode, and a chooser card outside edit mode, which holds its own stacking context.
set -e
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
(cd apps/web && pnpm exec vite build --outDir "$OUT/build" --emptyOutDir >/dev/null 2>&1)
CSS=$(ls "$OUT"/build/assets/index-*.css)
cat > "$OUT/index.html" <<HTML
<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="file://$CSS">
<style>body{margin:0;padding:0;}</style>
<div id="root"></div>
<pre id="out"></pre>
<script>
const root = document.getElementById('root');
const place = 'style="--card-width:4;--card-rows:1;--card-column:1;--card-row:1"';
const info = '<button type="button" class="card-info" aria-label="info"><svg viewBox="0 0 24 24"></svg></button>';
const number = '<dd class="card-number" style="--chars:4">4.2%</dd>';
const states = {
  'plain card': (type, label) =>
    '<dl data-card-type="' + type + '" ' + place + '><div class="card"><dt><span>' + label + '</span>' + info + '</dt>' + number + '</div></dl>',
  'plain card in edit mode': (type, label) =>
    '<div class="summary-grid-editing" data-card-type="' + type + '" ' + place + '><dl><div class="card"><dt><span>' + label + '</span>' + info + '</dt>' + number + '</div></dl>' +
    '<div class="summary-grid-handle"><svg></svg></div><button type="button" class="summary-grid-remove"><svg></svg></button></div>',
  'chooser card': (type, label) =>
    '<dl data-card-type="' + type + '" ' + place + '><div class="card card-chooser"><dt><button type="button" class="card-choose">' + label + '</button>' + info + '</dt>' + number + '</div></dl>',
};
document.fonts.ready.then(() => {
  const fails = [];
  let cases = 0;
  for (const [state, card] of Object.entries(states)) {
    for (const [type, label] of [
      ['revenue', 'Estimated revenue'],
      ['impressions', 'Impressions'],
      ['ctr', 'Impressions click-through rate'],
    ]) {
      window.scrollTo(0, 0);
      root.innerHTML =
        '<div class="signed-in-screen" style="width:1100px">' +
        '<div class="controls-bar">Controls bar</div>' +
        '<div class="summary-grid" data-rhythm>' + card(type, label) + '</div>' +
        '<div style="height:3000px"></div></div>';
      const bar = root.querySelector('.controls-bar');
      const button = root.querySelector('.card-info');
      const before = button.getBoundingClientRect();
      window.scrollTo(0, before.top + before.height / 2 - bar.getBoundingClientRect().height / 2);
      const at = button.getBoundingClientRect();
      const stuck = bar.getBoundingClientRect();
      const x = at.left + at.width / 2;
      const y = at.top + at.height / 2;
      const under = y > stuck.top && y < stuck.bottom;
      const covered = document.elementFromPoint(x, y)?.closest('.controls-bar') === bar;
      cases += 1;
      if (!under || !covered) {
        fails.push('FAIL ' + state + ' ' + type + ' underBar=' + under + ' barCoversInfo=' + covered);
      }
    }
  }
  document.getElementById('out').textContent = fails.length ? fails.join('\n') : 'PASS all ' + cases + ' cases';
});
</script>
HTML
CHROME="${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
RESULT=$("$CHROME" --headless=new --disable-gpu --window-size=1440,900 --virtual-time-budget=3000 --dump-dom "file://$OUT/index.html" 2>/dev/null | sed -n '/<pre id="out">/,/<\/pre>/p' | sed 's/<[^>]*>//g')
printf '%s\n' "$RESULT"
printf '%s\n' "$RESULT" | grep -q '^PASS'
