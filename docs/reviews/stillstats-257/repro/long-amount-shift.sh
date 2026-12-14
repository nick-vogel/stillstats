#!/bin/sh
# Run from the repo root: sh docs/reviews/stillstats-257/repro/long-amount-shift.sh
# Builds the web app into a temp folder, draws the summary grid's revenue card (data-rhythm on) at
# 640px with a long currency amount and its placeholder, and prints each one's height.
set -e
ROOT=$(pwd)
OUT=$(mktemp -d)
(cd apps/web && pnpm exec vite build --outDir "$OUT/build" --emptyOutDir >/dev/null 2>&1)
CSS=$(ls "$OUT"/build/assets/index-*.css)
page() { # $1 text, $2 chars (0 = a message in place of a number), $3 name, $4 card type, $5 columns
  if [ "$2" = 0 ]; then DD="<dd class=\"card-message\">$1</dd>"; DET=""; else DD="<dd class=\"card-number\" style=\"--chars:$2\">$1</dd>"; DET="<dd class=\"card-detail\">RPM: \$4.57</dd>"; fi
cat > "$OUT/$3.html" <<HTML
<!doctype html><meta charset=utf-8><link rel=stylesheet href="file://$CSS">
<body style="margin:0;padding:16px;width:640px">
<div style="container-type:inline-size;container-name:signed-in-screen;width:640px"><div class="summary-grid" data-rhythm>
<div data-card-type="$4" style="--card-width:$5;--card-rows:1;--card-column:1;--card-row:1" id="landed"><dl><div class="card"><dt>Revenue</dt>$DD$DET</div></dl></div>
</div></div>
<div style="container-type:inline-size;container-name:signed-in-screen;width:640px"><div class="summary-grid" data-rhythm>
<div data-card-type="$4" style="--card-width:$5;--card-rows:1;--card-column:1;--card-row:1" id="place"><div class="placeholder-card"></div></div>
</div></div>
<pre id=out></pre>
<script>
document.fonts.ready.then(()=>{const h=i=>document.getElementById(i).querySelector('.card,.placeholder-card').getBoundingClientRect().height;
const n=document.querySelector('.card-number,.card-message').getBoundingClientRect();
document.getElementById('out').textContent='OUT landed='+h('landed')+' placeholder='+h('place')+' numberHeight='+n.height+' numberWidth='+n.width;});
</script>
HTML
}
CHROME="${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
for pair in 'USD:$1,479.81:9:revenue:3' 'UZS:UZS 62,193,167.99:17:revenue:3' 'ViewsLong:123,456,789:11:revenue:3' 'FreeImpressions3:No stored history in this range:0:impressions:3' 'FreeImpressions4:No stored history in this range:0:impressions:4'; do
  name=${pair%%:*}; rest=${pair#*:}; cols=${rest##*:}; rest=${rest%:*}; type=${rest##*:}; rest=${rest%:*}; chars=${rest##*:}; text=${rest%:*}
  page "$text" "$chars" "$name" "$type" "$cols"
  echo "== $name ($text)"
  "$CHROME" --headless=new --disable-gpu --window-size=800,900 --virtual-time-budget=3000 --dump-dom "file://$OUT/$name.html" 2>/dev/null | grep -o "OUT landed=[0-9][^<]*"
done
rm -rf "$OUT"
