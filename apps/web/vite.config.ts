import { fileURLToPath } from 'node:url'
import { packageContentRoot } from '@creator-analytics/releases'
import { contentSecurityPolicy, fonts } from '@creator-analytics/visual-system/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { buildHighlights } from './highlights-plugin.ts'
import { buildSiteShell } from './site-shell-plugin.ts'
import { themeScript } from './theme-script-plugin.ts'

// The web app test points this at its fixture notes, as the site test does the site's.
const releaseContentRoot = process.env.RELEASE_CONTENT_ROOT || packageContentRoot

export default defineConfig({
  // The API serves the site at / and the web app under /app.
  base: '/app/',
  plugins: [
    react(),
    tailwindcss(),
    buildHighlights(releaseContentRoot),
    // The site's header and footer for the signed-out screen, its Releases link from the same notes.
    buildSiteShell(releaseContentRoot),
    fonts(),
    // The head script that sets the theme before the first paint (creator-analytics#691).
    themeScript(),
    contentSecurityPolicy(),
  ],
  // The shadcn CLI writes its components' imports through `@/` (components.json).
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        // Keep core React/UI vendor code together and consolidate shared modules into a small set
        // of initial chunks, while leaving lazy routes (charts, calendar, Sentry, secondary
        // screens) split off the critical path.
        codeSplitting: {
          minShareCount: 2,
          groups: [
            {
              name: 'react-vendor',
              test: /\/node_modules\/(react|react-dom|scheduler)\//,
              // Only the entry imports react-dom's client, so the count of 2 above would leave it in
              // the entry, which changes in every release (stillstats#861).
              minShareCount: 1,
              priority: 20,
            },
            {
              name: 'ui-vendor',
              // Only lazy sheet buttons use the sliders icon.
              test: (id) =>
                /\/node_modules\/(@base-ui|@floating-ui|lucide-react|clsx|tailwind-merge|class-variance-authority)\//.test(
                  id,
                ) && !/\/lucide-react\/.*\/sliders-horizontal\./.test(id),
              priority: 15,
            },
            {
              name: 'shared',
              // ChartToggles belongs to MetricCharts. Keep it and both parts of the options
              // sheet out of the initial shared chunk even when the list uses the sheet too. The
              // Year report and its image panel share `year-report`, and both load after it.
              test: (id) =>
                (id.includes('/apps/web/src/') || id.includes('/packages/')) &&
                !/(MetricCharts|LaunchChart|CursorPlot|metric-plot|launch-plot|plot-definition|retention-plot|CustomRangeCalendar|AudienceRetention|UploadMarkers|ChartModes|ChartSlider|ChartToggles|OptionsSheetButton|OptionsSheet|chart-options|NumbersTable|VideoDetail|Audience|RetentionComparison|Settings|SponsorReport|Upgrade|Feedback|AdminFeedback|AdminGrants|WhatsNew|YearReport|YearImageButton|YearImagePanel|year-report|year-image|year-image-block|year-image-draw|year-image-layout|year-image-text)\./.test(
                  id,
                ),
              priority: 5,
            },
          ],
        },
      },
    },
  },
  // The API also serves the built site's pages, which the web app links to.
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/principles': 'http://localhost:3000',
      '/privacy': 'http://localhost:3000',
      '/terms': 'http://localhost:3000',
      '/releases': 'http://localhost:3000',
      '/tools': 'http://localhost:3000',
    },
  },
})
