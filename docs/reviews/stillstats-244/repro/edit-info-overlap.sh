#!/bin/sh
# Run from the repo root: sh docs/reviews/stillstats-244/repro/edit-info-overlap.sh
# Builds the web app into a temp folder and checks in headless Chrome whether a 3-column card's
# .card-info button and .summary-grid-remove control stay apart and independently hittable in edit
# mode at narrow 12-column widths (640px and 680px container, with and without .card-chooser).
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
document.fonts.ready.then(() => {
  const fails = [];
  for (const w of [640, 680, 720]) {
    for (const chooser of [false, true]) {
      for (const [type, label] of [
        ['revenue', 'Estimated revenue'],
        ['impressions', 'Impressions'],
        ['ctr', 'Impressions click-through rate'],
      ]) {
        const cardClass = chooser ? 'card card-chooser' : 'card';
        const labelHtml = chooser ? '<button type="button" class="card-choose">' + label + '</button>' : label;
        root.innerHTML =
          '<div class="signed-in-screen" style="width:' + w + 'px">' +
          '<div class="summary-grid" data-rhythm>' +
          '<div class="summary-grid-editing" data-card-type="' + type + '" style="--card-width:3;--card-rows:1;--card-column:1;--card-row:1">' +
          '<dl><div class="' + cardClass + '"><dt>' + labelHtml +
          '<button type="button" class="card-info" aria-label="info"><svg viewBox="0 0 24 24"></svg></button>' +
          '</dt><dd class="card-number" style="--chars:4">4.2%</dd></div></dl>' +
          '<div class="summary-grid-handle"><svg></svg></div>' +
          '<button type="button" class="summary-grid-remove"><svg></svg></button>' +
          '</div></div></div>';
        const card = root.querySelector('.summary-grid-editing');
        const info = card.querySelector('.card-info');
        const rem = card.querySelector('.summary-grid-remove');
        const ib = info.getBoundingClientRect();
        const rb = rem.getBoundingClientRect();
        const apart = ib.right <= rb.left || rb.right <= ib.left || ib.bottom <= rb.top || rb.bottom <= ib.top;
        const hit = (el, sel) => {
          const b = el.getBoundingClientRect();
          return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest(sel) === el;
        };
        const infoHit = hit(info, '.card-info');
        const remHit = hit(rem, '.summary-grid-remove');
        if (!apart || !infoHit || !remHit) {
          fails.push('FAIL w=' + w + ' chooser=' + chooser + ' ' + type + ' apart=' + apart + ' infoHit=' + infoHit + ' remHit=' + remHit);
        }
      }
    }
  }
  document.getElementById('out').textContent = fails.length ? fails.join('\n') : 'PASS all 18 cases';
});
</script>
HTML
CHROME="${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
RESULT=$("$CHROME" --headless=new --disable-gpu --window-size=1440,900 --virtual-time-budget=3000 --dump-dom "file://$OUT/index.html" 2>/dev/null | sed -n '/<pre id="out">/,/<\/pre>/p' | sed 's/<[^>]*>//g')
printf '%s\n' "$RESULT"
printf '%s\n' "$RESULT" | grep -q '^PASS'
