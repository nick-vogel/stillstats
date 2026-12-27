// The browser walk (creator-analytics#361):
//
//   pnpm test:browser
//
// It builds the web app and the site with no OpenPanel or GlitchTip host, serves the builds from the
// stub API with the sample channel on a free port the system picks, so two runs never collide, and
// walks them in headless Chrome: every route, "What's new" with the web app's fixture highlights
// (creator-analytics#577), the site's release index and a release page from the same fixture notes
// (creator-analytics#567), the thumbnail preview tool page under its own policy, signed in and
// signed out in light and dark mode at the desktop width and at 375px (creator-analytics#793), with
// its sign-in band's button or dashboard link and agreement notice in each (creator-analytics#798),
// and its back link above the h1 in each, "Back to your account" to /app signed in and "Home" to /
// signed out, with the h1 at the same top in both, then at 1280px and 375px the tool from 2rem and
// 1rem of the window's edges to its width less that, the header across the window, the wordmark
// on the tool's left edge, the back link 1.5rem under the header and no sideways scroll, and the
// homepage's main column and header 68rem wide and centred at 1280px (creator-analytics#889),
// then its header's navigation signed in: at 1280px "Thumbnail preview" current, the wordmark, the
// links, the Extensions button and the avatar on one vertical centre, the Extensions menu opened
// and closed by a real press and a press outside, and by Enter, Tab onto its first link and Escape
// with focus back on its button, and at 375px the Menu button's panel with the four links, Tab
// onto its first link and closed by Escape with focus back on its button (creator-analytics#888),
// and in each mode a fixture loaded into slot A through the tool's file input, every landscape tile
// drawing it from a blob: URL at the size table's width, no sideways scroll, and the title field
// in the page's ink, which differs between the modes (creator-analytics#794), then in each mode
// "Shorts" pressed on the empty tool and the landscape fixture loaded, every Shorts tile at the
// size table's width and height with its "Cropped" marker, slot A's mismatch notice, and its
// "Switch to Landscape" clearing it (creator-analytics#795), then in each mode with the fixture
// loaded, grayscale on, the three conversions and back to colour, every tile and the chip gray
// through each, and a red-band pixel converted to each conversion's gray (creator-analytics#796),
// then in each mode with the fixture loaded, every duration badge on its tile's corner with and
// without a title, every title below its image from the size table's indent, the "New" badge on
// the 220 tile, hidden and shown, and focus mode opened on the
// resolved surface across the whole window with the page around it, its back link among it,
// hidden and inert, its
// Background switched, and closed by its exit button and by Escape (creator-analytics#797),
// Settings with its Support section and its thanks line after
// Stripe's return to the old /app/profile, which lands on /app/settings (creator-analytics#411,
// #589), then the account menu open, the custom range's Popover in light and dark mode at the
// desktop width and at 375px (creator-analytics#687), its Calendar's months, a disabled day and
// two picked days applied (creator-analytics#690), the layout dialog in light and dark mode at
// the desktop width, opened from the sidebar's "Layout", and at 375px, from the header Menu's
// (stillstats#128), its two layouts, Everything marked, then the stub's saved layout with its
// "Rename" and "Delete" (stillstats#131), all inside the window, "Edit layout" at the desktop width
// alone (stillstats#129), and closed by Escape with focus back on its opener, a
// format set and a toast shown, whose centre against the screen's beside the open and the
// collapsed sidebar (creator-analytics#508), whose place on the screen and whose hold under the
// pointer it checks, then the stacked metric charts under a pointer, the keys and a tap
// (creator-analytics#369), a pen and a finger scroll that starts on a tapped chart
// (creator-analytics#396), and the audience retention pair under a pointer and the keys, each
// pair's cursor apart from the stacked charts' (creator-analytics#370), under a tap beside a point
// (creator-analytics#390) and a finger scroll (creator-analytics#396), then the launch chart under
// a pointer, at its nearest point in both directions, under the keys, a tap (creator-analytics#371)
// and a finger scroll (creator-analytics#396), and its card over the video list at 1440px on a
// layout of the engaged views card alone, which nothing of the list paints over (stillstats#384),
// then the Audience screen's cards in more than one
// column at the desktop width, in more at 2560px, and in one at 375px, at each as many columns as
// 18rem ones fit, no card taller than its content and each card in the column the packing by height
// assigns, in DOM order down each column (creator-analytics#711), its
// placeholder's places as wide as the cards while the DevTools Fetch domain holds its read, each
// card's left edge, top and height held when the numbers land on a second read of the page load at
// the desktop width and at 375px,
// as on the publish day every bar row (creator-analytics#510), the screen beside the open
// sidebar wider than 76rem at 2560px and as wide at 3000px, and each note's place as tall as its
// note when the numbers land on the Audience screen and a video's, at 768px, 1280px, 1920px and
// 2560px beside the open and the collapsed sidebar (creator-analytics#477), on a saved revenue
// sources choice (creator-analytics#509), each Audience
// heading's place as tall as its heading, at 320px and 1440px too (creator-analytics#463), and
// from 320px to 2560px and at 375px, each Audience heading's place as
// tall as its heading row with its info button and each note's place as tall as its note, the US
// states and the cities holding none (stillstats#482), and each one-line section heading's place on a video's page as tall as its heading
// (creator-analytics#468), and its breakdowns' heading places as tall as their headings, wrapped or
// not, at 320px and 1440px too (creator-analytics#512), every Audience card's bar rows and a video's traffic sources rows as
// tall as their places from 320px to 1440px with the longest names YouTube answers
// (creator-analytics#511), and the date range bar inset, with its padding and rounded corners inside the screen's column, on the list's route, a
// video's page and the Audience screen (creator-analytics#350), then the chart cards on a 375px
// screen, each inside its plot at the first and last points (creator-analytics#397), the stacked
// charts' heights, engaged views at 10rem and each chart below it at 6rem with its axis labels and
// card inside its plot, and a chart shown alone at 375px at 10rem (creator-analytics#418), RPM as
// the fourth stacked chart, then the paid channel's impressions and CTR charts stacked after it at
// 6rem, each marking the history start inside its plot (creator-analytics#783), the video list's
// Impressions and CTR columns after Engaged views with its scroll box inside the page at 1280px
// and 375px, and a video's impressions and CTR by traffic source (creator-analytics#785), with its
// own as two cards under them and its "stored up to" line a caption with no tint at both widths
// (creator-analytics#1042), a free channel showing none of those cards, charts, columns or traffic sources and no sample
// (creator-analytics#915), and the upgrade screen with its pricing cards at the configured prices
// (creator-analytics#788, creator-analytics#913), its cards across the screen, three in a row where
// they fit, and still as its answer lands at 320px to 1920px (stillstats#758), the
// sidebar's "Upgrade" item at 1280px and in the header's Menu at 375px and the homepage's
// "Subscribe", signed in and signed out, each opening /app/upgrade (creator-analytics#907), the
// Menu's "Upgrade" in the on-accent ink on the accent fill on the upgrade screen (creator-analytics#918),
// under the same cursor, and the revenue card's RPM line taking a real press at 375px to show the
// RPM chart under engaged views, whose card reads the sample channel's currency
// (creator-analytics#356), and the RPM line under the stuck date range bar on the list's route and
// a video's page, at 375px and at 1280px by 640px, where the bar paints on top (creator-analytics#268), the
// stuck date range bar with nothing of the page showing through its four corners after "Next page"
// and on the channel and Audience screens scrolled by 400px (creator-analytics#461), the
// launch chart's card on a 375px screen, inside its plot's width at the first and last days with a
// long title cut short (creator-analytics#399), a video's engaged views card as tall as its placeholder,
// with its ratio line on one line at 1280px and wrapped at 800px (creator-analytics#242), then the
// sidebar's support item, its link and its hide button, at the desktop width after the list's
// route and at 375px (creator-analytics#413), and the sidebar's "Thumbnail preview" item, a link to
// the tool page in a new tab, in the "Channel screens" nav after "What's new", never current,
// its text on one line and its 14px external link icon shown open, found collapsed with its
// tooltip on a real Tab focus and the external link icon gone, and at the column's minimum height
// (creator-analytics#799, #890), then its "Get more views" item, YouTube's upload screen in a new
// tab, last in the nav after "Thumbnail preview", never current, its 14px external link icon shown
// open, found collapsed and at the column's minimum height (stillstats#100). After the desktop one the sidebar, with a second
// channel listed, collapses to its icons from its button, its current link filled open and
// collapsed, shows the tooltip of a collapsed link, the support icon, the channel icon and the
// collapse button on a real Tab focus, and expands again; it keeps its place at the window's full
// height as the list scrolls by 2000px, with the collapse button at the window's bottom and the
// avatar as wide as it is tall beside the email; and at 375px the header is one row, the wordmark,
// the "Menu" button and the avatar, with no collapse button, and a real press on "Menu" opens its
// panel under the header with the sidebar's items in order, the support item's button reading
// "Hide", a real press on Audience there opens that screen and closes it, and Enter opens it again
// with Audience current, Tab moves onto its first link and Escape closes it with focus back on the
// button (creator-analytics#417, #476, #891), and a real press at the right end of its "Thumbnail
// preview" and "Get more views" rows reaches their links (stillstats#531). With the second channel listed, at 1280px the
// sidebar's channel picker shows the channel's handle and name each on one line with no ellipsis,
// and a real press opens its list, each option on the same two lines, none wrapped or cut
// (creator-analytics#531, #537); the account row shows "Settings" over the email, each on one line
// with no ellipsis, and a real press on its avatar, on each line and on its chevron opens the
// account menu (creator-analytics#590, #537); and at the column's minimum height the collapse
// button's bottom sits inside the window, and one pixel shorter the header shows with its Menu,
// whose panel holds the links (creator-analytics#531, #590, #891). While the DevTools Fetch domain
// holds the session read, at 1280px the sidebar shows busy with the wordmark and the avatar's
// place, and both hold still as the session lands, with no header at any point
// (creator-analytics#507). On a video's page, the video player loads with the screen: the fake
// YouTube player the stub serves from 'self', its frame on YouTube's privacy-enhanced host under
// the page's frame-src, the only request to YouTube, which a second DevTools session answers on
// every step so the walk never reaches YouTube, and once ready the frame alone fills its box
// (creator-analytics#645, #684). The box sits beside the audience retention pair at 1280px, the box
// and both plots inside the window together, and above the pair at 375px, at least 200 by 200
// pixels; beside the pair at 1280px and 2560px the box is at most 40rem wide and 1.5rem from the
// pair, and at 375px 1.5rem above its first plot (creator-analytics#685); and at 1280px a real
// click on the audience retention plot moves that fake player to the start of the clicked point's
// slice (creator-analytics#646, #686). At 1280px and 375px a Short's 9:16 box stops at 60% of the
// window's height, centred in its column (creator-analytics#648); a video that does not allow
// embedding shows its text and link in the box and asks YouTube for nothing
// (creator-analytics#649), as the channel and audience screens do (creator-analytics#684); and with
// the fake player playing at half the video's duration, the playhead shows on both audience
// retention plots at half their width (creator-analytics#647), and once it is paused a real click on
// the audience retention plot moves both to the time asked for (stillstats#717). With YouTube's
// player script blocked, a video's page at 1280px, 1024px, 768px and 375px and a Short's at 375px
// says in the box that the player did not load, a real click on the plot says nothing of the
// player, and the next video's page, with the script let through, loads it (stillstats#718). The
// channel summary's upload marker
// row sits under the charts' axis and inside the window in light and dark mode at 1280px and 375px,
// and a real Right arrow moves focus along it to a marker that shows its tooltip
// (creator-analytics#281). Every plot there draws a faint line at each upload day inside its box,
// and with two charts chosen a second, aria-hidden row sits under the first plot with as many
// markers at both widths, while with one chart there is one row (creator-analytics#763,
// stillstats#297). In the lifetime window at 375px, light and dark,
// markers on nearby days that would overlap join into "N uploads" tiles, no two marker boxes
// overlap, and every marker sits inside the window (creator-analytics#283). Last comes a line
// between every column of the numbers table and the video list in light and dark mode, the video
// list's fixed column keeping its line as the list scrolls sideways at 375px
// (creator-analytics#351), and the theme (creator-analytics#691): with a stored Dark on a light
// system and a stored Light on a dark system, the first frame already draws the chosen tokens while
// the preferences read is held, a real press in Settings applies at once and survives a reload, a
// reset goes back to the system, and the site follows the system whatever the app's copy says; and
// from the account menu (creator-analytics#692), real arrow keys reach its items in order, the
// Theme items among them, and a real press on Dark on a light system changes the page at once, and
// Settings then checks Dark. It applies Revenue only by real presses in the layout dialog, its
// confirmation accepted (stillstats#128), and visits the channel summary and video list, a video's
// detail screen and Settings in it in each mode, failing on a sideways scroll, a box outside the
// window, a number Revenue only hides shown (stillstats#105), or a "View" select on Settings. Before that, in Everything, and in Revenue only on the channel summary, in each
// mode, it fails on a "Get more views" short card that is not under the cards, whose text takes
// more than one line, that is half as tall as the tallest main card or more, that is not all one link, or that
// is not as wide as one card of three at 1280px and the row at 375px; on a short card that lands
// apart from its placeholder's width, height or place under the card above it; and on a lone
// revenue card, on the summary or a video's detail screen in Revenue only, not as wide as that
// (stillstats#123). The summary is the layout's cards on its 12-column grid (stillstats#127), the
// widths read against the grid, and in both layouts it fails on a card out of the layout's order,
// and at 375px on a grid child not as wide as the grid, not at its left, or not below the one
// before it. Between the two layouts it opens the Year report at 1280,
// 728 and 390px in light and dark mode and picks 2025 there, and fails when the page scrolls
// sideways, a row of cards does not fill the grid, a bar is not its year's share of the card's
// scale from zero, zero is not marked on a card with a year below it, or the selected year is not
// marked by its fill and its weight; the same with 1, 2, 4, 5, 7, 11 and 12 metrics stored, one card
// alone at 1280px taking half the row; when the Metrics checklist, or the note behind the Views card's info
// button, does not open, stay in the window and close by the keyboard with focus back on its
// button, or that note opens under the pointer alone (stillstats#679); when the heading's place is
// not as tall as the heading and its buttons that land in it, when "Share image"'s panel at those
// widths is not modal, does not open and close by the keyboard, lets Tab out or onto a control out of
// view, scrolls itself or the page sideways, keeps its picture through a change of theme or prints,
// or when it draws a picture before the app's fonts come, copies or saves another than the one on
// view or at other than its size's pixels, asks for anything but the app's own files or stores
// anything (stillstats#688); when a press in its order list, by the mouse, a finger or a key, does
// not move the metric in the list and the picture, takes the focus off the pressed button, is not
// said once, or moves a checkbox (stillstats#695); when "Save as PDF" does not
// open the print dialog by the mouse and the keyboard, or the page does not print on one sheet of A4
// and of Letter, light, with its own lines, no control and the selected year apart in grey, at five
// years and 1, 3, 5, 6, 9, 11 and 12 metrics (stillstats#680). It fails when Last 28 days under
// Week draws the engaged views line's segment into the partial last week solid (stillstats#249), or,
// on any plot, an upload marker or upload line off the point of a week that holds an upload
// (stillstats#280). Then, in
// Everything in light mode on the paid sample channel: at
// 1440px and 375px, the summary's read held, it fails when a card's left edge, top or height, or the
// charts' top, in the placeholder is not the landed card's (stillstats#257,
// which widens stillstats#255's step on the charts, settling stillstats#167), when a label-and-number
// card at 1440px is not shorter than the engaged views card, the cards of a row differ in height,
// or the charts start below 900px, and when the watch hours card at 375px is taller than its
// content (stillstats#247); on the free sample channel, when the impressions and CTR cards, which
// say no history is stored, are not as tall as their row's other cards, or taller than the paid
// channel's impressions card; with the same held read, when a card whose label or smaller line wraps
// past the lines its type keeps lands taller than its placeholder (stillstats#317): in Everything at
// 1100px and 740px on the paid and the free sample channel, and with the metric cards and the
// Subscribers card 3 columns wide at 1280px, 1100px, 1000px and 960px, or when the paid channel's
// CTR card there is too wide to wrap its label. With the summary's read held (stillstats#277), it
// fails when a card's left
// edge, top or height in the placeholder is not the landed card's, on Last 28 days and on Lifetime
// at 1440px and 375px; at 1440px when a comparing card of the first two rows on Last 28 days is not
// one line taller than on Lifetime, or, with the comparison preference off, not Lifetime's height;
// and on Last 365 days and the channel's too-new first 28 days, at 3, 4, 5 and 6 columns on a
// 640px grid and at 1440px, 375px and 320px, when a change line is taller than one line or wider than
// its card, or on Last 365 days when the impressions or CTR line is not "No history". With
// both phone flags on and Everything holding the Average viewed card (stillstats#634), it
// fails when any card's left edge, top or height in the placeholder is not the
// landed card's on Last 28 days, at 1280px and 375px in light and dark mode, when the card shows no
// percent, or at 1280px when it is not as tall as its row's other cards. With the same flags and
// layout (stillstats#636, stillstats#591), it fails when the numbers table's top or height, or the
// charts card's top or height, in the placeholder is not the landed one's on Last 28 days at 1280px
// and 375px, with both average columns shown in light and dark mode and with either alone and
// neither in light mode, when the table's average columns are not the shown charts', at 1280px
// when the table runs past its box, at 375px when it does not scroll sideways in its box, or when
// the page scrolls sideways, and the same in light mode with the revenue sources shown, at 1280px
// with both columns and with one and at 375px with both. With neither column, it fails when a cell
// of the table is not padded 12px either side. At 1280px in light and dark mode (stillstats#653),
// it fails when the table runs past its box by week, month or quarter, or by week or month on
// Lifetime, with both average columns or with either alone, when it scrolls up and down on Last 7
// days with both (and in light mode with the revenue sources shown too), or when a body row of the
// table is taller than its one-line total row. At 1280px with the revenue sources shown, it fails
// when a cell of the channel's numbers table with neither average chart shown, or of one video's,
// is not padded 12px either side. At 1280, 1024 and 375px on Last 7 days with neither average chart
// shown (stillstats#661), with the revenue sources shown and hidden, it fails when a body row of the
// channel's numbers table is taller than its one-line total row, or when its box scrolls up and
// down. At 1440px and 375px a real
// press on "About this revenue" and on "About the stored history" opens each card's toggletip,
// holding its note, inside the window, a real Escape closes it with focus back on its button, and
// a real Enter on the button opens it again; at 1440px and 375px, in the numbers table, the
// video list and a video's detail screen's numbers table (stillstats#413), the info button of the
// heading that holds the line on other sources, "Other" with the revenue sources shown and the
// revenue heading with them hidden, sits inside its label's lines and makes the heading row no
// taller, and a real press on it opens its toggletip, holding that line, inside the window,
// without sorting the column, and a real Escape closes it with focus back on the button
// (stillstats#383), as the video list's Impressions heading's "About the stored
// history" does, holding the note on the stored history, which no line above the list holds
// (stillstats#386); at 1440px and 375px, the net subscribers chart's
// heading on the last 7 days with Shorts chosen and the Cities and US states headings on the
// Audience screen with Shorts chosen fail when the section shows a note line, when the info button
// "About these numbers" makes the heading row taller or the heading wrap to more lines, or when a
// real press or a real Enter on it opens no toggletip inside the window holding the notes that sat
// under that heading, in their order, or a real Escape leaves focus off the button, and the Cities
// button or its open toggletip paints over the stuck controls bar (stillstats#482); on the channel screen, alone and on a custom range, and
// a video's detail screen at 1440px and 375px, it fails when the controls bar's
// line on how current the numbers are ends a control on another row than with the line taken out of
// the layout, sits off the date range's row or out of the bar, cuts its info button or its text,
// drops its text at 1440px, or when a real press on its button opens no toggletip inside the window
// holding the note on the line's day, or a real Escape leaves focus off the button
// (stillstats#385); at 1440px and 375px, on the channel screen and a video's detail screen, it
// fails when the bar holds that line on a custom range ending before the last processed day or
// misses it on the last 28 days, there, on a video's detail screen opened from the channel
// screen or on the list reached by "Back to videos" from a video's detail screen opened by its
// address, while the change's reads are held or once they land, or when
// anything in the bar moves as the answer lands (stillstats#398); at 1440px and 375px it fails when that toggletip or an upload marker's tooltip,
// or its button, or a chart's hover card paints over the stuck controls bar once the page scrolls
// it under the bar, when a popup has left its button, or when the popup of a button just under the
// bar opens other than below it, and at 1280px and 375px when anything paints over the custom
// range's Popover, the bar's toggletip on how current the numbers are or, at 375px, the account
// menu (stillstats#384); at 1440px and 375px, in
// Everything and with the numbers table before the charts, it fails when the charts or the numbers
// table starts other than 1.5rem below what precedes it, or any other grid child other than 1rem,
// or two side by side are other than 1rem apart (stillstats#256, which settles stillstats#166);
// and in edit mode, at 1440px and 900px, it fails when
// the revenue, impressions or CTR card's info button and remove control share any of their boxes,
// or a press at either's centre lands elsewhere. With the chart toggles (stillstats#290), in
// Everything on the paid sample channel at 1440x900 and 375px, it fails when the default shows
// other than engaged views alone at 10rem, when real presses on the watch hours and CTR labels show
// other than those three charts in the fixed chart order, the first at 10rem and the others at 6rem
// with their axis labels inside, on one left edge and one width, and, the summary's read held, when
// the charts' top or height or the numbers table's top in the placeholder is not where it lands,
// for the default, for a saved choice of three and for the saved empty set (stillstats#291), and
// in Revenue only on the sample channel without revenue consent and with it, a cell that takes no
// box counting as absent, so the placeholder holds no charts or numbers table where neither lands
// (stillstats#333), and with consent, when the placeholder holds other than one chart place, or the
// revenue chart lands with no upload marker row under the axis, or the placeholder holds other than
// the marker rows that land (stillstats#334); when
// a real press on the charts card heading's "Watch hours" toggle, or on the CTR card's label, shows
// other than that chart, or leaves the heading toggle or the card's label unpressed, each found by
// its accessible name within the heading's toggles or the cards; and when every chart turned off
// shows a chart, no toggle row or no line "Choose a card to show its chart", or leaves the charts
// card no shorter than with one chart; and on a video's detail screen (stillstats#292),
// when the default shows other than engaged views alone, when a real press on the watch hours label
// does not save a choice of two, and, the video's read held, when the placeholder holds other than
// two chart places or the charts part, from the section's top to the bottom of its axis, is not
// as tall as it lands; and at 1440x900 on the last 7 days, which hold the sample's losing day,
// when a real press on the Subscribers card's label does not show the net subscribers chart after
// engaged views, when its zero line does not lie inside its plot, strictly above its bottom edge
// and below its top, or when its bottom scale label is not below zero (stillstats#294); and, the
// summary's read held, at 1440x900 and 375px on the last 7 days with the net subscribers chart
// alone in the address, with Shorts chosen and with every format, when the charts' height in the
// placeholder is not where it lands, or their top or the numbers table's top either
// (stillstats#350), or either holds a note line or the chart lands an "About these numbers" button
// other than under Shorts alone (stillstats#482); and at 1440x900 on a
// video's detail screen with only impressions and CTR saved, when the engaged views label or
// heading toggle reads on Chrome's accessibility tree as other than a button of its name, pressed
// and disabled, or a real press on the label changes the saved choice (stillstats#351); and,
// the summary's read held, at 1440x900 and 375px on the
// last 28 days with engaged views and average view duration chosen in the address, when the charts'
// top or height or the numbers table's top in the placeholder is not where it lands, under Week
// and under Day, where the average view duration chart draws under both (stillstats#391), and on
// the last 365 days when the toolbar's held place is not as tall as the landed toolbar under Day,
// Week, Month or Quarter (stillstats#357); and with the same held read, at 1440x900 and 375px on
// the last 90 and the last 28 days under Week, when the numbers table's top or height in the
// placeholder is not where it lands, or a landed body row takes more than one line (stillstats#336);
// and with the same held read, at 1440x900 and 375px on the last 28
// days by day and under Week, when the charts' top or height or the numbers table's top in the
// placeholder is not where it lands, or the engaged views chart paints no earlier line in the
// accent at a stroke opacity under 1 before its chosen line (stillstats#281); and with the same
// held read, at 1440x900 and 375px on the last 365 days in Running total with watch hours, RPM and
// CTR chosen, under each grouping, when the charts' top or height or the numbers table's top in the
// placeholder is not where it lands, a rate chart is not headed for the grouping in force, or a
// landed rate chart's heading is taller than the one line its place holds (stillstats#382); and with
// the same held read, at 1440x900 and 375px in Running total on the last 365 and the last 7 days,
// when "Show numbers as" is held or lands over RPM and CTR alone, or is not held or does not land
// beside watch hours, or the first chart's place sits other than where the landed first chart does
// in the charts card, or the charts' top or height or the numbers table's top is not where it
// lands; and at 1440x900 and 375px on a video's detail screen in Running total, when "Show numbers
// as" shows over the RPM chart alone or does not show beside the revenue chart (stillstats#391). In
// a copy of Everything reordered to start with the revenue, engaged views, Subscribers and watch
// hours cards, at 1440x900 and
// 375px, it fails when nothing saved shows other than the revenue chart alone at 10rem; when, the
// summary's read held, on the last 28 days with engaged views, watch hours, revenue and RPM chosen
// in the address, the charts' top or height or the numbers table's top in the placeholder is not
// where it lands, or the charts land other than revenue, RPM, engaged views and watch hours, in
// that order; or when the first of them is not 10rem and each after it 6rem, or the element right
// after the first chart is not the upload marker row, or either marker row holds no marker
// (stillstats#394); or when the landed numbers table's columns do not run the date, revenue, RPM,
// engaged views, watch hours, views, impressions and CTR, in the order of the cards
// (stillstats#397).
// After those, at 1280px in light mode, it drags with
// the real mouse (stillstats#130): outside edit mode a drag moves nothing and saves nothing; in edit mode a drag
// of a card's handle onto another card puts it in that card's place, as the arrow keys would, with
// focus on it and its place said, and "Done" saves that order; and a drag of its edge, at 1280px
// and 1920px, snaps its width to whole columns, stopping at its minimum and at the full row; and
// "Add card", opened by a real Enter with its button under the stuck controls bar, paints its menu
// under the bar (stillstats#384).
// For the date range picker, at 1440x900, 375x812 and 375x667 in
// light and dark mode and at 720x450 in light mode, it fails when the year of months is not beside
// Recent on desktop and below it on a phone, its four columns do not fit, the year on view's dates
// are not right of its name, the heading, Close or the actions are off the screen, or a real Tab does
// not go through its arrows, months and year buttons in order (stillstats#499); and when a second press on the field, or a Tab past the
// panel's last control, leaves it open, or the phone sheet lets focus out (stillstats#498); and
// when it does not open its sheet, with heading, Back, Close and choices in the sheet's height, at
// 667x375, 812x375, 844x390 and 720x450, or its panel at 1440x900, 1280x720 and 1024x768
// (stillstats#608); and when a press on the field's label opens the open panel again, or the second
// press of a double press on a choice, Apply or Close reaches the page (stillstats#598), or the
// Custom range heading is off the centre of Back and Close, or the panel at 640x900 takes the phone
// sheet's layout (stillstats#602).
// At 1440x900 in light and dark mode, it fails when the Change
// toggle, off or on, as Chrome paints it, has no edge pixel of its track at 3:1 against the bar
// or none of its thumb at 3:1 against the track; and at 1440x900 and 375x812, when the toggle's
// switch is under 44px by 44px, a point of its place beside or around the track is not its
// label, or a real press just above the track or just past its end does not turn it
// (stillstats#533). At 1440x900, on November
// 2025 against October, it fails when a real Tab does not reach the first chart's plot, a real End
// does not put its cursor on its 31st point, 31 October, which only the earlier line has, or its
// value text does not name that day and its live region say it has no matching day in November,
// or a real Left Arrow from there does not step back to 30 November (stillstats#534).
// With Retention's phone layout on (`release_phone_retention`), at 375x812 and 320x568 it fails
// when Retention's curve, its count and picks, and the candidate list's heading are out of that
// order, a pick's title or read date is cut, its Remove button is under 44px tall or past the
// window, or the page scrolls sideways; at 375x812 when a real tap on Remove leaves the pick, draws
// as many curves, says another count or moves the candidate list's heading; and on a video's page
// at 375x812 when a real tap on the audience retention plot does not move the fake player, its
// point's value and "Go to" are not between the two plots or "Go to" is under 44px tall, or a real
// tap on "Go to" does not move the player back there; at 375x812 with the flag on and off, and at
// 1280x800, when a pick with a title of 100 characters moves the candidate list's heading, hides
// its read date or loses any of its title for a screen reader (stillstats#716); with the flag on,
// at 375x812, 320x568 and 639x812, and at
// 375x812 and 320x568 with Chrome's standard text at 20px, when a real
// press near the top of the relative retention plot, with no point picked, moves that plot before
// the finger lifts, or its tap moves neither the player nor focus. At 1440x900 and 720x450 it fails
// when either screen shows a Remove button, the count or the point's row (stillstats#576).
// Then it visits every route again in dark mode, at a 375px phone width, and in both, through the DevTools Emulation domain, each visit's step naming its mode
// (creator-analytics#382). Neither support item step hides the item, which would take it off every
// screen after it. It fails on any content security policy violation, and says which route or state
// each came from. The build writes the policy into the page as a meta tag, so the stub, which sends
// no policy header, still serves the page under it.
//
// It catches a violation two ways: a `securitypolicyviolation` listener installed before the page
// loads, which calls a DevTools binding so each violation arrives at once, across navigations, and
// the browser's own `security` log. It also fails on a request the stub had no answer for, and on
// a step that cannot reach its state, so a step that silently did nothing cannot pass. It prints
// the bundle's JS and CSS gzip sizes and the console's errors, and fails on neither.
//
// It finds each control by role and accessible name, never by class, so a change of markup that
// keeps the names and roles keeps the walk. It needs Google Chrome, at CHROME_PATH or in
// /Applications, and adds no dependency: it speaks the Chrome DevTools Protocol over Node's own
// WebSocket. It runs locally before each pull request, never in CI and never in `pnpm test`: the
// file is not a `.test.ts`, so vitest never collects it. Its report and verdict are walk-report.ts.
import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import {
  addDays,
  appliedCopyOf,
  type ChannelSummaryAnswer,
  daysFrom,
  type LayoutCard,
  type UpgradeAnswer,
  type UpgradeComparison,
  type VideoDetailAnswer,
  type VideoListAnswer,
  yearReportMetrics,
} from '@creator-analytics/api-types'
import {
  BLUE_FILTER_WEIGHTS,
  type GrayscaleWeights,
  RED_FILTER_WEIGHTS,
} from '@creator-analytics/thumbnail-preview/grayscale-weights'
import {
  DURATION_BADGE,
  DURATION_BADGE_TEXT,
  LANDSCAPE_TILES,
  NEW_BADGE,
  SHORTS_TILES,
} from '@creator-analytics/thumbnail-preview/sizes'
import {
  audienceColumnCountOf,
  audienceGapRem,
  packAudienceCards,
} from '../../../web/src/audience-columns.ts'
import { cardNoteNames, otherSourcesHeading, sectionNoteName } from '../../../web/src/card-notes.ts'
import { processedNoteName } from '../../../web/src/processing.ts'
import { revenueText } from '../../../web/src/revenue.ts'
import { settingsName } from '../../../web/src/settings-name.ts'
import { sidebarColumnQuery } from '../../../web/src/sidebar-column.ts'
import { themeCopyKey } from '../../../web/src/theme.ts'
import { upgradeText } from '../../../web/src/upgrade.ts'
import { playerSecondsAt } from '../../../web/src/video-player.ts'
import {
  accountBackLinkText,
  avatarLabelOf,
  dashboardLinkText,
  homeBackLinkText,
} from '../../src/signed-in.ts'
import {
  lastProcessedDay,
  losingDay,
  sampleChannel,
  sampleSecondChannel,
  sampleSupport,
  sampleUser,
  sampleVideos,
} from './sample-channel.ts'
import { screenLanded } from './screen-ready.ts'
import { imagePayload, scriptPayload, startStubApi } from './stub-api.ts'
import { routeStep, type WalkMode, walkModes } from './walk-modes.ts'
import { type BundleSizes, reportOf, type Violation, type WalkRun } from './walk-report.ts'

const viewport = { width: 1280, height: 800, deviceScaleFactor: 1.5 }
/** A landscape phone's screen, on which the open account menu reaches down over the toast. */
const shortNarrow = { width: 667, height: 320, deviceScaleFactor: 1.5 }
/**
 * A phone's screen, on which the relative retention card is wider than its plot, and the launch
 * card's long titles cut short (creator-analytics#399).
 */
const narrow = { width: 375, height: 812, deviceScaleFactor: 2 }
/** A desktop window `width` wide, at a scale of 1 to keep the screenshots' memory down. */
const wideAt = (width: number) => ({ width, height: 900, deviceScaleFactor: 1 })
/** The two papers a page prints on, in inches, as DevTools takes them. */
const papers = {
  A4: { paperWidth: 8.27, paperHeight: 11.69 },
  Letter: { paperWidth: 8.5, paperHeight: 11 },
}
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const webAssets = fileURLToPath(new URL('../../../web/dist/assets/', import.meta.url))
/** The web app's fixture notes and highlights, so "What's new" shows highlights to walk. */
const webContentRoot = fileURLToPath(new URL('../../../web/test/fixtures/', import.meta.url))
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
/** How long a step waits after its screen is ready, so a late violation lands in that step. */
const settleMs = 400
const bindingName = '__browserWalkViolation'

function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: repositoryRoot, env, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited ${code}`)),
    )
  })
}

/** Where the stub serves the fake YouTube player script (stub-api.ts). */
const fakeYouTubeIframeApiPath = '/sample/youtube-iframe-api.js'

/**
 * The build's environment, without the hosts that would send the walk's events or errors, with
 * the web app's fixture highlights, as no real one is committed yet (creator-analytics#577), and
 * with the fake YouTube player in place of YouTube's (creator-analytics#645).
 */
function buildEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    RELEASE_CONTENT_ROOT: webContentRoot,
    // The fake YouTube player the stub serves from 'self', in place of YouTube's IFrame API.
    VITE_YOUTUBE_IFRAME_API_URL: fakeYouTubeIframeApiPath,
  }
  delete env.VITE_OPENPANEL_API_URL
  delete env.VITE_GLITCHTIP_DSN
  return env
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function bundleSizes(): Promise<BundleSizes> {
  const totals = { js: 0, jsGzip: 0, css: 0, cssGzip: 0 }
  for (const name of await readdir(webAssets)) {
    const kind = name.endsWith('.js') ? 'js' : name.endsWith('.css') ? 'css' : null
    if (!kind) continue
    const bytes = await readFile(join(webAssets, name))
    totals[kind] += bytes.length
    totals[`${kind}Gzip`] += gzipSync(bytes, { level: 9 }).length
  }
  return totals
}

/** Chrome writes the port it chose, and the browser's path, to DevToolsActivePort. */
async function browserSocketUrl(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Not written yet.
    }
    await delay(100)
  }
  throw new Error('Chrome did not open its DevTools port')
}

type Event = { method: string; params: Record<string, unknown>; sessionId?: string }

async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: object): void; reject(error: Error): void }>()
  const listeners: ((event: Event) => void)[] = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
      return
    }
    for (const listener of listeners) listener(message)
  })
  return {
    send: (method: string, params: object = {}, sessionId?: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        nextId += 1
        pending.set(nextId, { resolve, reject })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      }),
    listen: (listener: (event: Event) => void) => listeners.push(listener),
    close: () => socket.close(),
  }
}

// Installed before any of the page's own scripts, in every document the walk loads.
const violationListener = `document.addEventListener('securitypolicyviolation', (event) => {
  const report = globalThis[${JSON.stringify(bindingName)}]
  if (typeof report !== 'function') return
  report(JSON.stringify({
    directive: event.effectiveDirective || event.violatedDirective,
    blockedUri: event.blockedURI,
    sample: event.sample,
    location: event.sourceFile ? event.sourceFile + ':' + event.lineNumber + ':' + event.columnNumber : '',
  }))
})`

const pageReadyCheck = (path: string) => `(async () => {
  if (location.pathname !== ${JSON.stringify(path)} || document.readyState !== 'complete') return false
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return document.fonts.status === 'loaded'
})()`

// Ready when the screen has landed, the fonts have loaded, and two frames have drawn since.
const readyCheck = `(async () => {
  await document.fonts.ready
  if (!(${screenLanded})(document) || document.fonts.status !== 'loaded') return false
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return true
})()`

/** The directive a `security` log entry's text names, such as `style-src`. */
function directiveOfLogText(text: string): string {
  return /directive:? ["']([\w-]+)/.exec(text)?.[1] ?? 'security'
}

/** What a `security` log entry blocked: the quoted URL its text names, or inline code. */
function blockedOfLogText(text: string): string {
  const url = /'(https?:[^']+|data:[^']*|blob:[^']*)'/.exec(text)?.[1]
  if (url) return url
  if (/inline/i.test(text)) return 'inline'
  if (/eval/i.test(text)) return 'eval'
  return ''
}

const newestVideo = sampleVideos.at(-1)
if (!newestVideo) throw new Error('The sample channel has no video')
// The newest of the videos, not the Shorts, whose traffic sources carry the longest source name
// (creator-analytics#511).
const newestLongVideo = sampleVideos.findLast((video) => video.format === 'video')
if (!newestLongVideo) throw new Error('The sample channel has no video that is not a Short')
// The newest Short, whose player box is 9:16 (creator-analytics#648).
const newestShort = sampleVideos.findLast((video) => video.format === 'short')
if (!newestShort) throw new Error('The sample channel has no Short')
// The video whose detail answers it not embeddable (creator-analytics#649).
const notEmbeddableVideo = sampleVideos.find((video) => video.embeddable === false)
if (!notEmbeddableVideo) throw new Error('The sample channel has no video that is not embeddable')

const result: WalkRun = {
  sizes: { js: 0, jsGzip: 0, css: 0, cssGzip: 0 },
  steps: [],
  violations: [],
  failedSteps: [],
  unanswered: [],
  consoleErrors: [],
}

await run('pnpm', ['--filter', '@creator-analytics/web', 'build'], buildEnvironment())
await run('pnpm', ['--filter', '@creator-analytics/site', 'build'], buildEnvironment())
result.sizes = await bundleSizes()

// A paid channel's summary, so the walk draws the impressions and CTR charts (creator-analytics#783).
const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'browser-walk-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
try {
  const browser = await connect(await browserSocketUrl(profile))
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const send = (method: string, params?: object) => browser.send(method, params, sessionId)
  /** Listens to the page's own session, not the YouTube session below. */
  const listen = (listener: (event: Event) => void) =>
    browser.listen((event) => {
      if (event.sessionId === sessionId) listener(event)
    })

  // A video's screen loads YouTube's player as it opens (creator-analytics#684), so from the first
  // step a second session on the same page holds every request to YouTube in its own Fetch domain,
  // apart from the steps' own Fetch holds on the page's session: it answers the player's frame on
  // the privacy-enhanced host with an empty page, refuses any other YouTube request, and records
  // each, so the walk never reaches YouTube. The fake player itself comes from 'self'
  // (fake-youtube-iframe-api.js).
  const youtubeRequests: string[] = []
  const { sessionId: youtubeSession } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  browser.listen(({ method, params, sessionId: from }) => {
    if (from !== youtubeSession || method !== 'Fetch.requestPaused') return
    const { requestId, request } = params as { requestId: string; request: { url: string } }
    youtubeRequests.push(request.url)
    if (request.url.startsWith('https://www.youtube-nocookie.com/embed/')) {
      void browser.send(
        'Fetch.fulfillRequest',
        {
          requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }],
          body: Buffer.from('<!doctype html><title>Fake player</title>').toString('base64'),
        },
        youtubeSession,
      )
    } else {
      void browser.send(
        'Fetch.failRequest',
        { requestId, errorReason: 'BlockedByClient' },
        youtubeSession,
      )
    }
  })
  await browser.send(
    'Fetch.enable',
    {
      patterns: [
        { urlPattern: '*://*.youtube.com/*' },
        { urlPattern: '*://*.youtube-nocookie.com/*' },
      ],
    },
    youtubeSession,
  )

  let step = 'start'
  listen(({ method, params }) => {
    if (method === 'Runtime.bindingCalled' && params.name === bindingName) {
      const caught = JSON.parse(String(params.payload)) as Omit<Violation, 'step' | 'source'>
      result.violations.push({ step, source: 'listener', ...caught })
    }
    if (method === 'Log.entryAdded') {
      const entry = params.entry as {
        level: string
        text: string
        source: string
        url?: string
        lineNumber?: number
      }
      if (entry.source === 'security') {
        result.violations.push({
          step,
          source: 'log',
          directive: directiveOfLogText(entry.text),
          blockedUri: blockedOfLogText(entry.text),
          sample: entry.text.slice(0, 200),
          location: entry.url ? `${entry.url}:${entry.lineNumber ?? 0}` : '',
        })
      } else if (entry.level === 'error') {
        result.consoleErrors.push({ step, text: `${entry.source}: ${entry.text}`.slice(0, 300) })
      }
    }
    if (method === 'Runtime.exceptionThrown') {
      const details = params.exceptionDetails as {
        text: string
        exception?: { description?: string }
      }
      result.consoleErrors.push({
        step,
        text: (details.exception?.description ?? details.text).slice(0, 300),
      })
    }
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      const args = params.args as { value?: unknown; description?: string }[]
      result.consoleErrors.push({
        step,
        text: args
          .map((arg) => arg.description ?? String(arg.value))
          .join(' ')
          .slice(0, 300),
      })
    }
  })

  const evaluate = async (expression: string): Promise<unknown> => {
    const { result: value, exceptionDetails } = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return value.value
  }

  async function waitFor(expression: string, what: string, tries = 150): Promise<void> {
    for (let attempt = 0; attempt < tries; attempt++) {
      if ((await evaluate(expression)) === true) return
      await delay(100)
    }
    throw new Error(what)
  }

  const ready = () => waitFor(readyCheck, 'The screen did not finish loading')

  /** The element of the first node with this role and accessible name, by DevTools object id. */
  async function control(role: string, name: string): Promise<string> {
    const { root } = (await send('DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } }
    const { nodes } = (await send('Accessibility.queryAXTree', {
      nodeId: root.nodeId,
      role,
      accessibleName: name,
    })) as { nodes: { backendDOMNodeId?: number }[] }
    const backendNodeId = nodes.find((node) => node.backendDOMNodeId)?.backendDOMNodeId
    if (!backendNodeId) throw new Error(`No ${role} named "${name}" on screen`)
    const { object } = (await send('DOM.resolveNode', { backendNodeId })) as {
      object: { objectId: string }
    }
    return object.objectId
  }

  /** The focused element's role and accessible name on Chrome's accessibility tree, as one line. */
  async function focusedRoleAndName(): Promise<string> {
    const { result: focused } = (await send('Runtime.evaluate', {
      expression: 'document.activeElement',
    })) as { result: { objectId?: string } }
    if (!focused.objectId) return 'nothing focused'
    const { nodes } = (await send('Accessibility.getPartialAXTree', {
      objectId: focused.objectId,
      fetchRelatives: false,
    })) as { nodes: { role?: { value?: unknown }; name?: { value?: unknown } }[] }
    const [node] = nodes
    return `${String(node?.role?.value ?? '')} ${String(node?.name?.value ?? '')}`
  }

  /**
   * Calls `functionDeclaration` on the element of `objectId`, with `args` as its arguments, so a
   * value reaches the page as data, never as code built into the declaration.
   */
  async function on(
    objectId: string,
    functionDeclaration: string,
    ...args: unknown[]
  ): Promise<unknown> {
    const { result: value, exceptionDetails } = (await send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration,
      arguments: args.map((arg) => ({ value: arg })),
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return value.value
  }

  const click = (objectId: string) => on(objectId, 'function () { this.click() }')

  /** Picks an option of a native select, as a pick in its picker does: headless has no picker. */
  const pick = (objectId: string, value: string) =>
    on(
      objectId,
      `function () {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
        setter.call(this, ${JSON.stringify(value)})
        this.dispatchEvent(new Event('change', { bubbles: true }))
      }`,
    )

  async function walk(name: string, act: () => Promise<void>): Promise<void> {
    step = name
    result.steps.push(name)
    try {
      await act()
      await delay(settleMs)
    } catch (error) {
      result.failedSteps.push({ step: name, error: (error as Error).message })
    }
  }

  /**
   * The sidebar's support item, its link to the sample's Payment Link and the button that hides it,
   * the x from 48rem and "Hide" below, found on the accessibility tree. Fails when either is
   * missing, or when either's box runs past the screen's width.
   */
  async function sidebarSupportItem(): Promise<void> {
    const link = await control('link', 'Support Stillstats')
    const href = await on(link, `function () { return this.getAttribute('href') }`)
    if (href !== sampleSupport.link) {
      throw new Error(`The sidebar's "Support Stillstats" links to ${String(href)}`)
    }
    const hide = await control('button', 'Hide Support Stillstats')
    for (const [name, objectId] of [
      ['"Support Stillstats"', link],
      ['"Hide Support Stillstats"', hide],
    ] as const) {
      const { left, right, width } = (await on(
        objectId,
        `function () {
          const box = this.getBoundingClientRect()
          return { left: box.left, right: box.right, width: document.documentElement.clientWidth }
        }`,
      )) as { left: number; right: number; width: number }
      if (left < 0 || right > width) {
        throw new Error(`The sidebar's ${name} runs from ${left}px to ${right}px of ${width}px`)
      }
    }
  }

  /**
   * Every route the first pass visits, in order, and whether it is a site page rather than the web
   * app's, so the walk replays exactly those in each other mode (creator-analytics#382).
   */
  const routesWalked: { path: string; page: boolean }[] = []

  /** Goes to `path` and waits for it as its first visit did: a site page's load or the app's screen. */
  async function goTo({ path, page }: { path: string; page: boolean }): Promise<void> {
    await send('Page.navigate', { url: `${stub.origin}${path}` })
    if (page) await waitFor(pageReadyCheck(path), 'The page did not finish loading')
    else await ready()
  }

  async function visit(path: string): Promise<void> {
    routesWalked.push({ path, page: false })
    await walk(routeStep(path, walkModes[0]), () => goTo({ path, page: false }))
  }

  async function visitPage(path: string): Promise<void> {
    routesWalked.push({ path, page: true })
    await walk(routeStep(path, walkModes[0]), () => goTo({ path, page: true }))
  }

  async function pageHeading(name: string): Promise<void> {
    const heading = await control('heading', name)
    const tag = await on(heading, 'function () { return this.tagName }')
    if (tag !== 'H1')
      throw new Error(`The heading "${name}" is an ${String(tag)}, not the page's h1`)
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')
  await send('DOM.enable')
  await send('Accessibility.enable')
  await send('Runtime.addBinding', { name: bindingName })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: violationListener })
  await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }],
  })

  // Every path `routeOf` in apps/web/src/route.ts knows, the list last so the states start on it.
  await visit(`/app/videos/${encodeURIComponent(newestVideo.id)}`)
  await visit('/app/audience')
  // creator-analytics#951: the retention comparison with two stored curves drawn, the paid tier's.
  await visit(
    `/app/retention?window=lifetime&curves=${[newestLongVideo, newestShort]
      .map(({ id }) => encodeURIComponent(id))
      .join(',')}`,
  )
  await walk('state: the retention comparison draws its picked curves', async () => {
    await pageHeading('Compare retention curves')
    await control('list', 'Compared videos')
    await control('slider', 'Retention comparison. Use the arrow keys to read each point.')
    await control('button', 'Clear all picks')
  })
  // creator-analytics#1044: each video in the picker is one checkbox, shadcn's, named by its row.
  // creator-analytics#1049: the backfill note sits under the intro at half the intro's gap under the
  // h1, an unpicked box is white and centred on its row, the picker keeps its place on the page
  // with no pick, 1 pick and 5 picks, and "Clear all picks" with no pick looks disabled.
  await walk('state: the retention picker has one named checkbox per video', async () => {
    await waitFor(
      "document.querySelectorAll('.comparison-videos li').length > 0",
      'The retention picker listed no video',
    )
    const { root } = (await send('DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } }
    const { nodes } = (await send('Accessibility.queryAXTree', {
      nodeId: root.nodeId,
      role: 'checkbox',
    })) as {
      nodes: { ignored?: boolean; backendDOMNodeId?: number; name?: { value?: unknown } }[]
    }
    // Base UI's hidden input beside each checkbox is aria-hidden, which the query still answers,
    // flagged as ignored.
    const exposed = nodes.filter((node) => !node.ignored)
    const named = exposed.filter((node) => node.backendDOMNodeId && String(node.name?.value ?? ''))
    const rows = await evaluate("document.querySelectorAll('.comparison-videos li').length")
    if (rows === 0 || named.length !== rows || exposed.length !== rows) {
      throw new Error(
        `The picker has ${String(rows)} videos, ${exposed.length} checkboxes, ${named.length} named`,
      )
    }
  })
  await walk(
    'state: the backfill note sits under the retention intro at half the screen gap',
    async () => {
      const gaps = (await evaluate(`(() => {
      const box = (selector) => document.querySelector(selector)?.getBoundingClientRect()
      const heading = box('main h1')
      const intro = box('.comparison-intro')
      const note = box('.comparison-note')
      if (!heading || !intro || !note) return null
      return { underHeading: intro.top - heading.bottom, underIntro: note.top - intro.bottom }
    })()`)) as { underHeading: number; underIntro: number } | null
      if (!gaps) throw new Error('No h1, intro and backfill note on the retention comparison')
      if (Math.abs(gaps.underIntro - gaps.underHeading / 2) > 0.5) {
        throw new Error(
          `The backfill note sits ${gaps.underIntro}px under the intro, and the intro ${gaps.underHeading}px under the h1`,
        )
      }
    },
  )
  await walk('state: an unpicked retention pick box is white and centred on its row', async () => {
    const box = (await evaluate(`(() => {
      const row = [...document.querySelectorAll('.comparison-videos li')].find(
        (each) => each.querySelector('[role="checkbox"]')?.getAttribute('aria-checked') === 'false',
      )
      const check = row?.querySelector('[role="checkbox"]')
      if (!row || !check) return null
      const style = getComputedStyle(row)
      const place = row.getBoundingClientRect()
      const top = place.top + parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth)
      const bottom =
        place.bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth)
      const drawn = check.getBoundingClientRect()
      return {
        fill: getComputedStyle(check).backgroundColor,
        offCentre: (drawn.top + drawn.bottom) / 2 - (top + bottom) / 2,
      }
    })()`)) as { fill: string; offCentre: number } | null
    if (!box) throw new Error('No unpicked box in the retention picker')
    if (box.fill !== 'rgb(255, 255, 255)' && box.fill !== 'oklch(1 0 0)') {
      throw new Error(`An unpicked box is filled ${box.fill}, not white`)
    }
    if (Math.abs(box.offCentre) > 0.5) {
      throw new Error(`An unpicked box sits ${box.offCentre}px off its row's centre`)
    }
  })
  await walk('state: the retention picker keeps its place as the picks change', async () => {
    const pickerTop = async () =>
      (await evaluate(
        "document.getElementById('comparison-picker-heading').getBoundingClientRect().top + scrollY",
      )) as number
    const landed = (picks: number) =>
      waitFor(
        `document.querySelectorAll('.comparison-legend li').length === ${picks} &&
        ${picks === 0 ? "!!document.querySelector('.comparison-chart-empty')?.textContent" : "!!document.querySelector('.comparison-chart svg')"} &&
        (getComputedStyle(document.getElementById('comparison-limit')).visibility === 'visible') === ${picks >= 5}`,
        `The retention comparison did not land ${picks} picks`,
      )
    const pickRow = (index: number) =>
      evaluate(
        `document.querySelectorAll('.comparison-videos [role="checkbox"][aria-checked="false"]')[${index}].click()`,
      )
    const clearInk = async () =>
      on(
        await control('button', 'Clear all picks'),
        'function () { return getComputedStyle(this).color }',
      )
    const twoPicks = await pickerTop()
    const tops: Record<string, number> = { 'two picks': twoPicks }
    const enabledInk = await clearInk()
    await click(await control('button', 'Clear all picks'))
    await landed(0)
    tops['no pick'] = await pickerTop()
    if ((await clearInk()) === enabledInk) {
      throw new Error('"Clear all picks" with no pick looks as it does with a pick')
    }
    await pickRow(0)
    await landed(1)
    tops['one pick'] = await pickerTop()
    for (const picks of [2, 3, 4, 5]) {
      await pickRow(0)
      await landed(picks)
    }
    tops['five picks'] = await pickerTop()
    const moved = Object.entries(tops).filter(([, top]) => Math.abs(top - twoPicks) > 0.5)
    if (moved.length > 0) {
      throw new Error(`The picker moves: ${JSON.stringify(tops)}`)
    }
  })
  await visit('/app/settings')
  // The banner's copy, apps/web/src/whats-new.ts's.
  const bannerLabel = 'New in Stillstats'
  const bannerLinkText = "See what's new"
  const bannerCloseLabel = 'Close this notice'
  // creator-analytics#580: the sample account predates the fixture releases and has no marker, so
  // the banner shows on each screen until "What's new" opens, whose open saves the marker in the
  // stub, and is gone after it.
  await walk('state: "What\'s new" banner shows', async () => {
    const banner = await controlOnceShown('region', bannerLabel)
    const inside = await on(
      banner,
      `function () {
        return [...this.querySelectorAll('a, button')].map(
          (each) => each.getAttribute('aria-label') ?? each.textContent,
        )
      }`,
    )
    if (JSON.stringify(inside) !== JSON.stringify([bannerLinkText, bannerCloseLabel])) {
      throw new Error(`The banner holds ${JSON.stringify(inside)}`)
    }
    await control('link', bannerLinkText)
    await control('button', bannerCloseLabel)
  })
  // creator-analytics#577: the fixture highlights' description HTML, under the page's policy.
  await visit('/app/whats-new')
  await walk('state: "What\'s new" lists the highlights', async () => {
    await control('heading', "What's new")
    await control('heading', 'Audience in the sidebar')
    const release = await control('link', 'Stillstats 2026.11.9')
    const href = await on(release, `function () { return this.getAttribute('href') }`)
    if (href !== '/releases/2026.11.9') {
      throw new Error(`The newest highlight's release link goes to ${String(href)}`)
    }
  })
  // creator-analytics#582: the feedback form, its radio group, text box and native fields, under
  // the page's policy. The form's strings, apps/web/src/feedback.ts's. The form shows neither the
  // screen it came from nor the stub's version (creator-analytics#586), which a send carries
  // unseen (creator-analytics#750).
  await visit('/app/feedback?screen=audience')
  await walk('state: the feedback form', async () => {
    await pageHeading('Send feedback')
    await control('radiogroup', 'What is it about?')
    await control('textbox', 'Your message')
    const { version } = (await evaluate(
      `fetch('/api/client-settings').then((response) => response.json())`,
    )) as { version: string | null }
    const formText = await evaluate(`document.querySelector('.feedback-form')?.textContent ?? null`)
    if (typeof formText !== 'string') throw new Error('The feedback form is not on the screen')
    if (version && formText.includes(version)) {
      throw new Error(`The feedback form shows the app version, ${version}`)
    }
    if (formText.includes('Audience')) {
      throw new Error('The feedback form shows the screen it came from, Audience')
    }
  })
  // creator-analytics#583: the admin feedback screen, with a script and an image payload in a
  // message's text and in its reply address, each shown as text under the page's policy. The
  // screen's heading, apps/web/src/admin-feedback.ts's.
  await visit('/app/admin/feedback')
  await walk('state: the admin feedback screen shows the payloads as text', async () => {
    await pageHeading('Feedback')
    await control('StaticText', scriptPayload)
    await control('StaticText', imagePayload)
    const added = await evaluate(
      `document.querySelectorAll('.admin-feedback script, .admin-feedback img').length`,
    )
    if (added !== 0)
      throw new Error(`The admin feedback screen holds ${String(added)} payload elements`)
  })
  await visitPage('/releases/')
  await walk('state: release index lists the releases', async () => {
    await pageHeading('Releases')
    await control('link', 'Stillstats 2026.11.9')
  })
  await visitPage('/releases/2026.11.9')
  await walk('state: release page shows its note', async () => {
    await pageHeading('Stillstats 2026.11.9')
    await control('heading', 'What changed')
  })
  // creator-analytics#793: the thumbnail preview tool page, under the tool page's own policy,
  // which adds blob: to img-src (ADR 0021), with the other pages' header, footer and session check.
  // Its first visit joins the routes the replay at the end walks signed in in every other mode.
  // The heading is the page's h1, approved word for word in creator-analytics#732.
  const toolPagePath = '/tools/thumbnail-preview'
  const toolPageHeading = 'Check your thumbnail at YouTube’s real sizes'
  await visitPage(toolPagePath)

  /**
   * Opens the tool page in `mode` and answers where, for the step's errors. The step puts light
   * mode at 1280px back when it ends.
   */
  async function toolPageIn(mode: (typeof walkModes)[number]): Promise<string> {
    const where = `${mode.colorScheme} mode at ${mode.phone ? '375px' : '1280px'}`
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
    })
    await send('Emulation.setDeviceMetricsOverride', {
      ...(mode.phone ? narrow : viewport),
      mobile: false,
    })
    await send('Page.navigate', { url: `${stub.origin}${toolPagePath}` })
    await waitFor(pageReadyCheck(toolPagePath), `In ${where}, the tool page did not load`)
    return where
  }

  const thumbnailFixture = fileURLToPath(new URL('./thumbnail-landscape.png', import.meta.url))

  /**
   * Loads the 1280 x 720 fixture into slot A as a pick in the file dialog does, through the file
   * input in the slot that holds slot A's "Choose a file", the first on the page.
   */
  async function loadIntoSlotA(where: string): Promise<void> {
    const choose = await control('button', 'Choose a file')
    const { result: input } = (await send('Runtime.callFunctionOn', {
      objectId: choose,
      functionDeclaration: `function () {
        return this.closest('[data-slot]')?.querySelector('input[type="file"]') ?? null
      }`,
    })) as { result: { objectId?: string } }
    if (!input.objectId) {
      throw new Error(`In ${where}, the first "Choose a file" has no file input in its slot`)
    }
    const slot = await on(
      input.objectId,
      `function () { return this.closest('[data-slot]').dataset.slot }`,
    )
    if (slot !== 'A')
      throw new Error(`In ${where}, the first "Choose a file" is slot ${String(slot)}'s`)
    await send('DOM.setFileInputFiles', { files: [thumbnailFixture], objectId: input.objectId })
  }

  /** A tile image's rendered width, whether it has decoded, and its source, once it has decoded. */
  async function tileOnceDecoded(
    image: string,
  ): Promise<{ width: number; decoded: boolean; src: string }> {
    const read = async () =>
      (await on(
        image,
        `function () {
          return {
            width: this.getBoundingClientRect().width,
            decoded: this.complete && this.naturalWidth > 0,
            src: this.currentSrc,
          }
        }`,
      )) as { width: number; decoded: boolean; src: string }
    for (let attempt = 0; attempt < 50; attempt++) {
      const tile = await read()
      if (tile.decoded) return tile
      await delay(100)
    }
    return read()
  }

  async function lightAtDesktop(): Promise<void> {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }],
    })
  }

  /**
   * Fails unless the tool page's sign-in band shows the session's answer (creator-analytics#798):
   * signed out, the "Sign in with Google" button and its agreement notice; signed in, the
   * "Open your dashboard" link to /app in the button's place and the notice hidden. Either control
   * stays inside the screen's width, which at 375px is the phone's.
   */
  async function signInBand(where: string, signedIn: boolean): Promise<void> {
    const band = (await evaluate(`(() => {
      const band = document.querySelector('.sign-in-band')
      if (!band) return null
      const button = band.querySelector('[data-sign-in]')
      const links = [...band.querySelectorAll('a.button[href="/app"]')]
      const dashboardLink = links.find(
        (link) => link.textContent.trim() === ${JSON.stringify(dashboardLinkText)},
      )
      const notice = band.querySelector('.notice')
      const box = (button ?? dashboardLink)?.getBoundingClientRect()
      return {
        button: button !== null,
        appLinks: links.length,
        dashboardLink: dashboardLink !== undefined,
        noticeShown: notice ? getComputedStyle(notice).visibility === 'visible' : null,
        left: box?.left ?? null,
        right: box?.right ?? null,
        width: document.documentElement.clientWidth,
      }
    })()`)) as {
      button: boolean
      appLinks: number
      dashboardLink: boolean
      noticeShown: boolean | null
      left: number | null
      right: number | null
      width: number
    } | null
    const state = signedIn ? 'Signed in' : 'Signed out'
    if (!band) throw new Error(`${state} in ${where}, the tool page has no sign-in band`)
    if (band.noticeShown === null) {
      throw new Error(`${state} in ${where}, the sign-in band has no agreement notice`)
    }
    if (signedIn) {
      if (band.button) throw new Error(`Signed in in ${where}, the sign-in band holds its button`)
      if (!band.dashboardLink) {
        throw new Error(`Signed in in ${where}, the sign-in band holds no "${dashboardLinkText}"`)
      }
      if (band.noticeShown) {
        throw new Error(`Signed in in ${where}, the sign-in band still shows its agreement notice`)
      }
    } else {
      if (!band.button) throw new Error(`Signed out in ${where}, the sign-in band has no button`)
      if (band.appLinks !== 0) {
        throw new Error(`Signed out in ${where}, the sign-in band holds a link to /app`)
      }
      if (!band.noticeShown) {
        throw new Error(`Signed out in ${where}, the sign-in band hides its agreement notice`)
      }
    }
    if (band.left === null || band.right === null || band.left < 0 || band.right > band.width) {
      throw new Error(
        `${state} in ${where}, the sign-in band's control runs from ${String(band.left)}px to ${String(band.right)}px of ${band.width}px`,
      )
    }
  }

  /** The h1's top in each mode signed in, which the signed-out step holds its own to. */
  const toolHeadingTopsSignedIn = new Map<string, number>()

  /**
   * Fails unless the tool page's back link shows the session's answer (creator-analytics#889):
   * signed in, "Back to your account" to /app; signed out, "Home" to /. Either way it is the page's
   * back link and it sits above the h1, and the h1's top is answered, so the two states can be held
   * to the same place: the swap moves nothing.
   */
  async function backLinkAboveHeading(where: string, signedIn: boolean): Promise<number> {
    const [name, href] = signedIn ? [accountBackLinkText, '/app'] : [homeBackLinkText, '/']
    const state = signedIn ? 'Signed in' : 'Signed out'
    const link = await control('link', name)
    const read = (await on(
      link,
      `function () {
        const heading = document.querySelector('main h1')
        return {
          backLink: this.matches('main [data-back-link]'),
          href: this.getAttribute('href'),
          bottom: this.getBoundingClientRect().bottom,
          headingTop: heading ? heading.getBoundingClientRect().top + window.scrollY : null,
          scrolled: window.scrollY,
        }
      }`,
    )) as {
      backLink: boolean
      href: string | null
      bottom: number
      headingTop: number | null
      scrolled: number
    }
    if (!read.backLink) throw new Error(`${state} in ${where}, "${name}" is not the back link`)
    if (read.href !== href) {
      throw new Error(`${state} in ${where}, "${name}" goes to ${String(read.href)}, not ${href}`)
    }
    if (read.headingTop === null) throw new Error(`${state} in ${where}, the page has no h1`)
    if (!(read.bottom + read.scrolled <= read.headingTop)) {
      throw new Error(
        `${state} in ${where}, "${name}" ends at ${read.bottom + read.scrolled}px, below the h1's top at ${read.headingTop}px`,
      )
    }
    return read.headingTop
  }

  await walk('state: the tool page signed in', async () => {
    try {
      for (const mode of walkModes) {
        const where = await toolPageIn(mode)
        await pageHeading(toolPageHeading)
        // The avatar, the band's link and the back link land in the same task, so the avatar marks
        // the answer.
        const avatar = await controlOnceShown('link', avatarLabelOf(sampleUser.email))
        const inPlace = await on(
          avatar,
          `function () { return this.parentElement?.matches('header [data-avatar-place]') === true }`,
        )
        if (inPlace !== true) {
          throw new Error(`In ${where}, the tool page's avatar is not in the header's place`)
        }
        await signInBand(where, true)
        toolHeadingTopsSignedIn.set(where, await backLinkAboveHeading(where, true))
      }
    } finally {
      await lightAtDesktop()
    }
  })
  // Signed out, the stub answers GET /api/me with a 401. In each mode the walk waits for the page
  // to ask, then for the fonts and two frames, as the page's session check does before it shows the
  // answer, so an empty place is the answer's, not a page that has not asked yet.
  const answerShown = `(async () => {
    await document.fonts.ready
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return true
  })()`
  await walk('state: the tool page signed out', async () => {
    stub.signedIn(false)
    try {
      for (const mode of walkModes) {
        const readsBefore = stub.sessionReads()
        const where = await toolPageIn(mode)
        for (let attempt = 0; stub.sessionReads() === readsBefore; attempt++) {
          if (attempt >= 50) throw new Error(`In ${where}, the tool page never asked GET /api/me`)
          await delay(100)
        }
        await waitFor(answerShown, `In ${where}, the tool page did not draw its session's answer`)
        await pageHeading(toolPageHeading)
        const avatars = await evaluate(
          `document.querySelectorAll('header [data-avatar-place] > *').length`,
        )
        if (avatars !== 0) {
          throw new Error(`Signed out in ${where}, the tool page's header holds an avatar`)
        }
        await signInBand(where, false)
        const headingTop = await backLinkAboveHeading(where, false)
        const signedInTop = toolHeadingTopsSignedIn.get(where)
        if (signedInTop === undefined) {
          throw new Error(`In ${where}, the signed-in step recorded no h1 top to compare with`)
        }
        if (!(Math.abs(headingTop - signedInTop) <= 0.5)) {
          throw new Error(
            `In ${where}, the h1's top is ${headingTop}px signed out and ${signedInTop}px signed in`,
          )
        }
      }
    } finally {
      stub.signedIn(true)
      await lightAtDesktop()
    }
  })
  // creator-analytics#889: on the tool page the header and the main column drop the 68rem measure
  // and keep 2rem at each side from 48rem up and 1rem below, so at 1280px and at 375px the tool
  // runs from that spacing to the window's width less it, the header spans the window, and the
  // wordmark lines up with the tool's left edge. The back link sits 1.5rem under the header, and the
  // page never scrolls sideways. The homepage keeps its 68rem measure, centred, at 1280px.
  await walk(
    "state: the tool page takes the window's width, and the homepage keeps its measure",
    async () => {
      const near = (value: number, target: number, within: number) =>
        Math.abs(value - target) <= within
      try {
        for (const phone of [false, true]) {
          const where = await toolPageIn({ colorScheme: 'light', phone })
          await pageHeading(toolPageHeading)
          const box = (await evaluate(`(() => {
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
            const edges = (selector) => {
              const element = document.querySelector(selector)
              if (!element) return null
              const { left, right, top, bottom } = element.getBoundingClientRect()
              return { left, right, top, bottom }
            }
            return {
              rem,
              width: document.documentElement.clientWidth,
              scrollWidth: document.documentElement.scrollWidth,
              tool: edges('#thumbnail-tool'),
              header: edges('body > header'),
              wordmark: edges('body > header a.wordmark'),
              back: edges('.tool-back'),
            }
          })()`)) as {
            rem: number
            width: number
            scrollWidth: number
            tool: Record<'left' | 'right' | 'top' | 'bottom', number> | null
            header: Record<'left' | 'right' | 'top' | 'bottom', number> | null
            wordmark: Record<'left' | 'right' | 'top' | 'bottom', number> | null
            back: Record<'left' | 'right' | 'top' | 'bottom', number> | null
          }
          const { rem, width, tool, header, wordmark, back } = box
          if (!tool || !header || !wordmark || !back) {
            throw new Error(`In ${where}, the tool page is missing a part: ${JSON.stringify(box)}`)
          }
          const side = width >= 48 * rem ? 2 * rem : rem
          const faults = [
            !near(tool.left, side, 0.5) && `the tool's left is ${tool.left}px, not ${side}px`,
            !near(tool.right, width - side, 0.5) &&
              `the tool's right is ${tool.right}px, not ${width - side}px`,
            !(near(header.left, 0, 0.5) && near(header.right, width, 0.5)) &&
              `the header runs from ${header.left}px to ${header.right}px, not 0 to ${width}px`,
            !near(wordmark.left, side, 0.5) &&
              `the wordmark's left is ${wordmark.left}px, not ${side}px`,
            !near(back.top - header.bottom, 1.5 * rem, 1) &&
              `the back link sits ${back.top - header.bottom}px under the header, not ${1.5 * rem}px`,
            box.scrollWidth > width && `the page scrolls sideways to ${box.scrollWidth}px`,
          ].filter((fault) => fault !== false)
          if (faults.length > 0) throw new Error(`In ${where}, ${faults.join('; ')}`)
        }

        await lightAtDesktop()
        await send('Page.navigate', { url: `${stub.origin}/` })
        await waitFor(pageReadyCheck('/'), 'The homepage did not load')
        const home = (await evaluate(`(() => {
          const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
          const edges = (selector) => {
            const element = document.querySelector(selector)
            if (!element) return null
            const { left, width } = element.getBoundingClientRect()
            return { left, width }
          }
          return {
            rem,
            width: document.documentElement.clientWidth,
            main: edges('body > main'),
            header: edges('body > header'),
          }
        })()`)) as {
          rem: number
          width: number
          main: { left: number; width: number } | null
          header: { left: number; width: number } | null
        }
        const measure = 68 * home.rem
        for (const [name, part] of [
          ['main column', home.main],
          ['header', home.header],
        ] as const) {
          if (
            !part ||
            !near(part.width, measure, 0.5) ||
            !near(part.left, (home.width - measure) / 2, 0.5)
          ) {
            throw new Error(
              `At 1280px, the homepage's ${name} is ${JSON.stringify(part)} in ${home.width}px, not ${measure}px wide and centred`,
            )
          }
        }
      } finally {
        await lightAtDesktop()
      }
    },
  )
  // creator-analytics#888: the header's navigation on the tool page, signed in so the avatar shows.
  // At 1280px the wordmark, the two links, the Extensions button and the avatar share one vertical
  // centre; a real press opens the Extensions menu with both store links and a press outside
  // closes it; Enter on the focused button opens it and Escape closes it with focus back on the
  // button. At 375px the links and the Extensions button are off the accessibility tree and the
  // Menu button opens a panel with the four links, which Escape closes with focus back on the
  // button. It never presses a new-tab link, which would open a page off the stub.
  await walk("state: the header's navigation, its Extensions menu and its Menu panel", async () => {
    const midRollManager = 'Mid-Roll Manager (opens in a new tab)'
    const storeLinks = [
      'Stillstats for Chrome (opens in a new tab)',
      'Stillstats for Firefox (opens in a new tab)',
    ]
    /** Fails when a control with this role and name is on the accessibility tree. */
    const absent = async (role: string, name: string, when: string) => {
      const found = await control(role, name).then(
        () => true,
        () => false,
      )
      if (found) throw new Error(`${when}, the ${role} "${name}" is on the accessibility tree`)
    }
    const expandedOf = async (button: string) =>
      on(button, `function () { return this.getAttribute('aria-expanded') }`)
    const centreYOf = async (objectId: string) =>
      (await on(
        objectId,
        `function () {
          const box = this.getBoundingClientRect()
          return box.top + box.height / 2
        }`,
      )) as number
    try {
      const where = await toolPageIn(walkModes[0])
      await control('navigation', 'Site')
      const avatar = await controlOnceShown('link', avatarLabelOf(sampleUser.email))
      const wordmark = await control('link', 'stillstats')
      const toolLink = await control('link', 'Thumbnail preview')
      const current = await on(toolLink, `function () { return this.getAttribute('aria-current') }`)
      if (current !== 'page') {
        throw new Error(`In ${where}, "Thumbnail preview" carries aria-current ${String(current)}`)
      }
      const inHeader = await on(
        toolLink,
        `function () { return this.closest('nav')?.parentElement?.tagName === 'HEADER' }`,
      )
      if (inHeader !== true)
        throw new Error(`In ${where}, the first "Thumbnail preview" is not the header's`)
      const extensions = await control('button', 'Extensions')
      const items = {
        'the wordmark': wordmark,
        '"Thumbnail preview"': toolLink,
        '"Mid-Roll Manager"': await control('link', midRollManager),
        '"Extensions"': extensions,
        'the avatar': avatar,
      }
      const centres: Record<string, number> = {}
      for (const [name, objectId] of Object.entries(items))
        centres[name] = await centreYOf(objectId)
      const wordmarkCentre = centres['the wordmark'] ?? Number.NaN
      const offCentre = Object.entries(centres).filter(
        ([, centre]) => !(Math.abs(centre - wordmarkCentre) <= 0.5),
      )
      if (offCentre.length > 0) {
        throw new Error(
          `In ${where}, the header's items do not share the wordmark's vertical centre: ${JSON.stringify(centres)}`,
        )
      }
      await absent('button', 'Menu', `In ${where}`)

      // By mouse: a real press on the button opens it, and a press on the page outside closes it.
      const { x, y } = (await on(
        extensions,
        `function () {
          const box = this.getBoundingClientRect()
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
        }`,
      )) as { x: number; y: number }
      await pressAt(x, y)
      if ((await expandedOf(extensions)) !== 'true') {
        throw new Error(`In ${where}, a press on "Extensions" did not open its menu`)
      }
      for (const name of storeLinks) await controlOnceShown('link', name)
      await pressAt(8, 600)
      if ((await expandedOf(extensions)) !== 'false') {
        throw new Error(`In ${where}, a press outside did not close the Extensions menu`)
      }
      for (const name of storeLinks) await absent('link', name, `In ${where} with the menu closed`)

      // By keyboard: Enter on the focused button opens it, Tab moves into it, and Escape from its
      // link closes it with focus back on the button.
      await on(extensions, 'function () { this.focus() }')
      await pressKey('Enter', 13, { text: '\r' })
      if ((await expandedOf(extensions)) !== 'true') {
        throw new Error(`In ${where}, Enter on "Extensions" did not open its menu`)
      }
      for (const name of storeLinks) await controlOnceShown('link', name)
      await pressKey('Tab', 9)
      const inExtensions = await focusedRoleAndName()
      if (inExtensions !== `link ${storeLinks[0]}`) {
        throw new Error(
          `In ${where}, Tab from "Extensions" put focus on ${inExtensions}, not its first link`,
        )
      }
      await pressKey('Escape', 27)
      if ((await expandedOf(extensions)) !== 'false') {
        throw new Error(`In ${where}, Escape did not close the Extensions menu`)
      }
      const afterEscape = await focusedRoleAndName()
      if (afterEscape !== 'button Extensions') {
        throw new Error(
          `In ${where}, Escape left focus on ${afterEscape}, not the Extensions button`,
        )
      }

      // At 375px the links fold into the Menu button, whose panel holds the four links.
      await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
      const atPhone = 'At 375px'
      await absent('button', 'Extensions', atPhone)
      await absent('link', midRollManager, atPhone)
      const menu = await controlOnceShown('button', 'Menu')
      const panelId = String(
        await on(menu, `function () { return this.getAttribute('aria-controls') }`),
      )
      await on(menu, 'function () { this.focus() }')
      await pressKey('Enter', 13, { text: '\r' })
      if ((await expandedOf(menu)) !== 'true') {
        throw new Error(`${atPhone}, Enter on "Menu" did not open its panel`)
      }
      for (const name of ['Thumbnail preview', midRollManager, ...storeLinks]) {
        const link = await controlOnceShown('link', name)
        const place = (await on(
          link,
          `function () {
            const box = this.getBoundingClientRect()
            const panel = document.getElementById(${JSON.stringify(panelId)})
            return {
              inPanel: panel !== null && panel.contains(this),
              left: box.left,
              right: box.right,
              width: document.documentElement.clientWidth,
            }
          }`,
        )) as { inPanel: boolean; left: number; right: number; width: number }
        if (!place.inPanel || place.left < 0 || place.right > place.width) {
          throw new Error(
            `${atPhone}, the Menu panel's "${name}" sits so: ${JSON.stringify(place)}`,
          )
        }
      }
      await pressKey('Tab', 9)
      const inPanel = await focusedRoleAndName()
      if (inPanel !== 'link Thumbnail preview') {
        throw new Error(`${atPhone}, Tab from "Menu" put focus on ${inPanel}, not its first link`)
      }
      await pressKey('Escape', 27)
      if ((await expandedOf(menu)) !== 'false') {
        throw new Error(`${atPhone}, Escape did not close the Menu panel`)
      }
      const afterMenuEscape = await focusedRoleAndName()
      if (afterMenuEscape !== 'button Menu') {
        throw new Error(`${atPhone}, Escape left focus on ${afterMenuEscape}, not the Menu button`)
      }
    } finally {
      await lightAtDesktop()
    }
  })
  // creator-analytics#794: in each mode the tool loads the fixture into slot A through its file
  // input, and every landscape tile draws it, decoded from a blob: URL, at the size table's width:
  // at 1280px with no page zoom, the width a creator at 100% zoom sees, and at 375px too, since a
  // tile never scales. The page never scrolls sideways, and the title field's text takes the
  // page's ink, which differs between light and dark mode, so the tool's chrome follows the mode.
  await walk('state: the tool page shows a loaded thumbnail at each landscape size', async () => {
    const titleInk: Partial<Record<WalkMode['colorScheme'], string>> = {}
    try {
      for (const mode of walkModes) {
        const where = await toolPageIn(mode)
        const title = await controlOnceShown('textbox', 'Title A')
        await loadIntoSlotA(where)
        for (const { width } of LANDSCAPE_TILES) {
          const name = `Thumbnail A at ${width}px`
          const image = await controlOnceShown('image', name)
          const tile = await tileOnceDecoded(image)
          if (Math.abs(tile.width - width) > 0.5) {
            throw new Error(`In ${where}, "${name}" draws ${tile.width}px wide`)
          }
          if (!tile.decoded || !tile.src.startsWith('blob:')) {
            throw new Error(
              `In ${where}, "${name}" shows ${tile.src || 'nothing'}, not a decoded blob:`,
            )
          }
        }
        const page = (await evaluate(`({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          bodyInk: getComputedStyle(document.body).color,
        })`)) as { scrollWidth: number; clientWidth: number; bodyInk: string }
        if (page.scrollWidth > page.clientWidth) {
          throw new Error(
            `In ${where}, the tool page scrolls sideways: ${page.scrollWidth}px in ${page.clientWidth}px`,
          )
        }
        const ink = (await on(
          title,
          'function () { return getComputedStyle(this).color }',
        )) as string
        if (ink !== page.bodyInk) {
          throw new Error(
            `In ${where}, "Title A" writes ${ink}, not the page's ink ${page.bodyInk}`,
          )
        }
        titleInk[mode.colorScheme] = ink
      }
      if (titleInk.light === titleInk.dark) {
        throw new Error(`"Title A" writes ${String(titleInk.light)} in light and dark mode alike`)
      }
    } finally {
      await lightAtDesktop()
    }
  })

  /** Whether the toolbar's option with this name is pressed, as `aria-pressed` says. */
  async function optionPressed(name: string): Promise<boolean> {
    const option = await control('button', name)
    return (await on(option, `function () { return this.getAttribute('aria-pressed') }`)) === 'true'
  }

  /** The widths a landscape tile has and no Shorts tile has, so a Shorts rail never shows them. */
  const landscapeOnlyWidths = LANDSCAPE_TILES.map(({ width }) => width).filter(
    (width) => !SHORTS_TILES.some((shorts) => shorts.width === width),
  )

  /**
   * Fails unless the Shorts reference's two crop bands darken the cover with `--yt-scrim` at 0.75
   * opacity (effective 45% black) and draw a 1px dashed `--yt-overlay-fg` edge so both the wash
   * and the dashed edge stay visible across light mode, dark mode and both focus stages
   * (stillstats#727).
   */
  async function shortsCropBandsDarkenCover(where: string, context: string): Promise<void> {
    const bands = (await evaluate(`(() => {
      const read = (selector, edge) => {
        const element = document.querySelector(selector)
        if (!element) return null
        const style = getComputedStyle(element)
        return {
          height: element.getBoundingClientRect().height,
          background: style.backgroundColor,
          opacity: style.opacity,
          borderStyle: style[\`border\${edge}Style\`],
          borderWidth: style[\`border\${edge}Width\`],
          borderColor: style[\`border\${edge}Color\`],
        }
      }
      return {
        top: read('.t-cropband--top', 'Bottom'),
        bottom: read('.t-cropband--btm', 'Top'),
      }
    })()`)) as Record<
      'top' | 'bottom',
      {
        height: number
        background: string
        opacity: string
        borderStyle: string
        borderWidth: string
        borderColor: string
      } | null
    >
    for (const [side, band] of [
      ['top', bands.top],
      ['bottom', bands.bottom],
    ] as const) {
      if (!band || !(band.height > 0)) {
        throw new Error(
          `In ${where} (${context}), the ${side} Shorts crop band is missing or empty`,
        )
      }
      if (band.background !== 'rgba(0, 0, 0, 0.6)' || Number(band.opacity) !== 0.75) {
        throw new Error(
          `In ${where} (${context}), the ${side} crop band paints ${band.background} at opacity ${band.opacity}, not rgba(0, 0, 0, 0.6) at 0.75`,
        )
      }
      if (
        band.borderStyle !== 'dashed' ||
        band.borderWidth !== '1px' ||
        band.borderColor !== 'rgb(255, 255, 255)'
      ) {
        throw new Error(
          `In ${where} (${context}), the ${side} crop band edge is ${band.borderWidth} ${band.borderStyle} ${band.borderColor}, not 1px dashed rgb(255, 255, 255)`,
        )
      }
    }
  }

  // creator-analytics#795: in each mode the tool takes a press on "Shorts" before any image, then
  // the 1280 x 720 landscape fixture, which the press keeps in Shorts mode. Every Shorts tile
  // draws it, decoded from a blob: URL, at the size table's width and within the 1px the table
  // gives its rounded height, so each tile has its Shorts proportions, and no landscape-only size
  // shows. Slot A's mismatch notice says it is a landscape image with a "Switch to Landscape"
  // button, every Shorts tile's head carries the "Cropped" marker, and the button switches back,
  // which clears the notice.
  await walk(
    'state: the tool page in Shorts mode, with a landscape thumbnail cropped',
    async () => {
      try {
        for (const mode of walkModes) {
          const where = await toolPageIn(mode)
          await controlOnceShown('textbox', 'Title A')
          await click(await control('button', 'Shorts'))
          if (!(await optionPressed('Shorts')) || (await optionPressed('Landscape'))) {
            throw new Error(`In ${where}, a press on "Shorts" on the empty tool left it unpressed`)
          }
          await loadIntoSlotA(where)
          for (const { width, height } of SHORTS_TILES) {
            const name = `Thumbnail A at ${width}px`
            const image = await controlOnceShown('image', name)
            const tile = await tileOnceDecoded(image)
            if (!tile.decoded || !tile.src.startsWith('blob:')) {
              throw new Error(
                `In ${where}, "${name}" shows ${tile.src || 'nothing'}, not a decoded blob:`,
              )
            }
            const drawn = (await on(
              image,
              `function () {
              const box = this.getBoundingClientRect()
              const head = this.closest('.t-tile')?.querySelector('.t-tile__head')
              return { width: box.width, height: box.height, head: head?.textContent ?? '' }
            }`,
            )) as { width: number; height: number; head: string }
            if (Math.abs(drawn.width - width) > 0.5 || Math.abs(drawn.height - height) > 1) {
              throw new Error(
                `In ${where}, "${name}" draws ${drawn.width} x ${drawn.height}, not ${width} x ${height}`,
              )
            }
            if (!drawn.head.includes('Cropped')) {
              throw new Error(`In ${where}, "${name}" has no "Cropped" marker: ${drawn.head}`)
            }
          }
          for (const width of landscapeOnlyWidths) {
            const shown = await evaluate(
              `document.querySelector('img[alt="Thumbnail A at ${width}px"]') !== null`,
            )
            if (shown) throw new Error(`In ${where}, Shorts mode still shows the ${width}px tile`)
          }
          await shortsCropBandsDarkenCover(where, 'page')
          await click(await control('button', 'Focus mode'))
          await waitFor(
            `document.querySelector('.t-toolroot.t-focus') !== null`,
            `In ${where}, Focus mode did not open in Shorts mode`,
            50,
          )
          const otherSurface = mode.colorScheme === 'light' ? 'dark' : 'light'
          await shortsCropBandsDarkenCover(where, `${mode.colorScheme} focus stage`)
          await click(await control('button', otherSurface === 'light' ? 'Light' : 'Dark'))
          await waitFor(
            `document.querySelector('.t-focus--${otherSurface}') !== null`,
            `In ${where}, Focus mode did not switch to the ${otherSurface} stage in Shorts mode`,
            50,
          )
          await shortsCropBandsDarkenCover(where, `${otherSurface} focus stage`)
          await click(await control('button', 'Exit focus mode'))
          await waitFor(
            `document.querySelector('.t-focus') === null`,
            `In ${where}, Exit focus mode did not close focus mode in Shorts mode`,
            50,
          )
          const notice = (await evaluate(`(() => {
          const notice = document.querySelector('[data-mismatch="A"]')
          return notice ? notice.textContent : null
        })()`)) as string | null
          if (notice === null || !notice.includes('A is a landscape image.')) {
            throw new Error(`In ${where}, slot A's mismatch notice reads ${String(notice)}`)
          }
          const switchBack = await control('button', 'Switch to Landscape')
          const inNotice = await on(
            switchBack,
            `function () { return this.closest('[data-mismatch="A"]') !== null }`,
          )
          if (inNotice !== true) {
            throw new Error(`In ${where}, "Switch to Landscape" is not in slot A's mismatch notice`)
          }
          await click(switchBack)
          await waitFor(
            `document.querySelector('[data-mismatch="A"]') === null`,
            `In ${where}, "Switch to Landscape" left slot A's mismatch notice shown`,
            50,
          )
          if (!(await optionPressed('Landscape')) || (await optionPressed('Shorts'))) {
            throw new Error(`In ${where}, "Switch to Landscape" left "Landscape" unpressed`)
          }
        }
      } finally {
        await lightAtDesktop()
      }
    },
  )

  /**
   * Each conversion's weights and the filter an image computes under it. Luminance is CSS
   * `grayscale(1)`, whose matrix the Filter Effects spec gives as Rec. 709's luma weights.
   */
  const conversions = [
    { name: 'Red filter', filter: 'url("#conv-red")', weights: RED_FILTER_WEIGHTS },
    { name: 'Blue filter', filter: 'url("#conv-blue")', weights: BLUE_FILTER_WEIGHTS },
    { name: 'Luminance', filter: 'grayscale(1)', weights: [0.2126, 0.7152, 0.0722] },
  ] as const satisfies readonly { name: string; filter: string; weights: GrayscaleWeights }[]
  /** A pixel of the fixture's red band, outside its centre block: (170, 60, 60). */
  const redBandPixel = { x: 900, y: 360 }

  /**
   * Fails unless every image of slot A's candidate in the tool, each landscape tile, the scaled
   * reference and the chip, computes `filter` as `expected`.
   */
  async function slotAImagesFilter(where: string, expected: string): Promise<void> {
    const images = (await evaluate(`[...document.querySelectorAll('.t-toolroot img')]
      .filter((image) => image.alt.startsWith('Thumbnail A'))
      .map((image) => ({ alt: image.alt, filter: getComputedStyle(image).filter }))`)) as {
      alt: string
      filter: string
    }[]
    const wanted = [
      'Thumbnail A',
      'Thumbnail A at full size',
      ...LANDSCAPE_TILES.map(({ width }) => `Thumbnail A at ${width}px`),
    ]
    const missing = wanted.filter((alt) => !images.some((image) => image.alt === alt))
    if (missing.length > 0) throw new Error(`In ${where}, the tool shows no ${missing.join(', ')}`)
    const off = images.filter((image) => image.filter !== expected)
    if (off.length > 0) {
      throw new Error(
        `In ${where}, ${off.map(({ alt, filter }) => `"${alt}" computes ${filter}`).join('; ')}, not ${expected}`,
      )
    }
  }

  /** Whether the Conversion control and the conversion hint show, read from the DOM. */
  const conversionShown = async () =>
    (await evaluate(`(() => {
      const group = [...document.querySelectorAll('[role="group"]')].some(
        (group) =>
          document.getElementById(group.getAttribute('aria-labelledby'))?.textContent === 'Conversion',
      )
      const hint = [...document.querySelectorAll('.t-hint')].some((hint) =>
        hint.textContent.startsWith('Start with luminance.'),
      )
      return { group, hint }
    })()`)) as { group: boolean; hint: boolean }

  // creator-analytics#796: in each mode, with the fixture in slot A, "Grayscale" grays every tile,
  // the scaled reference and the chip, and shows the Conversion control and its hint. Each
  // conversion's press leaves it the one pressed and gives every image its filter, and a pixel of
  // the fixture's red band, drawn through the first tile's own computed filter, comes out the gray
  // the conversion's weights give it: a filter id that does not resolve, a malformed matrix or a
  // lost `color-interpolation-filters` draws another colour. "Color" takes it all back, and the
  // page never scrolls sideways with the Conversion control wrapped at 375px.
  await walk(
    'state: the tool page grays every tile through each of the three conversions',
    async () => {
      try {
        for (const mode of walkModes) {
          const where = await toolPageIn(mode)
          await controlOnceShown('textbox', 'Title A')
          await loadIntoSlotA(where)
          const first = await controlOnceShown(
            'image',
            `Thumbnail A at ${LANDSCAPE_TILES[0]?.width}px`,
          )
          const tile = await tileOnceDecoded(first)
          if (!tile.decoded) throw new Error(`In ${where}, slot A's first tile never decoded`)

          if (await optionPressed('Grayscale')) {
            throw new Error(`In ${where}, "Grayscale" is pressed on a fresh load`)
          }
          const before = await conversionShown()
          if (before.group || before.hint) {
            throw new Error(`In ${where}, Color shows the Conversion control or its hint`)
          }
          await slotAImagesFilter(where, 'none')

          await click(await control('button', 'Grayscale'))
          if (!(await optionPressed('Grayscale'))) {
            throw new Error(`In ${where}, a press on "Grayscale" left it unpressed`)
          }
          await controlOnceShown('group', 'Conversion')
          if (!(await optionPressed('Luminance'))) {
            throw new Error(`In ${where}, Grayscale opens on a conversion other than "Luminance"`)
          }
          if (!(await conversionShown()).hint) {
            throw new Error(`In ${where}, Grayscale shows no conversion hint`)
          }
          await slotAImagesFilter(where, 'grayscale(1)')
          const page = (await evaluate(`({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          })`)) as { scrollWidth: number; clientWidth: number }
          if (page.scrollWidth > page.clientWidth) {
            throw new Error(
              `In ${where}, the Conversion control scrolls the page sideways: ${page.scrollWidth}px in ${page.clientWidth}px`,
            )
          }

          for (const conversion of conversions) {
            await click(await control('button', conversion.name))
            const pressed = []
            for (const { name } of conversions) if (await optionPressed(name)) pressed.push(name)
            if (pressed.join() !== conversion.name) {
              throw new Error(
                `In ${where}, after "${conversion.name}" the pressed conversions are ${pressed.join(', ') || 'none'}`,
              )
            }
            await slotAImagesFilter(where, conversion.filter)
            const drawn = (await on(
              first,
              `function () {
                const read = (filter) => {
                  const canvas = document.createElement('canvas')
                  canvas.width = this.naturalWidth
                  canvas.height = this.naturalHeight
                  document.body.append(canvas)
                  const context = canvas.getContext('2d')
                  context.filter = filter
                  context.drawImage(this, 0, 0)
                  const pixel = [...context.getImageData(${redBandPixel.x}, ${redBandPixel.y}, 1, 1).data]
                  canvas.remove()
                  return pixel.slice(0, 3)
                }
                return { plain: read('none'), converted: read(getComputedStyle(this).filter) }
              }`,
            )) as { plain: number[]; converted: number[] }
            const [r = 0, g = 0, b = 0] = drawn.plain
            const [wr, wg, wb] = conversion.weights
            const gray = 255 * Math.min(1, Math.max(0, (r * wr + g * wg + b * wb) / 255))
            const spread = Math.max(...drawn.converted) - Math.min(...drawn.converted)
            if (spread > 1 || drawn.converted.some((channel) => Math.abs(channel - gray) > 3)) {
              throw new Error(
                `In ${where}, "${conversion.name}" draws (${drawn.plain.join(', ')}) as (${drawn.converted.join(', ')}), not a gray of ${gray.toFixed(1)}`,
              )
            }
          }

          await click(await control('button', 'Color'))
          await slotAImagesFilter(where, 'none')
          const after = await conversionShown()
          if (after.group || after.hint) {
            throw new Error(`In ${where}, "Color" left the Conversion control or its hint shown`)
          }
        }
      } finally {
        await lightAtDesktop()
      }
    },
  )

  /** The seven parts of the tool page that focus mode hides, each by the selector that finds it. */
  const pageAroundTheTool = [
    'body > header',
    'body > footer',
    '.tool-back',
    '.tool-page > h1',
    '.tool-privacy',
    '.tool-prose',
    '.sign-in-band',
  ]

  /** Each part of the page around the tool, whether it is `inert` and whether it is drawn. */
  const pageAroundTheToolState = async () =>
    (await evaluate(`${JSON.stringify(pageAroundTheTool)}.map((selector) => {
      const element = document.querySelector(selector)
      return {
        selector,
        found: element !== null,
        inert: element?.inert ?? false,
        hidden: element ? getComputedStyle(element).display === 'none' : false,
      }
    })`)) as { selector: string; found: boolean; inert: boolean; hidden: boolean }[]

  /** Scrolls the element into the window and answers its centre there, for a real press. */
  async function centreInView(objectId: string): Promise<{ x: number; y: number }> {
    return (await on(
      objectId,
      `function () {
        this.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = this.getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      }`,
    )) as { x: number; y: number }
  }

  /**
   * Presses the option named `name` in the group named `group`, and answers its `aria-pressed`
   * once the tool has drawn the press.
   */
  async function pressInGroup(group: string, name: string): Promise<string | null> {
    const option = `[...this.querySelectorAll('button')].find(
      (button) => button.textContent === ${JSON.stringify(name)},
    )`
    const groupId = await control('group', group)
    const found = await on(
      groupId,
      `function () {
        const option = ${option}
        option?.click()
        return option !== undefined
      }`,
    )
    if (!found) return 'missing'
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve(true)))')
    return (await on(
      groupId,
      `function () { return ${option}?.getAttribute('aria-pressed') ?? null }`,
    )) as string | null
  }

  /**
   * Fails unless each landscape tile of slot A that has a duration badge carries one `.t-badge` on
   * its image's bottom right corner at the size table's offset, with the badge's text, height and
   * Roboto, and the tile without one carries none. The badge is `aria-hidden`, so it is read from
   * the image's card, not the accessibility tree.
   */
  async function durationBadgesOnTheTiles(where: string, titled: string): Promise<void> {
    for (const size of LANDSCAPE_TILES) {
      const name = `Thumbnail A at ${size.width}px`
      const drawn = (await on(
        await control('image', name),
        `function () {
          const image = this.getBoundingClientRect()
          const badges = [...(this.closest('figure')?.querySelectorAll('.t-badge') ?? [])]
          const badge = badges[0]
          const box = badge?.getBoundingClientRect()
          return {
            count: badges.length,
            imageRight: image.right,
            imageBottom: image.bottom,
            text: badge?.textContent ?? null,
            height: box?.height ?? null,
            right: box?.right ?? null,
            bottom: box?.bottom ?? null,
            font: badge ? getComputedStyle(badge).fontFamily : null,
          }
        }`,
      )) as {
        count: number
        imageRight: number
        imageBottom: number
        text: string | null
        height: number | null
        right: number | null
        bottom: number | null
        font: string | null
      }
      const offset = size.durationBadge
      if (!offset) {
        if (drawn.count !== 0) throw new Error(`In ${where}, ${titled}, "${name}" has a badge`)
        continue
      }
      if (drawn.count !== 1) {
        throw new Error(`In ${where}, ${titled}, "${name}" has ${drawn.count} duration badges`)
      }
      const off = (value: number | null, wanted: number) =>
        value === null || Math.abs(value - wanted) > 0.5
      if (drawn.text !== DURATION_BADGE_TEXT || off(drawn.height, DURATION_BADGE.heightPx)) {
        throw new Error(
          `In ${where}, ${titled}, "${name}"'s badge reads ${String(drawn.text)} at ${String(drawn.height)}px tall`,
        )
      }
      if (
        off(drawn.right, drawn.imageRight - offset.rightPx) ||
        off(drawn.bottom, drawn.imageBottom - offset.bottomPx)
      ) {
        throw new Error(
          `In ${where}, ${titled}, "${name}"'s badge ends at ${String(drawn.right)}, ${String(drawn.bottom)}, not ${offset.rightPx}px and ${offset.bottomPx}px inside the image's ${drawn.imageRight}, ${drawn.imageBottom}`,
        )
      }
      if (!drawn.font?.replace(/^["']/, '').startsWith('Roboto')) {
        throw new Error(`In ${where}, ${titled}, "${name}"'s badge is set in ${String(drawn.font)}`)
      }
    }
  }

  async function belowTitlesStartAtTheirIndent(where: string): Promise<void> {
    for (const size of LANDSCAPE_TILES.filter(({ title }) => title.placement === 'below')) {
      const name = `Thumbnail A at ${size.width}px`
      const inset = (await on(
        await control('image', name),
        `function () {
          const title = this.closest('figure')?.querySelector('figcaption')
          return title ? title.getBoundingClientRect().left - this.getBoundingClientRect().left : null
        }`,
      )) as number | null
      const wanted = size.title.insetLeftPx ?? 0
      if (inset === null || Math.abs(inset - wanted) > 0.5) {
        throw new Error(
          `In ${where}, "${name}"'s title starts ${String(inset)}px from its image's left edge, not ${wanted}px`,
        )
      }
    }
  }

  /** The tile whose card holds each `.t-newbadge`, and the badge against its image's top left. */
  const newBadgesShown = async () =>
    (await evaluate(`[...document.querySelectorAll('.t-newbadge')].map((badge) => {
      const image = badge.closest('figure')?.querySelector('img')
      const box = badge.getBoundingClientRect()
      const imageBox = image?.getBoundingClientRect()
      return {
        tile: image?.alt ?? null,
        text: badge.textContent,
        left: box.left - (imageBox?.left ?? 0),
        top: box.top - (imageBox?.top ?? 0),
      }
    })`)) as { tile: string | null; text: string; left: number; top: number }[]

  const newBadgeTile = LANDSCAPE_TILES.find((size) => size.newBadge)

  /** Fails unless the one "New" badge on the page sits on the tile the size table gives it. */
  async function newBadgeOnItsTile(where: string): Promise<void> {
    const shown = await newBadgesShown()
    const offset = newBadgeTile?.newBadge
    const [badge] = shown
    if (
      !offset ||
      shown.length !== 1 ||
      !badge ||
      badge.tile !== `Thumbnail A at ${newBadgeTile.width}px` ||
      badge.text !== NEW_BADGE.text ||
      Math.abs(badge.left - offset.leftPx) > 0.5 ||
      Math.abs(badge.top - offset.topPx) > 0.5
    ) {
      throw new Error(`In ${where}, the "New" badges shown are ${JSON.stringify(shown)}`)
    }
  }

  /** The tool root's focus mode classes, its computed background and its box in the window. */
  const toolRootState = async () =>
    (await evaluate(`(() => {
      const root = document.querySelector('.t-toolroot')
      const box = root.getBoundingClientRect()
      return {
        focus: root.classList.contains('t-focus'),
        light: root.classList.contains('t-focus--light'),
        dark: root.classList.contains('t-focus--dark'),
        background: getComputedStyle(root).backgroundColor,
        top: box.top,
        left: box.left,
        width: box.width,
        height: box.height,
        clientWidth: document.documentElement.clientWidth,
        clientHeight: document.documentElement.clientHeight,
        scrollWidth: document.documentElement.scrollWidth,
        scrollY: window.scrollY,
        rootFocused: document.activeElement === root,
      }
    })()`)) as {
      focus: boolean
      light: boolean
      dark: boolean
      background: string
      top: number
      left: number
      width: number
      height: number
      clientWidth: number
      clientHeight: number
      scrollWidth: number
      scrollY: number
      rootFocused: boolean
    }

  /** The two `--yt-surface` values of youtube.css, as a computed background reads them. */
  const stageBackground = { light: 'rgb(255, 255, 255)', dark: 'rgb(15, 15, 15)' } as const

  /** The `--yt-raised` and `--yt-fg` values of youtube.css, as a title field on each stage reads them. */
  const stageTitleField = {
    light: { background: 'rgb(255, 255, 255)', ink: 'rgb(15, 15, 15)' },
    dark: { background: 'rgb(33, 33, 33)', ink: 'rgb(241, 241, 241)' },
  } as const

  /** The two `--yt-link` values of youtube.css, as `--accent` reads them on the stage. */
  const stageAccent = { light: '#065fd4', dark: '#3ea6ff' } as const

  async function accentOnTheStage(where: string, surface: 'light' | 'dark'): Promise<void> {
    const accent = (await evaluate(
      `getComputedStyle(document.querySelector('.t-toolroot')).getPropertyValue('--accent').trim()`,
    )) as string
    if (accent !== stageAccent[surface]) {
      throw new Error(
        `In ${where}, on the ${surface} stage the accent is ${accent}, not ${stageAccent[surface]}`,
      )
    }
  }

  async function titleFieldsOnTheStage(where: string, surface: 'light' | 'dark'): Promise<void> {
    const fields = (await evaluate(`[...document.querySelectorAll('.t-toolroot .t-input')].map(
      (field) => ({
        background: getComputedStyle(field).backgroundColor,
        ink: getComputedStyle(field).color,
      }),
    )`)) as { background: string; ink: string }[]
    const wanted = stageTitleField[surface]
    const off = fields.filter(
      ({ background, ink }) => background !== wanted.background || ink !== wanted.ink,
    )
    if (fields.length === 0 || off.length > 0) {
      throw new Error(
        `In ${where}, on the ${surface} stage the title fields draw ${JSON.stringify(fields)}, not ${JSON.stringify(wanted)}`,
      )
    }
  }

  /** Fails unless the tool is out of focus mode, the page around it back and "Focus mode" focused. */
  async function outOfFocusMode(where: string, how: string): Promise<void> {
    await waitFor(
      `document.querySelector('.t-focus') === null`,
      `In ${where}, ${how} left focus mode on`,
      50,
    )
    const around = (await pageAroundTheToolState()).filter(
      ({ found, inert, hidden }) => !found || inert || hidden,
    )
    if (around.length > 0) {
      throw new Error(`In ${where}, after ${how} the page still hides ${JSON.stringify(around)}`)
    }
    const focused = await focusedRoleAndName()
    if (focused !== 'button Focus mode') {
      throw new Error(`In ${where}, after ${how} focus is on ${focused}, not "Focus mode"`)
    }
  }

  // creator-analytics#797: in each mode, with the fixture in slot A, every landscape tile that has
  // a duration badge carries it on its image's bottom right corner at the size table's offset, in
  // Roboto, with no title and again with one, since a beside card widens by its title column, and
  // each title below its image starts at the size table's indent from the image's left edge; the
  // 220 tile alone carries the "New" badge at its top left, which "Hide" takes away and "Show"
  // brings back. "Focus mode" opens the stage on the surface the system's colour scheme resolves
  // to, at the top of the window and across its whole width, the rest of the page hidden and
  // inert and focus on the stage; its Background control switches the surface, and "Exit focus
  // mode", then Enter and Escape, put the page back with focus on "Focus mode".
  await walk(
    'state: the tool page in focus mode, with the "New" badge and the duration badge',
    async () => {
      try {
        for (const mode of walkModes) {
          const where = await toolPageIn(mode)
          const title = await controlOnceShown('textbox', 'Title A')
          await loadIntoSlotA(where)
          for (const { width } of LANDSCAPE_TILES) {
            const tile = await tileOnceDecoded(
              await controlOnceShown('image', `Thumbnail A at ${width}px`),
            )
            if (!tile.decoded)
              throw new Error(`In ${where}, slot A's ${width}px tile never decoded`)
          }

          await durationBadgesOnTheTiles(where, 'with no title')
          await on(title, 'function () { this.focus() }')
          await send('Input.insertText', { text: 'A title for the beside cards' })
          await waitFor(
            `document.querySelector('.t-card--beside') !== null`,
            `In ${where}, a title in "Title A" put no title beside a tile`,
            50,
          )
          await durationBadgesOnTheTiles(where, 'with a title')
          await belowTitlesStartAtTheirIndent(where)

          await newBadgeOnItsTile(where)
          if ((await pressInGroup('"New" badge', 'Hide')) !== 'true') {
            throw new Error(`In ${where}, a press on the "New" badge's "Hide" left it unpressed`)
          }
          const hidden = await newBadgesShown()
          if (hidden.length !== 0) {
            throw new Error(`In ${where}, "Hide" left ${hidden.length} "New" badges on the page`)
          }
          await pressInGroup('"New" badge', 'Show')
          await newBadgeOnItsTile(where)

          const surface = mode.colorScheme
          const other = surface === 'light' ? 'dark' : 'light'
          const enter = await control('button', 'Focus mode')
          const { x, y } = await centreInView(enter)
          await pressAt(x, y)
          await waitFor(
            `document.querySelector('.t-toolroot.t-focus') !== null`,
            `In ${where}, a press on "Focus mode" did not open focus mode`,
            50,
          )
          const stage = await toolRootState()
          if (!stage[surface] || stage[other]) {
            throw new Error(`In ${where}, focus mode opens on the ${other} surface`)
          }
          if (stage.background !== stageBackground[surface]) {
            throw new Error(`In ${where}, the ${surface} stage paints ${stage.background}`)
          }
          await titleFieldsOnTheStage(where, surface)
          await accentOnTheStage(where, surface)
          if (
            stage.scrollY !== 0 ||
            Math.abs(stage.top) > 0.5 ||
            Math.abs(stage.left) > 0.5 ||
            Math.abs(stage.width - stage.clientWidth) > 0.5 ||
            stage.height < stage.clientHeight - 0.5
          ) {
            throw new Error(
              `In ${where}, the stage opens ${stage.scrollY}px down, at (${stage.left}px, ${stage.top}px) and ${stage.width}x${stage.height}px in ${stage.clientWidth}x${stage.clientHeight}px`,
            )
          }
          if (stage.scrollWidth > stage.clientWidth) {
            throw new Error(
              `In ${where}, focus mode scrolls sideways: ${stage.scrollWidth}px in ${stage.clientWidth}px`,
            )
          }
          if (!stage.rootFocused) {
            throw new Error(`In ${where}, focus mode leaves focus on ${await focusedRoleAndName()}`)
          }
          const shown = (await pageAroundTheToolState()).filter(
            ({ found, inert, hidden }) => !found || !inert || !hidden,
          )
          if (shown.length > 0) {
            throw new Error(`In ${where}, focus mode leaves ${JSON.stringify(shown)}`)
          }
          const background = await controlOnceShown('group', 'Background')
          const options = (await on(
            background,
            `function () {
              return [...this.querySelectorAll('button')].map(
                (button) => \`\${button.textContent} \${button.getAttribute('aria-pressed')}\`,
              )
            }`,
          )) as string[]
          const wanted =
            surface === 'light' ? ['Light true', 'Dark false'] : ['Light false', 'Dark true']
          if (JSON.stringify(options) !== JSON.stringify(wanted)) {
            throw new Error(`In ${where}, the Background control holds ${JSON.stringify(options)}`)
          }
          const tile = await tileOnceDecoded(
            await control('image', `Thumbnail A at ${newBadgeTile?.width}px`),
          )
          if (Math.abs(tile.width - (newBadgeTile?.width ?? 0)) > 0.5) {
            throw new Error(`In ${where}, focus mode draws the 220px tile ${tile.width}px wide`)
          }

          await pressInGroup('Background', other === 'light' ? 'Light' : 'Dark')
          const switched = await toolRootState()
          if (!switched[other] || switched[surface]) {
            throw new Error(`In ${where}, the Background control did not switch to ${other}`)
          }
          if (switched.background !== stageBackground[other]) {
            throw new Error(`In ${where}, the ${other} stage paints ${switched.background}`)
          }
          await titleFieldsOnTheStage(where, other)
          await accentOnTheStage(where, other)

          const exit = await control('button', 'Exit focus mode')
          const exitAt = await centreInView(exit)
          await pressAt(exitAt.x, exitAt.y)
          await outOfFocusMode(where, 'a press on "Exit focus mode"')

          await on(await control('button', 'Focus mode'), 'function () { this.focus() }')
          await pressKey('Enter', 13, { text: '\r' })
          await waitFor(
            `document.querySelector('.t-toolroot.t-focus') !== null`,
            `In ${where}, Enter on "Focus mode" did not open focus mode`,
            50,
          )
          await pressKey('Escape', 27)
          await outOfFocusMode(where, 'Escape')
        }
      } finally {
        await lightAtDesktop()
      }
    },
  )

  // stillstats#728: the tool renders in the browser only, and `#thumbnail-tool:empty` holds its
  // place before scripts run so the prose below does not jump down across phone, tablet and
  // desktop widths, then drops away once React mounts so no gap remains.
  await walk(
    'state: the tool page keeps the tool place on first paint without moving the prose below',
    async () => {
      const widths = [320, 375, 390, 430, 768, 1024, 1280]
      let holdToolScript = false
      browser.listen(({ method, params, sessionId: eventSession }) => {
        if (!holdToolScript || eventSession !== sessionId || method !== 'Fetch.requestPaused') {
          return
        }
        const requestId = String(params.requestId)
        void send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 200,
          responseHeaders: [
            { name: 'content-type', value: 'application/javascript' },
            { name: 'cache-control', value: 'no-store' },
          ],
          body: '',
        })
      })
      try {
        for (const width of widths) {
          await send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-color-scheme', value: 'light' }],
          })
          await send('Emulation.setDeviceMetricsOverride', {
            width,
            height: 1200,
            deviceScaleFactor: 1,
            mobile: false,
          })

          holdToolScript = true
          await send('Fetch.enable', {
            patterns: [{ urlPattern: '*/assets/thumbnail-preview-*.js' }],
          })
          await send('Page.navigate', { url: 'about:blank' })
          await waitFor(
            `location.href === 'about:blank'`,
            `At ${width}px, about:blank did not load`,
          )
          await send('Page.navigate', { url: `${stub.origin}${toolPagePath}` })
          await waitFor(
            pageReadyCheck(toolPagePath),
            `At ${width}px before the tool script ran, the tool page did not load`,
          )
          const before = (await evaluate(`(() => {
            const mount = document.getElementById('thumbnail-tool')
            const prose = document.querySelector('.tool-prose')
            if (!mount || !prose) return null
            return {
              children: mount.children.length,
              mountHeight: mount.getBoundingClientRect().height,
              proseTop: prose.getBoundingClientRect().top + window.scrollY,
            }
          })()`)) as { children: number; mountHeight: number; proseTop: number } | null
          if (!before) throw new Error(`At ${width}px, the tool mount or prose is missing`)
          if (before.children !== 0) {
            throw new Error(
              `At ${width}px before the tool script ran, #thumbnail-tool already had ${before.children} children`,
            )
          }

          holdToolScript = false
          await send('Fetch.disable')
          await send('Page.navigate', { url: 'about:blank' })
          await waitFor(
            `location.href === 'about:blank'`,
            `At ${width}px, about:blank did not load`,
          )
          await send('Page.navigate', { url: `${stub.origin}${toolPagePath}` })
          await waitFor(
            pageReadyCheck(toolPagePath),
            `At ${width}px with scripts enabled, the tool page did not load`,
          )
          await waitFor(
            `document.querySelector('#thumbnail-tool [data-tool-ready="true"]') !== null`,
            `At ${width}px, the thumbnail tool did not mount`,
          )
          await evaluate(
            'document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))',
          )
          const after = (await evaluate(`(() => {
            const mount = document.getElementById('thumbnail-tool')
            const root = mount?.querySelector('.t-toolroot')
            const prose = document.querySelector('.tool-prose')
            if (!mount || !root || !prose) return null
            const switzer = [...document.fonts].some(
              (font) => font.family.replace(/^["']|["']$/g, '') === 'Switzer' && font.status === 'loaded',
            )
            return {
              switzer,
              mountHeight: mount.getBoundingClientRect().height,
              rootHeight: root.getBoundingClientRect().height,
              mountMinHeight: getComputedStyle(mount).minHeight,
              proseTop: prose.getBoundingClientRect().top + window.scrollY,
            }
          })()`)) as {
            switzer: boolean
            mountHeight: number
            rootHeight: number
            mountMinHeight: string
            proseTop: number
          } | null
          if (!after) throw new Error(`At ${width}px, the mounted tool or prose is missing`)
          const shift = Math.abs(after.proseTop - before.proseTop)
          console.log(
            `stillstats#728 at ${width}px: prose top ${before.proseTop.toFixed(1)} -> ${after.proseTop.toFixed(1)} (shift ${shift.toFixed(1)}px, mount ${after.mountHeight.toFixed(1)}px, minHeight ${after.mountMinHeight})`,
          )
          const limit = after.switzer ? 2 : 48
          if (shift > limit) {
            throw new Error(
              `At ${width}px, the prose below the tool moved ${shift.toFixed(1)}px on load (${before.proseTop.toFixed(1)}px -> ${after.proseTop.toFixed(1)}px), above ${limit}px`,
            )
          }
          if (
            after.mountMinHeight !== '0px' ||
            Math.abs(after.mountHeight - after.rootHeight) > 1
          ) {
            throw new Error(
              `At ${width}px, the mount left a gap after render: minHeight=${after.mountMinHeight}, mount=${after.mountHeight.toFixed(1)}px, tool=${after.rootHeight.toFixed(1)}px`,
            )
          }
        }
      } finally {
        holdToolScript = false
        await send('Fetch.disable').catch(() => {})
        await lightAtDesktop()
      }
    },
  )

  // Stripe's real return address after a Tip, the old profile path, which opens Settings in its
  // place (creator-analytics#589), with its thanks as well as its Support section.
  await visit('/app/profile?support=thanks')
  await walk('state: Settings support section', async () => {
    const path = await evaluate('location.pathname')
    if (path !== '/app/settings')
      throw new Error(`/app/profile?support=thanks landed on ${String(path)}`)
    await control('heading', 'Settings')
    const tip = await control('link', 'Leave a tip')
    const href = await on(tip, `function () { return this.getAttribute('href') }`)
    if (href !== sampleSupport.link) throw new Error(`"Leave a tip" links to ${String(href)}`)
    await control('StaticText', 'Thank you for supporting Stillstats.')
  })
  await visit('/app/')
  await walk('state: "What\'s new" banner gone after "What\'s new" opened', async () => {
    const shown = await evaluate(
      `document.querySelector('section[aria-label=${JSON.stringify(bannerLabel)}]') !== null`,
    )
    if (shown) throw new Error('The banner still shows after "What\'s new" opened')
  })
  await walk('state: sidebar support item', async () => {
    await sidebarSupportItem()
  })
  /** The sidebar's "Thumbnail preview" item's name, open and collapsed (creator-analytics#799). */
  const thumbnailPreviewItem = 'Thumbnail preview (opens in a new tab)'
  /**
   * The sidebar's "Get more views" item's name, open and collapsed, approved word for word
   * (stillstats#100).
   */
  const getMoreViewsItem = 'Get more views. Upload a video in YouTube Studio. Opens in a new tab.'
  /** The "Channel screens" nav's links, in order, as the sidebar lists them. */
  const channelScreensNav = [
    'Videos',
    'Audience',
    'Retention',
    'Year report',
    "What's new",
    'Thumbnail preview',
    'Get more views',
  ]
  // creator-analytics#799, #890: beside the open sidebar at 1280px, the "Thumbnail preview" item
  // opens the tool page in a new tab, named so. It is the "Channel screens" nav's link after
  // "What's new", before "Get more views" (stillstats#100), and never the current page; its text keeps one line, and its external link
  // icon shows after the text, about 14px square. The name is restated from apps/web/src/sidebar.ts
  // (`toolLinkOf`), which the walk's tsconfig does not compile.
  await walk('state: sidebar "Thumbnail preview" item', async () => {
    const link = await control('link', thumbnailPreviewItem)
    const opens = (await on(
      link,
      `function () { return { href: this.getAttribute('href'), target: this.getAttribute('target') } }`,
    )) as { href: string | null; target: string | null }
    if (opens.href !== '/tools/thumbnail-preview' || opens.target !== '_blank') {
      throw new Error(`The sidebar's "Thumbnail preview" opens ${JSON.stringify(opens)}`)
    }
    const place = (await on(
      link,
      `function () {
        const nav = this.closest('nav[aria-label="Channel screens"]')
        const links = nav ? [...nav.querySelectorAll('a')].map((each) => each.textContent) : []
        const text = this.querySelector(':scope > span')
        const icon = this.querySelector('svg.sidebar-external-icon')
        const box = icon ? icon.getBoundingClientRect() : null
        return {
          links,
          current: this.hasAttribute('aria-current'),
          textLines: text ? text.getClientRects().length : 0,
          textHeight: text ? text.getBoundingClientRect().height : 0,
          // A computed "normal" line height reads as about 1.2 times the font size.
          lineHeight: text
            ? parseFloat(getComputedStyle(text).lineHeight) ||
              1.2 * parseFloat(getComputedStyle(text).fontSize)
            : 0,
          iconAfterText: Boolean(
            icon && text && text.compareDocumentPosition(icon) & Node.DOCUMENT_POSITION_FOLLOWING,
          ),
          icon: box && { width: box.width, height: box.height },
          iconVisible: Boolean(icon) && getComputedStyle(icon).visibility === 'visible',
        }
      }`,
    )) as {
      links: string[]
      current: boolean
      textLines: number
      textHeight: number
      lineHeight: number
      iconAfterText: boolean
      icon: { width: number; height: number } | null
      iconVisible: boolean
    }
    const inList = JSON.stringify(place.links) === JSON.stringify(channelScreensNav)
    const oneLine = place.textLines === 1 && place.textHeight < 1.5 * place.lineHeight
    const iconAbout14 =
      place.icon !== null &&
      Math.abs(place.icon.width - 14) <= 0.5 &&
      Math.abs(place.icon.height - 14) <= 0.5
    if (!inList || place.current || !oneLine || !place.iconAfterText || !iconAbout14) {
      throw new Error(`The sidebar's "Thumbnail preview" sits so: ${JSON.stringify(place)}`)
    }
    if (!place.iconVisible) throw new Error('The external link icon is not visible')
  })
  // stillstats#100: beside the open sidebar at 1280px, the "Get more views" item opens YouTube's
  // upload screen in a new tab, named so. It is the last link of the "Channel screens" nav, after
  // "Thumbnail preview", and never the current page, with its external link icon shown after its
  // text. The address and the name are restated from apps/web/src/studio-links.ts, which the walk's
  // tsconfig does not compile. The walk never presses it, which would open a page off the stub.
  await walk('state: sidebar "Get more views" item', async () => {
    const place = (await on(
      await control('link', getMoreViewsItem),
      `function () {
        const nav = this.closest('nav[aria-label="Channel screens"]')
        const links = nav ? [...nav.querySelectorAll('a')] : []
        const icon = this.querySelector('svg.sidebar-external-icon')
        return {
          href: this.getAttribute('href'),
          target: this.getAttribute('target'),
          last: links[links.length - 1] === this,
          current: this.hasAttribute('aria-current'),
          iconVisible: Boolean(icon) && getComputedStyle(icon).visibility === 'visible',
        }
      }`,
    )) as {
      href: string | null
      target: string | null
      last: boolean
      current: boolean
      iconVisible: boolean
    }
    if (
      place.href !== 'https://www.youtube.com/upload' ||
      place.target !== '_blank' ||
      !place.last ||
      place.current ||
      !place.iconVisible
    ) {
      throw new Error(`The sidebar's "Get more views" sits so: ${JSON.stringify(place)}`)
    }
  })

  /** The control with this role and name, once it shows, within about five seconds. */
  async function controlOnceShown(role: string, name: string): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await control(role, name)
      } catch (error) {
        if (attempt >= 50) throw error
        await delay(100)
      }
    }
  }

  /** The width of the sidebar's panel the element sits in. */
  const panelWidthOf = async (objectId: string) =>
    (await on(
      objectId,
      `function () { return this.closest('[data-slot="sidebar"]').getBoundingClientRect().width }`,
    )) as number

  /**
   * Whether a tooltip named `name` shows outside the sidebar, within about five seconds. The
   * control's own text stays on the accessibility tree, hidden from view in the column, so the
   * tooltip's is the one shown outside the sidebar.
   */
  async function tooltipShown(name: string): Promise<boolean> {
    for (let attempt = 0; attempt < 50; attempt++) {
      const { root } = (await send('DOM.getDocument', { depth: 0 })) as {
        root: { nodeId: number }
      }
      const { nodes } = (await send('Accessibility.queryAXTree', {
        nodeId: root.nodeId,
        role: 'StaticText',
        accessibleName: name,
      })) as { nodes: { backendDOMNodeId?: number }[] }
      for (const { backendDOMNodeId } of nodes) {
        if (!backendDOMNodeId) continue
        const { object } = (await send('DOM.resolveNode', {
          backendNodeId: backendDOMNodeId,
        })) as { object: { objectId: string } }
        const outside = await on(
          object.objectId,
          `function () {
            const element = this.parentElement
            const box = element.getBoundingClientRect()
            return !element.closest('[data-slot="sidebar"]') && box.width > 1 && box.height > 1
          }`,
        )
        if (outside === true) return true
      }
      await delay(100)
    }
    return false
  }

  /** Whether the current link's computed background differs from the other link's. */
  const currentLinkFilled = async () =>
    (await on(
      await control('link', 'Videos'),
      `function () {
        const nav = this.closest('nav')
        const current = nav.querySelector('a[aria-current="page"]')
        const other = nav.querySelector('a:not([aria-current])')
        return getComputedStyle(current).backgroundColor !== getComputedStyle(other).backgroundColor
      }`,
    )) === true

  const sampleChannelIcon = 'Channel: Fennmoor Kitchen (@fennmoorkitchen)'
  /**
   * The account menu's button in the open sidebar's column, the avatar, "Settings" over the email
   * and a chevron: "Settings, " and the email (creator-analytics#531, #590). Collapsed, and in the
   * header, it is the avatar alone, "Settings", a button, where the menu's Settings is a menuitem.
   */
  const accountRow = `${settingsName}, ${sampleUser.email}`

  // creator-analytics#417 and #476: the sidebar collapses to its icons from its button; the current
  // link keeps a fill the other has not, open and collapsed; on a real Tab focus, a collapsed link,
  // the support icon, the channel icon and the collapse button each show their tooltip; and the
  // button expands it again, so the steps after this one run beside the open sidebar. The stub
  // lists a second channel for this step alone, so the channel picker and its icon show. The stub
  // keeps the saved state, so the step expands it again even when it fails.
  await walk('state: sidebar collapsed to icons', async () => {
    stub.listSecondChannel(true)
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      const links = await control('navigation', 'Channel screens')
      const openWidth = await panelWidthOf(links)
      if (!(await currentLinkFilled())) {
        throw new Error("Open, the current link's background is the other link's")
      }
      await click(await control('button', 'Collapse sidebar'))
      await controlOnceShown('button', 'Expand sidebar')
      const collapsedWidth = await panelWidthOf(links)
      const rem = (await evaluate(
        'parseFloat(getComputedStyle(document.documentElement).fontSize)',
      )) as number
      if (!(collapsedWidth < openWidth && collapsedWidth <= 3 * rem)) {
        throw new Error(
          `Collapsed, the sidebar is ${collapsedWidth}px wide, from ${openWidth}px open, not at most 3rem`,
        )
      }
      if (!(await currentLinkFilled())) {
        throw new Error("Collapsed, the current link's background is the other link's")
      }
      // creator-analytics#890, stillstats#100: collapsed, the "Thumbnail preview" and "Get more
      // views" items stay in the nav and show their own icon alone; the external link icon has no
      // box.
      for (const [item, text] of [
        [thumbnailPreviewItem, 'Thumbnail preview'],
        [getMoreViewsItem, 'Get more views'],
      ] as const) {
        const collapsedTool = (await on(
          await control('link', item),
          `function () {
            const icon = this.querySelector('svg.sidebar-external-icon')
            return {
              inNav: Boolean(this.closest('nav[aria-label="Channel screens"]')),
              iconDisplay: icon ? getComputedStyle(icon).display : null,
              iconBoxes: icon ? icon.getClientRects().length : null,
            }
          }`,
        )) as { inNav: boolean; iconDisplay: string | null; iconBoxes: number | null }
        if (
          !collapsedTool.inNav ||
          collapsedTool.iconDisplay !== 'none' ||
          collapsedTool.iconBoxes !== 0
        ) {
          throw new Error(
            `Collapsed, the sidebar's "${text}" shows so: ${JSON.stringify(collapsedTool)}`,
          )
        }
      }
      // Base UI opens a tooltip on a focus that shows its ring only, so a real Tab moves focus
      // from the control before each one to it, as a keyboard does.
      const tabbedTo = [
        { from: ['link', 'Videos'], to: ['link', 'Audience'], tooltip: 'Audience' },
        { from: ['link', 'Audience'], to: ['link', 'Retention'], tooltip: 'Retention' },
        { from: ['link', 'Retention'], to: ['link', 'Year report'], tooltip: 'Year report' },
        { from: ['link', 'Year report'], to: ['link', "What's new"], tooltip: "What's new" },
        {
          from: ['link', "What's new"],
          to: ['button', 'Layout'],
          tooltip: 'Layout',
        },
        {
          from: ['button', 'Layout'],
          to: ['link', thumbnailPreviewItem],
          tooltip: 'Thumbnail preview',
        },
        {
          from: ['link', thumbnailPreviewItem],
          to: ['link', getMoreViewsItem],
          tooltip: 'Get more views',
        },
        {
          from: ['link', getMoreViewsItem],
          to: ['link', 'Send feedback'],
          tooltip: 'Send feedback',
        },
        {
          from: ['link', 'Send feedback'],
          to: ['link', 'Support Stillstats'],
          tooltip: 'Support Stillstats',
        },
        {
          from: ['link', 'Support Stillstats'],
          to: ['button', sampleChannelIcon],
          tooltip: sampleChannelIcon,
        },
        {
          from: ['button', settingsName],
          to: ['button', 'Expand sidebar'],
          tooltip: 'Expand sidebar',
        },
      ] as const
      for (const { from, to, tooltip } of tabbedTo) {
        await on(await control(from[0], from[1]), 'function () { this.focus() }')
        await pressKey('Tab', 9, { code: 'Tab' })
        if (
          (await on(
            await control(to[0], to[1]),
            'function () { return document.activeElement === this }',
          )) !== true
        ) {
          throw new Error(`Tab from ${from[1]} did not move focus to ${to[1]}`)
        }
        if (!(await tooltipShown(tooltip))) {
          throw new Error(`No tooltip named "${tooltip}" shows on a focus of its icon`)
        }
      }
      await click(await control('button', 'Expand sidebar'))
      await controlOnceShown('button', 'Collapse sidebar')
      const reopenedWidth = await panelWidthOf(await control('navigation', 'Channel screens'))
      if (reopenedWidth !== openWidth) {
        throw new Error(
          `Expanded again, the sidebar is ${reopenedWidth}px wide, not ${openWidth}px`,
        )
      }
    } finally {
      const expand = await control('button', 'Expand sidebar').catch(() => null)
      if (expand) await click(expand)
      stub.listSecondChannel(false)
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
  })

  // creator-analytics#476: from 48rem the sidebar runs the window's full height outside the
  // scroll, so it keeps its place as the list scrolls, and its last item, the collapse button,
  // ends at the window's bottom.
  await walk('state: sidebar in place as the list scrolls', async () => {
    const toggle = await control('button', 'Collapse sidebar')
    // The avatar is the row's first child, a picture inside the one button.
    const avatar = (await on(
      await control('button', accountRow),
      `function () {
        const box = this.firstElementChild.getBoundingClientRect()
        return { width: box.width, height: box.height }
      }`,
    )) as { width: number; height: number }
    if (Math.abs(avatar.width - avatar.height) > 0.5) {
      throw new Error(`The avatar beside the email is not round: ${JSON.stringify(avatar)}`)
    }
    const placeOf = async () =>
      (await on(
        toggle,
        `function () {
          const panel = this.closest('[data-slot="sidebar"]').getBoundingClientRect()
          return {
            top: panel.top,
            bottom: panel.bottom,
            toggleBottom: this.getBoundingClientRect().bottom,
            height: document.documentElement.clientHeight,
            scrolled: window.scrollY,
          }
        }`,
      )) as { top: number; bottom: number; toggleBottom: number; height: number; scrolled: number }
    try {
      const before = await placeOf()
      // 1000px, which the summary scrolls with its one default chart (stillstats#297).
      await evaluate('window.scrollBy(0, 1000)')
      await delay(100)
      const after = await placeOf()
      if (after.scrolled - before.scrolled !== 1000) {
        throw new Error(`The list scrolled by ${after.scrolled - before.scrolled}px, not 1000px`)
      }
      for (const [when, place] of [
        ['before the scroll', before],
        ['after it', after],
      ] as const) {
        if (place.top !== 0 || Math.abs(place.bottom - place.height) > 1) {
          throw new Error(
            `The sidebar is not the window's full height ${when}: ${JSON.stringify(place)}`,
          )
        }
        if (Math.abs(place.toggleBottom - place.height) > 1) {
          throw new Error(
            `The collapse button's bottom is not at the window's bottom ${when}: ${JSON.stringify(place)}`,
          )
        }
      }
    } finally {
      await evaluate('window.scrollTo(0, 0)')
    }
  })

  /** A real press of the mouse at a point of the page, as a creator's press is. */
  async function pressAt(x: number, y: number): Promise<void> {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    }
  }

  /**
   * A real press of the key `key`, whose Windows key code is `keyCode`, as a keyboard sends it: its
   * physical `code`, the `text` it types, which Chrome needs to activate a button on Enter, and the
   * `modifiers` held with it (8 for Shift).
   */
  async function pressKey(
    key: string,
    keyCode: number,
    { code = key, text, modifiers = 0 }: { code?: string; text?: string; modifiers?: number } = {},
  ): Promise<void> {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type,
        key,
        code,
        modifiers,
        windowsVirtualKeyCode: keyCode,
        ...(type === 'keyDown' && text ? { text } : {}),
      })
    }
  }

  /** The centre of the element, in the viewport. */
  const centreOf = async (objectId: string) =>
    (await on(
      objectId,
      `function () {
        const box = this.getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      }`,
    )) as { x: number; y: number }

  const menuOpen = `!!document.querySelector('[role="menu"]')`
  const menuClosed = `!document.querySelector('[role="menu"]')`

  /**
   * The text of each line an element shows, from the leaf spans it holds, and whether each sits on
   * one line with its whole text on view: no taller than its line height, and no wider than its
   * box, so no ellipsis cuts it. A function of `this`, so it runs on a picker's button, on each
   * option of its list, and on the account row's lines.
   */
  const linesOfThis = `function () {
    return [...this.querySelectorAll('span')]
      .filter((span) => !span.querySelector('span') && span.textContent.trim() !== '')
      .map((span) => {
        const lineHeight = parseFloat(getComputedStyle(span).lineHeight)
        return {
          text: span.textContent,
          oneLine: span.getBoundingClientRect().height <= lineHeight + 0.5,
          whole: span.scrollWidth <= span.clientWidth,
          ellipsis: getComputedStyle(span).textOverflow === 'ellipsis',
        }
      })
  }`
  type Line = { text: string; oneLine: boolean; whole: boolean; ellipsis: boolean }
  const linesIn = (objectId: string) => on(objectId, linesOfThis) as Promise<Line[]>

  const pickerOpen = (picker: string) =>
    on(picker, `function () { return this.getAttribute('aria-expanded') === 'true' }`)

  // creator-analytics#531, #537: at 1280px, with the second channel listed, the sidebar's channel
  // picker shows the channel's handle over its name, each on one line with no ellipsis, and a real
  // press opens its list, each option on the same two lines, none of them wrapped or cut. The stub
  // lists the second channel for this step alone.
  await walk('state: sidebar channel picker on two lines', async () => {
    stub.listSecondChannel(true)
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      const picker = await control('combobox', sampleChannelIcon)
      const lines = await linesIn(picker)
      const expected = [sampleChannel.handle, sampleChannel.title]
      if (JSON.stringify(lines.map(({ text }) => text)) !== JSON.stringify(expected)) {
        throw new Error(`The channel picker shows ${JSON.stringify(lines)}, not ${expected}`)
      }
      const cut = lines.filter(({ oneLine, whole }) => !oneLine || !whole)
      if (cut.length > 0) {
        throw new Error(`The channel picker's lines wrap or are cut short: ${JSON.stringify(cut)}`)
      }
      const { x, y } = await centreOf(picker)
      await pressAt(x, y)
      for (let attempt = 0; attempt < 30 && (await pickerOpen(picker)) !== true; attempt++) {
        await delay(100)
      }
      if ((await pickerOpen(picker)) !== true) {
        throw new Error('The channel picker did not open on a press')
      }
      const optionLines = (await evaluate(
        `[...document.querySelectorAll('[role="option"]')].map((option) => (${linesOfThis}).call(option))`,
      )) as Line[][]
      const expectedOptions = [
        [sampleChannel.handle, sampleChannel.title],
        [sampleSecondChannel.handle, sampleSecondChannel.title],
      ]
      const optionTexts = optionLines.map((option) => option.map(({ text }) => text))
      if (JSON.stringify(optionTexts) !== JSON.stringify(expectedOptions)) {
        throw new Error(
          `The channel picker's options show ${JSON.stringify(optionTexts)}, not ${JSON.stringify(expectedOptions)}`,
        )
      }
      const cutOptions = optionLines.flat().filter(({ oneLine, whole }) => !oneLine || !whole)
      if (cutOptions.length > 0) {
        throw new Error(
          `The channel picker's option lines wrap or are cut short: ${JSON.stringify(cutOptions)}`,
        )
      }
      await pressKey('Escape', 27)
      for (let attempt = 0; attempt < 30 && (await pickerOpen(picker)) === true; attempt++) {
        await delay(100)
      }
      if ((await pickerOpen(picker)) === true) {
        throw new Error('The channel picker did not close on Escape')
      }
    } finally {
      stub.listSecondChannel(false)
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
  })

  /** The account row's lines, read in its `.account-lines`, as the avatar's letter is a leaf span. */
  const accountLinesOf = async (row: string) =>
    (await on(
      row,
      `function () { return (${linesOfThis}).call(this.querySelector('.account-lines')) }`,
    )) as Line[]

  // creator-analytics#590, #537: at 1280px the account row shows "Settings" over the sample's
  // email, each on one line with no ellipsis, and the row is one button, so a real press anywhere
  // on it, on the avatar, on each line and on the chevron, opens the account menu.
  await walk(
    'state: account row on two lines, and a press anywhere on it opens the menu',
    async () => {
      const row = await control('button', accountRow)
      const lines = await accountLinesOf(row)
      const expected = [settingsName, sampleUser.email]
      if (JSON.stringify(lines.map(({ text }) => text)) !== JSON.stringify(expected)) {
        throw new Error(`The account row shows ${JSON.stringify(lines)}, not ${expected}`)
      }
      const cut = lines.filter(({ oneLine, whole }) => !oneLine || !whole)
      if (cut.length > 0) {
        throw new Error(`The account row's lines wrap or are cut short: ${JSON.stringify(cut)}`)
      }
      const parts = (await on(
        row,
        `function () {
        const parts = [
          ['avatar', this.querySelector(':scope > .avatar')],
          ...[...this.querySelectorAll('.account-lines > span')].map((line) => [line.textContent, line]),
          ['chevron', this.querySelector(':scope > .account-chevron')],
        ]
        return parts.map(([part, element]) => {
          const box = element?.getBoundingClientRect()
          return box && { part, x: box.left + box.width / 2, y: box.top + box.height / 2 }
        })
      }`,
      )) as ({ part: string; x: number; y: number } | undefined)[]
      if (parts.length !== 4 || parts.some((part) => !part)) {
        throw new Error(
          `The account row is not an avatar, two lines and a chevron: ${JSON.stringify(parts)}`,
        )
      }
      for (const part of parts as { part: string; x: number; y: number }[]) {
        await pressAt(part.x, part.y)
        await waitFor(
          menuOpen,
          `The account menu did not open on a press on the row's ${part.part}`,
          30,
        )
        await pressKey('Escape', 27)
        await waitFor(menuClosed, 'The account menu did not close on Escape', 30)
      }
    },
  )

  // creator-analytics#531, #582, #799, stillstats#100, stillstats#128, stillstats#210, stillstats#677: with the second channel,
  // "Year report", "Layout", "Thumbnail preview", "Get more views", "Send feedback" and the support item listed, at 1280px and the column's minimum height
  // (`sidebarColumnQuery`), the collapse button's bottom sits inside the window; one pixel
  // shorter, the header shows with its Menu and the account menu, the links are off view until
  // the Menu opens, and no collapse button (creator-analytics#891).
  await walk('state: sidebar column at its minimum height', async () => {
    const minimum = /\(min-height:\s*([\d.]+)rem\)/.exec(sidebarColumnQuery)?.[1]
    if (!minimum) throw new Error(`No rem min-height in ${sidebarColumnQuery}`)
    const rem = (await evaluate(
      'parseFloat(getComputedStyle(document.documentElement).fontSize)',
    )) as number
    const height = Math.round(Number(minimum) * rem)
    stub.listSecondChannel(true)
    try {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, height, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      await control('combobox', sampleChannelIcon)
      await control('link', 'Year report')
      await control('link', thumbnailPreviewItem)
      await control('link', getMoreViewsItem)
      await control('button', 'Layout')
      await control('link', 'Send feedback')
      await control('link', 'Support Stillstats')
      const place = (await on(
        await control('button', 'Collapse sidebar'),
        `function () {
          return { bottom: this.getBoundingClientRect().bottom, height: document.documentElement.clientHeight }
        }`,
      )) as { bottom: number; height: number }
      if (!(place.bottom <= place.height)) {
        throw new Error(
          `At ${height}px tall the collapse button's bottom is past the window: ${JSON.stringify(place)}`,
        )
      }
      await send('Emulation.setDeviceMetricsOverride', {
        ...viewport,
        height: height - 1,
        mobile: false,
      })
      await waitFor(
        `!!document.querySelector('header')`,
        `At ${height - 1}px tall no header shows`,
        30,
      )
      const inHeader = await on(
        await control('button', settingsName),
        `function () { return !!this.closest('header') }`,
      )
      if (inHeader !== true) {
        throw new Error(`At ${height - 1}px tall the account menu is not in the header`)
      }
      const menu = await control('button', 'Menu')
      if ((await on(menu, `function () { return !!this.closest('header') }`)) !== true) {
        throw new Error(`At ${height - 1}px tall the Menu button is not in the header`)
      }
      for (const name of ['Videos', 'Audience', 'Retention', 'Year report', "What's new"]) {
        const link = await control('link', name).catch(() => null)
        if (link)
          throw new Error(`At ${height - 1}px tall "${name}" is on view with the Menu closed`)
      }
      await click(menu)
      await control('link', 'Videos')
      await control('link', 'Audience')
      await control('link', 'Retention')
      await control('link', 'Year report')
      await control('link', "What's new")
      for (const name of ['Collapse sidebar', 'Expand sidebar']) {
        const toggle = await control('button', name).catch(() => null)
        if (toggle) throw new Error(`At ${height - 1}px tall the collapse button is on view`)
      }
    } finally {
      stub.listSecondChannel(false)
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
  })

  // creator-analytics#507: at 1280px, while the DevTools Fetch domain holds the session read, the
  // sidebar shows busy from the first paint, with the wordmark and the avatar's place; once the
  // read lands, the wordmark and the avatar sit where they were, and no header showed at any
  // point. The pattern ends at `/api/me`, so the preferences and support reads go through.
  let pausedSessionRead: string | null = null
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') pausedSessionRead = String(params.requestId)
  })
  await walk("state: sidebar's place while the session is read", async () => {
    type Box = { left: number; top: number; width: number; height: number }
    const boxOf = `function () {
      const { left, top, width, height } = this.getBoundingClientRect()
      return { left, top, width, height }
    }`
    const moved = (before: Box, after: Box) =>
      (['left', 'top', 'width', 'height'] as const).some(
        (side) => Math.abs(before[side] - after[side]) > 0.5,
      )
    pausedSessionRead = null
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/me' }] })
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      for (let attempt = 0; attempt < 100 && pausedSessionRead === null; attempt++) {
        await delay(50)
      }
      if (pausedSessionRead === null) throw new Error('The session read was never held')
      await waitFor(
        `!!document.querySelector('[data-slot="sidebar"][aria-busy="true"] [data-slot="sidebar-footer"] [aria-hidden="true"]')`,
        'No busy sidebar with its footer places shows while the session is read',
        100,
      )
      // Records a header from here on, so one that shows and goes between two reads still fails.
      await evaluate(`(() => {
        window.__headerShown = !!document.querySelector('main header')
        new MutationObserver(() => {
          if (document.querySelector('main header')) window.__headerShown = true
        }).observe(document.body, { childList: true, subtree: true })
      })()`)
      const wordmarkBefore = (await on(await control('link', 'stillstats'), boxOf)) as Box
      // The avatar's place is the account place's first child, a still block a screen reader skips.
      const avatarBefore = (await evaluate(`(() => {
        const place = document.querySelector('[data-slot="sidebar"][aria-busy="true"] [data-slot="sidebar-footer"] > :first-child > :first-child')
        if (!place) return null
        const { left, top, width, height } = place.getBoundingClientRect()
        return { left, top, width, height }
      })()`)) as Box | null
      if (!avatarBefore) throw new Error("No avatar's place in the busy sidebar's footer")
      await send('Fetch.continueRequest', { requestId: pausedSessionRead })
      await ready()
      const wordmarkAfter = (await on(await control('link', 'stillstats'), boxOf)) as Box
      // The avatar is the account row's first child, a picture inside the one button.
      const avatarAfter = (await on(
        await control('button', accountRow),
        `function () {
          const { left, top, width, height } = this.firstElementChild.getBoundingClientRect()
          return { left, top, width, height }
        }`,
      )) as Box
      if ((await evaluate('window.__headerShown')) !== false) {
        throw new Error('A header showed while the session was read or as it landed')
      }
      if (moved(wordmarkBefore, wordmarkAfter)) {
        throw new Error(
          `The wordmark moved as the session landed: ${JSON.stringify({ wordmarkBefore, wordmarkAfter })}`,
        )
      }
      if (moved(avatarBefore, avatarAfter)) {
        throw new Error(
          `The avatar moved as the session landed: ${JSON.stringify({ avatarBefore, avatarAfter })}`,
        )
      }
    } finally {
      await send('Fetch.disable')
      // The steps after this one start on the list's route, landed.
      if ((await evaluate(`(${screenLanded})(document)`)) !== true) {
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
      }
    }
  })

  // happy-dom cannot show these, so the walk does, in Chrome (the Limits at the top of
  // apps/web/src/app-*.test.ts): a real press on the account row opens the menu, beside the
  // sidebar's account row, its bottom at the row's (creator-analytics#476, #531); a real arrow key
  // moves focus onto an item; a real Escape, then a real press on nothing, each close it with focus
  // back on the avatar; a real press on the wordmark closes it and reaches the wordmark; and a real
  // Enter, Space or ArrowDown on the focused avatar opens it with focus on Settings.
  await walk('state: account menu open', async () => {
    const avatar = await control('button', accountRow)
    const { x, y } = await centreOf(avatar)
    await pressAt(x, y)
    await waitFor(menuOpen, 'The account menu did not open on a press of the avatar', 30)
    if (
      (await on(avatar, `function () { return this.getAttribute('aria-expanded') }`)) !== 'true'
    ) {
      throw new Error('The avatar does not say its menu is open')
    }
    await control('menuitem', 'Settings')
    const placed = await on(
      avatar,
      `function () {
        const avatar = this.getBoundingClientRect()
        const menu = document.querySelector('[role="menu"]').getBoundingClientRect()
        return menu.left > avatar.right && Math.abs(menu.bottom - avatar.bottom) < 1
      }`,
    )
    if (placed !== true) {
      throw new Error("The account menu is not beside the account row, its bottom at the row's")
    }
    await ready()

    await pressKey('ArrowDown', 40)
    // The item after Settings is the Theme group's Light, a radio item (creator-analytics#692).
    await waitFor(
      `['menuitem', 'menuitemradio'].includes(document.activeElement?.getAttribute('role'))`,
      'An arrow key did not move focus onto an item of the account menu',
      30,
    )

    await pressKey('Escape', 27)
    await waitFor(menuClosed, 'The account menu did not close on Escape', 30)
    if ((await on(avatar, 'function () { return document.activeElement === this }')) !== true) {
      throw new Error('Focus did not go back to the avatar after Escape')
    }

    await pressAt(x, y)
    await waitFor(menuOpen, 'The account menu did not open again', 30)
    // The sidebar's empty middle, halfway between its last link and its footer's first item and left
    // of the menu, holds nothing.
    const linksEnd = (await on(
      await control('link', getMoreViewsItem),
      'function () { return this.getBoundingClientRect().bottom }',
    )) as number
    const footerStart = (await on(
      await control('link', 'Send feedback'),
      'function () { return this.getBoundingClientRect().top }',
    )) as number
    await pressAt(x, (linksEnd + footerStart) / 2)
    await waitFor(menuClosed, 'The account menu did not close on a press outside it', 30)
    if ((await on(avatar, 'function () { return document.activeElement === this }')) !== true) {
      throw new Error('Focus did not go back to the avatar after a press outside')
    }

    // A press on another control outside reaches it, and that control keeps focus: the menu is not
    // modal. The wordmark follows to the list, the screen on view, so the list stays.
    await pressAt(x, y)
    await waitFor(menuOpen, 'The account menu did not open a third time', 30)
    const wordmark = await control('link', 'stillstats')
    const wordmarkAt = await centreOf(wordmark)
    await pressAt(wordmarkAt.x, wordmarkAt.y)
    await waitFor(menuClosed, 'The account menu did not close on a press on the wordmark', 30)
    if ((await on(wordmark, 'function () { return document.activeElement === this }')) !== true) {
      throw new Error('A press on the wordmark with the menu open did not reach the wordmark')
    }
    await ready()

    // A real Enter, Space or ArrowDown on the focused avatar opens the menu with focus on Settings,
    // as a keyboard opens it: Chrome activates the button, and Base UI moves focus into the popup.
    const keys = [
      { name: 'Enter', key: 'Enter', keyCode: 13, text: '\r' },
      { name: 'Space', key: ' ', keyCode: 32, code: 'Space', text: ' ' },
      { name: 'ArrowDown', key: 'ArrowDown', keyCode: 40 },
    ]
    for (const { name, key, keyCode, ...typed } of keys) {
      await on(await control('button', accountRow), 'function () { this.focus() }')
      await pressKey(key, keyCode, typed)
      await waitFor(
        `document.activeElement?.getAttribute('role') === 'menuitem' && document.activeElement.textContent.trim() === 'Settings'`,
        `${name} on the avatar did not open the account menu with focus on Settings`,
        30,
      )
      await pressKey('Escape', 27)
      await waitFor(menuClosed, `The account menu opened on ${name} did not close on Escape`, 30)
    }
  })

  // stillstats#128: the layout dialog, in each of the walk's modes. At 1280px a real press on the
  // sidebar's "Layout", and at 375px a real press on "Menu" and then on its "Layout", opens a dialog
  // named "Layout", with the Menu's panel closed, and focus on Everything, the current layout. It
  // fails when the dialog or one of its buttons sits outside the window, when it does not list
  // Everything then Revenue only by their names on Chrome's accessibility tree, Everything alone
  // marked current, or when a real Escape does not close it and give focus back to "Layout", or at
  // 375px to "Menu", as the Menu's item hides with its panel. Light and dark each run, so the
  // dialog's look in both is walked, and a violation the portal or the scroll lock raises carries
  // that mode's step name. The names are restated from apps/web/src/layout-dialog.ts. At 1280px the
  // dialog holds "Edit layout" after the layouts, inside the window, and at 375px none, as edit mode
  // is not offered below 48rem (stillstats#129); the layouts keep places 0 and 1 among its buttons.
  // Edit mode's real drag is stillstats#130's steps, before Revenue only below.
  const layoutDialog = `[...document.querySelectorAll('[role="dialog"]')].find((each) => document.getElementById(each.getAttribute('aria-labelledby') ?? '')?.textContent === 'Layout')`
  const headerMenuExpanded = `document.querySelector('.header-menu-button')?.getAttribute('aria-expanded')`
  /** Opens the layout dialog with real presses, and returns the control focus goes back to. */
  async function openLayoutDialog(phone: boolean, where: string): Promise<string> {
    let opener: string
    if (phone) {
      opener = await control('button', 'Menu')
      const menuAt = await centreOf(opener)
      await pressAt(menuAt.x, menuAt.y)
      await waitFor(
        `${headerMenuExpanded} === 'true'`,
        `In ${where} a press on "Menu" did not open its panel`,
        30,
      )
      const itemAt = await centreOf(await control('button', 'Layout'))
      await pressAt(itemAt.x, itemAt.y)
    } else {
      opener = await control('button', 'Layout')
      const itemAt = await centreOf(opener)
      await pressAt(itemAt.x, itemAt.y)
    }
    await waitFor(`!!(${layoutDialog})`, `In ${where} "Layout" opened no dialog named "Layout"`, 30)
    return opener
  }
  try {
    for (const mode of walkModes) {
      const suffix = `${mode.colorScheme === 'dark' ? ' in dark mode' : ''}${mode.phone ? ' at a phone width' : ''}`
      await walk(`state: the layout dialog${suffix}`, async () => {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
        })
        await send('Emulation.setDeviceMetricsOverride', {
          ...(mode.phone ? narrow : viewport),
          mobile: false,
        })
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        const where = `${mode.colorScheme} mode at ${mode.phone ? '375px' : '1280px'}`

        const opener = await openLayoutDialog(mode.phone, where)
        if (mode.phone && (await evaluate(headerMenuExpanded)) !== 'false') {
          throw new Error(`In ${where} the Menu panel stayed open under the layout dialog`)
        }
        const layouts: unknown[] = []
        for (const name of ['Everything', 'Revenue only', 'Weekly check']) {
          layouts.push(
            await on(
              await controlOnceShown('button', name),
              `function () {
                const dialog = ${layoutDialog}
                return {
                  name: ${JSON.stringify(name)},
                  place: dialog ? [...dialog.querySelectorAll('button')].indexOf(this) : -1,
                  current: this.getAttribute('aria-current') === 'true',
                  focused: document.activeElement === this,
                }
              }`,
            ),
          )
        }
        const expected = [
          { name: 'Everything', place: 0, current: true, focused: true },
          { name: 'Revenue only', place: 1, current: false, focused: false },
          { name: 'Weekly check', place: 2, current: false, focused: false },
        ]
        if (JSON.stringify(layouts) !== JSON.stringify(expected)) {
          throw new Error(`In ${where} the layout dialog lists ${JSON.stringify(layouts)}`)
        }
        // The stub's saved layout (stillstats#131): its "Rename" and "Delete" follow its button.
        const savedActions = await evaluate(`(() => {
          const buttons = [...(${layoutDialog}).querySelectorAll('button')]
          return ['Rename Weekly check', 'Delete Weekly check'].map((label) =>
            buttons.findIndex((each) => each.getAttribute('aria-label') === label))
        })()`)
        if (JSON.stringify(savedActions) !== JSON.stringify([3, 4])) {
          throw new Error(
            `In ${where} the saved layout's "Rename" and "Delete" sit at ${JSON.stringify(savedActions)}, not [3, 4]`,
          )
        }
        const outside = (await evaluate(`(() => {
          const dialog = ${layoutDialog}
          const width = document.documentElement.clientWidth
          const height = window.innerHeight
          return [dialog, ...dialog.querySelectorAll('button')]
            .map((each) => ({ name: each.getAttribute('role') ?? each.textContent.trim(), box: each.getBoundingClientRect() }))
            .filter(({ box }) => box.left < -0.5 || box.top < -0.5 || box.right > width + 0.5 || box.bottom > height + 0.5)
            .map(({ name, box }) => name + ' at ' + [box.left, box.top, box.right, box.bottom].map(Math.round).join(', '))
        })()`)) as string[]
        if (outside.length > 0) {
          throw new Error(`In ${where} these sit outside the window: ${outside.join('; ')}`)
        }
        const editButtons = (await evaluate(
          `[...(${layoutDialog}).querySelectorAll('button')].filter((each) => each.textContent.trim() === 'Edit layout').length`,
        )) as number
        if (editButtons !== (mode.phone ? 0 : 1)) {
          throw new Error(
            `In ${where} the layout dialog holds ${editButtons} "Edit layout" buttons, not ${mode.phone ? 0 : 1}`,
          )
        }

        await pressKey('Escape', 27)
        await waitFor(
          `!(${layoutDialog})`,
          `In ${where} Escape did not close the layout dialog`,
          30,
        )
        if ((await on(opener, 'function () { return document.activeElement === this }')) !== true) {
          throw new Error(
            `In ${where} after Escape focus is on ${await focusedRoleAndName()}, not on ${mode.phone ? '"Menu"' : '"Layout"'}`,
          )
        }
      })
    }
  } finally {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }],
    })
    await send('Page.navigate', { url: `${stub.origin}/app/` })
    await ready()
  }

  await walk('state: format set', async () => {
    await click(await control('radio', 'Shorts'))
    // The radio is Base UI's `<span role="radio">`, so its choice is `aria-checked`, and the route
    // change renders the group again, so the radio is found anew on each read.
    let checked = false
    for (let attempt = 0; attempt < 30 && !checked; attempt++) {
      const shorts = await control('radio', 'Shorts')
      checked =
        (await on(shorts, `function () { return this.getAttribute('aria-checked') }`)) === 'true'
      if (!checked) await delay(100)
    }
    if (!checked) throw new Error('The Shorts format did not take')
    await ready()
  })

  // happy-dom cannot show these, so the walk does, in Chrome (the Limits at the top of
  // apps/web/src/app-*.test.ts): the toast's centre is the screen's beside the open sidebar and the
  // collapsed one at 1280px, and beside the open one past the 2560px screen stop
  // (creator-analytics#508); the toast sits fixed at the bottom of the screen, opaque and bordered,
  // and above the account menu's open popup where the two meet on a short, narrow screen; a real
  // pointer on it reaches Base UI's hold, which pauses its wait; and its close button is on the
  // accessibility tree.
  await walk('state: toast shown', async () => {
    await send('Page.navigate', { url: `${stub.origin}/app/settings` })
    await ready()
    let notifications = ''
    /** Picks `currency`, a change, and waits for the toast it shows. */
    const showToast = async (currency: string) => {
      await pick(await control('combobox', 'Currency'), currency)
      notifications = await control('region', 'Notifications')
      for (let attempt = 0; attempt < 50; attempt++) {
        const shown = await on(
          notifications,
          `function () {
            return [...this.querySelectorAll('[role="status"]')].some((status) => status.textContent.trim() !== '')
          }`,
        )
        if (shown === true) return
        if (attempt === 49) throw new Error('No toast showed after the currency changed')
        await delay(100)
      }
    }
    await showToast('EUR')

    // The toast's centre against the screen's, beside the sidebar as it is. The success toast
    // closes after toastSeconds, so a toast gone by the read is shown again, by another currency.
    const currencies = ['GBP', 'JPY', 'CAD']
    const centredBeside = async (sidebar: string) => {
      const offCentre = async () =>
        (await on(
          notifications,
          `function () {
            const toast = this.querySelector('[role="dialog"]')
            if (!toast) return null
            const box = toast.getBoundingClientRect()
            const screen = document.querySelector('.signed-in-screen').getBoundingClientRect()
            return box.left + box.width / 2 - (screen.left + screen.width / 2)
          }`,
        )) as number | null
      let off = await offCentre()
      if (off === null) {
        await showToast(currencies.shift() ?? 'EUR')
        off = await offCentre()
      }
      if (off === null || Math.abs(off) >= 1) {
        throw new Error(`The toast's centre is ${off}px from the screen's, beside the ${sidebar}`)
      }
    }
    try {
      await centredBeside('open sidebar at 1280px')
      await click(await control('button', 'Collapse sidebar'))
      await controlOnceShown('button', 'Expand sidebar')
      await centredBeside('collapsed sidebar at 1280px')
      await click(await control('button', 'Expand sidebar'))
      await controlOnceShown('button', 'Collapse sidebar')
      // Past the screen stop, where the screen's extra width falls to its right.
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(2880), mobile: false })
      await centredBeside('open sidebar at 2880px')
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      const expand = await control('button', 'Expand sidebar').catch(() => null)
      if (expand) {
        await click(expand)
        await controlOnceShown('button', 'Collapse sidebar')
      }
    }
    // A toast shown anew, so the reads below have its whole wait.
    await showToast('AUD')

    // Fixed 1rem above the bottom of the screen (no safe area in a desktop window), the element at
    // its centre its own, its background colour opaque under the tint, as a canvas reads it.
    const place = (await on(
      notifications,
      `function () {
        const toast = this.querySelector('[role="dialog"]')
        const box = toast.getBoundingClientRect()
        const style = getComputedStyle(toast)
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        const canvas = document.createElement('canvas')
        canvas.width = 1
        canvas.height = 1
        const paint = canvas.getContext('2d')
        paint.fillStyle = style.backgroundColor
        paint.fillRect(0, 0, 1, 1)
        return {
          x,
          y,
          fixed: getComputedStyle(this).position === 'fixed',
          atTheBottom: Math.abs(document.documentElement.clientHeight - 16 - box.bottom) < 1,
          topmost: toast.contains(document.elementFromPoint(x, y)),
          opaque: paint.getImageData(0, 0, 1, 1).data[3] === 255,
          bordered: style.borderTopWidth === '1px' && style.borderTopStyle === 'solid',
        }
      }`,
    )) as { x: number; y: number } & Record<
      'fixed' | 'atTheBottom' | 'topmost' | 'opaque' | 'bordered',
      boolean
    >
    if (!place.fixed) throw new Error('The toast is not fixed on the screen')
    if (!place.atTheBottom) throw new Error('The toast is not 1rem above the bottom of the screen')
    if (!place.topmost) throw new Error('The toast is under another layer at its centre')
    if (!place.opaque) throw new Error("The toast's background is see-through")
    if (!place.bordered) throw new Error('The toast has no 1px border')

    // On a short, narrow screen, as a landscape phone's, the account menu's open popup reaches down
    // over the toast, and where the two meet the toast is the one on top.
    await send('Emulation.setDeviceMetricsOverride', { ...shortNarrow, mobile: false })
    const avatarAt = await centreOf(await control('button', settingsName))
    await pressAt(avatarAt.x, avatarAt.y)
    await waitFor(menuOpen, 'The account menu did not open with the toast shown', 30)
    const overlap = await on(
      notifications,
      `function () {
        const toast = this.querySelector('[role="dialog"]')
        const box = toast.getBoundingClientRect()
        const menu = document.querySelector('[role="menu"]').getBoundingClientRect()
        const left = Math.max(box.left, menu.left)
        const right = Math.min(box.right, menu.right)
        const top = Math.max(box.top, menu.top)
        const bottom = Math.min(box.bottom, menu.bottom)
        if (left >= right || top >= bottom) return 'apart ' + JSON.stringify({ box, menu })
        return toast.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
      }`,
    )
    if (typeof overlap === 'string') {
      throw new Error(`The account menu's popup does not reach the toast: ${overlap}`)
    }
    if (overlap !== true) throw new Error("The account menu's popup is over the toast")
    await pressKey('Escape', 27)
    await waitFor(menuClosed, 'The account menu did not close on Escape over the toast', 30)
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })

    await control('button', 'Close')

    // A real pointer on the toast expands Base UI's viewport, the state that pauses the wait.
    const { x, y } = place
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    let held = false
    for (let attempt = 0; attempt < 30 && !held; attempt++) {
      held =
        (await on(notifications, `function () { return this.hasAttribute('data-expanded') }`)) ===
        true
      if (!held) await delay(100)
    }
    if (!held) throw new Error('The pointer on the toast did not hold it')
    // Off the toast again, so no later step starts with the pointer on it.
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
  })

  // The stacked metric charts on TanStack Charts (creator-analytics#369). happy-dom lays nothing
  // out, so the library resolves no point there; these steps show, in Chrome, at the walk's wide
  // screen with all four charts chosen, RPM's included (creator-analytics#356): a real pointer on one chart shows a card for the same day
  // on every chart; Tab reaches each chart's slider and never the library's svg, the keys move the
  // card and its value text, only the focused chart's own live region speaks, and Escape clears
  // it; and a real tap places the card, which stays after the finger lifts, and a second tap moves
  // it; a pen moves the card as a mouse does, and a finger scroll that starts on a tapped chart
  // keeps its card (creator-analytics#396). The audience retention pair (creator-analytics#370)
  // shares one cursor of its own the same way, on the video position axis, and neither group's
  // cursor moves the other's; a real tap beside one of its points places the card on that point on
  // both, a second tap moves it (creator-analytics#390), and a finger scroll keeps it
  // (creator-analytics#396). Each slider is found by its role and its approved name
  // (`chartLabelOf`). Every sample video has a duration, so its retention pair sits beside the video
  // player and each name ends with the sentence on moving it (creator-analytics#646).
  const labelsOf = (headings: string[], more = '') =>
    headings.map((heading) => `${heading}. Use the arrow keys to read each point.${more}`)
  const stackedLabels = labelsOf([
    'Engaged views and views',
    'Watch hours',
    'Estimated revenue',
    'RPM',
  ])
  const retentionLabels = labelsOf(
    ['Audience retention', 'Relative retention'],
    ' Press Enter to move the video player to that point.',
  )
  const noPoint = 'No point selected'
  // One at a time: each find asks for the document anew, which drops the node ids of the last.
  async function slidersNamed(labels: string[]): Promise<string[]> {
    const sliders: string[] = []
    for (const label of labels) sliders.push(await control('slider', label))
    return sliders
  }
  const stackedSliders = () => slidersNamed(stackedLabels)
  /** A video's detail screen with the four stacked charts chosen, as the default shows one. */
  const stackedVideoAddress = `/app/videos/${encodeURIComponent(newestVideo.id)}?card=engagedViews,watchTime,revenue,rpm`
  const retentionSliders = () => slidersNamed(retentionLabels)

  /**
   * Each slider's value text, its value, the title of the card its chart shows (null with none),
   * and its own live region's text, read only from regions on the accessibility tree.
   */
  type SliderState = {
    valueText: string | null
    valueNow: string | null
    card: string | null
    spoken: string
  }
  const sliderStates = async (sliders: string[]) =>
    Promise.all(
      sliders.map(
        async (slider) =>
          (await on(
            slider,
            `function () {
              const card = this.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-title')
              const regions = [...this.parentElement.querySelectorAll('[aria-live]')].filter(
                (region) => !region.closest('[aria-hidden="true"]'),
              )
              return {
                valueText: this.getAttribute('aria-valuetext'),
                valueNow: this.getAttribute('aria-valuenow'),
                card: card ? card.textContent : null,
                spoken: regions.map((region) => region.textContent).join(''),
              }
            }`,
          )) as SliderState,
      ),
    )

  /**
   * Waits until every chart of a group shows a card for the same point, and returns their states.
   * The same point is the same value: neighbouring retention points of a short video can share a
   * time label, so the value text alone could not tell them apart.
   */
  async function samePointOnEvery(sliders: string[], what: string): Promise<SliderState[]> {
    let states: SliderState[] = []
    for (let attempt = 0; attempt < 30; attempt++) {
      states = await sliderStates(sliders)
      const [first] = states
      if (
        first?.valueNow &&
        states.every(
          ({ valueText, valueNow, card }) =>
            valueText !== noPoint && valueNow === first.valueNow && card === valueText,
        )
      ) {
        return states
      }
      await delay(100)
    }
    throw new Error(`${what}: ${JSON.stringify(states)}`)
  }

  async function noCardOnAny(sliders: string[], what: string): Promise<void> {
    for (let attempt = 0; attempt < 30; attempt++) {
      const states = await sliderStates(sliders)
      if (states.every(({ valueText, card }) => valueText === noPoint && card === null)) return
      await delay(100)
    }
    throw new Error(what)
  }

  /**
   * The point a share of the way across the slider's plot, at its middle, in the viewport, which
   * first scrolls the plot into its middle: the stacked charts reach below the walk's screen.
   */
  const across = async (slider: string, share: number) =>
    (await on(
      slider,
      `function () {
        this.scrollIntoView({ block: 'center' })
        const box = this.getBoundingClientRect()
        return { x: box.left + box.width * ${share}, y: box.top + box.height / 2 }
      }`,
    )) as { x: number; y: number }

  const isFocused = async (objectId: string) =>
    (await on(objectId, 'function () { return document.activeElement === this }')) === true

  /**
   * Each chart's approved name names one slider and nothing else: the library's svg, which carries
   * the same name, stays off the accessibility tree under its aria-hidden wrapper.
   */
  async function eachNamesOneSlider(labels: string[]): Promise<void> {
    for (const label of labels) {
      const { root } = (await send('DOM.getDocument', { depth: 0 })) as {
        root: { nodeId: number }
      }
      const { nodes } = (await send('Accessibility.queryAXTree', {
        nodeId: root.nodeId,
        accessibleName: label,
      })) as { nodes: { role?: { value?: string } }[] }
      const roles = nodes.map(({ role }) => role?.value)
      if (roles.join() !== 'slider') {
        throw new Error(`"${label}" names ${JSON.stringify(roles)}, not one slider`)
      }
    }
  }

  /**
   * A tap focuses the slider, never the library's svg inside it, so each chart of its group still
   * names one slider: the checks `state: stacked charts click` makes for a press, which the stacked
   * and retention tap steps make after each tap. `what` names the tap in the error.
   */
  async function tapLeavesFocusOnSlider(
    slider: string,
    labels: string[],
    what: string,
  ): Promise<void> {
    await eachNamesOneSlider(labels)
    const focus = await on(
      slider,
      `function () {
        const svg = this.querySelector('.cursor-plot-chart')
        return { slider: document.activeElement === this, svg: !!svg?.contains(document.activeElement) }
      }`,
    )
    if (JSON.stringify(focus) !== JSON.stringify({ slider: true, svg: false })) {
      throw new Error(`${what} left focus off the slider: ${JSON.stringify(focus)}`)
    }
  }

  await walk('state: stacked charts pointer', async () => {
    await send('Page.navigate', {
      url: `${stub.origin}${stackedVideoAddress}`,
    })
    await ready()
    const sliders = await stackedSliders()
    const [first] = sliders
    if (!first) throw new Error('No stacked chart')
    const at = await across(first, 0.3)
    // A real pointer arrives by moving, so it moves onto the plot from just left of it.
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x - 20, y: at.y })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y })
    await samePointOnEvery(
      sliders,
      'A pointer on one stacked chart did not show the same day on every one',
    )
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
    await noCardOnAny(sliders, 'The pointer leaving the stacked chart did not hide the cards')
  })

  await walk('state: stacked charts keys', async () => {
    const sliders = await stackedSliders()
    const [first, second] = sliders
    if (!first || !second) throw new Error('No two stacked charts')
    // The library's svg is under aria-hidden, so it names no second chart inside the slider.
    await eachNamesOneSlider(stackedLabels)

    await on(first, 'function () { document.activeElement?.blur(); window.scrollTo(0, 0) }')
    for (let tabs = 0; tabs < 80 && !(await isFocused(first)); tabs++) await pressKey('Tab', 9)
    if (!(await isFocused(first))) throw new Error('Tab did not reach the first stacked chart')

    /** Presses a key on the focused chart and checks its value and that only it speaks. */
    async function step(key: string, keyCode: number, valueNow: string): Promise<SliderState[]> {
      await pressKey(key, keyCode)
      const states = await samePointOnEvery(sliders, `${key} did not move the card on every chart`)
      const [focused, ...others] = states
      if (focused?.valueNow !== valueNow) {
        throw new Error(`${key} took the slider to ${focused?.valueNow}, not ${valueNow}`)
      }
      if (!focused.spoken || others.some(({ spoken }) => spoken !== '')) {
        throw new Error(`After ${key}, not only the focused chart spoke: ${JSON.stringify(states)}`)
      }
      return states
    }

    await step('ArrowRight', 39, '1')
    const second2 = await step('ArrowRight', 39, '2')
    const back = await step('ArrowLeft', 37, '1')
    if (back[0]?.valueText === second2[0]?.valueText) {
      throw new Error('ArrowLeft did not name another point')
    }
    await step(
      'End',
      35,
      String(await on(first, `function () { return this.getAttribute('aria-valuemax') }`)),
    )
    const home = await step('Home', 36, '1')
    if (home[0]?.valueText !== back[0]?.valueText)
      throw new Error('Home did not name the first point')

    // The next Tab lands on the second chart's slider, never on the library's svg between them.
    await pressKey('Tab', 9)
    if (!(await isFocused(second)))
      throw new Error('Tab from the first chart did not reach the second')
    await samePointOnEvery(sliders, 'Focus moving to the second chart lost the card')

    await pressKey('Escape', 27)
    await noCardOnAny(sliders, 'Escape did not clear the card')
    const cleared = await sliderStates(sliders)
    if (cleared.some(({ spoken }) => spoken !== '')) {
      throw new Error(`A live region still speaks after Escape: ${JSON.stringify(cleared)}`)
    }
  })

  // The library's pointer moving the card empties the live region a key step filled, so its values
  // never outlive the card that showed them (creator-analytics#343), on another chart too.
  await walk('state: stacked charts pointer after a key', async () => {
    const sliders = await stackedSliders()
    const [first, second] = sliders
    if (!first || !second) throw new Error('No two stacked charts')
    await on(first, 'function () { this.focus() }')
    await pressKey('ArrowRight', 39)
    const keyed = await samePointOnEvery(sliders, 'ArrowRight did not move the card on every chart')
    if (!keyed[0]?.spoken) throw new Error('ArrowRight on the first chart read nothing')

    const { x, y } = await across(second, 0.6)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 20, y })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    let states: SliderState[] = []
    for (let attempt = 0; attempt < 30; attempt++) {
      states = await samePointOnEvery(sliders, 'A pointer after a key step did not move the card')
      if (states[0]?.valueText !== keyed[0].valueText && states.every(({ spoken }) => !spoken)) {
        break
      }
      await delay(100)
    }
    if (states[0]?.valueText === keyed[0].valueText) {
      throw new Error('The pointer on the second chart did not move the card off the key step')
    }
    if (states.some(({ spoken }) => spoken !== '')) {
      throw new Error(`A key step's values outlived the pointer: ${JSON.stringify(states)}`)
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
    await on(first, 'function () { this.blur() }')
    await noCardOnAny(sliders, 'Focus and the pointer leaving did not hide the cards')
  })

  /** A real pointer onto a share of the way across the slider's plot, from just left of it. */
  async function pointAcross(slider: string, share: number): Promise<void> {
    const { x, y } = await across(slider, share)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 20, y })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  }

  /** The pointer off every chart, at the page's top left corner. */
  const pointerAway = () => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })

  // creator-analytics#370: a pointer on either retention chart shows a card on both, at the same
  // point of the video, and moves both from the other; the pointer leaving hides both.
  await walk('state: retention charts pointer', async () => {
    const sliders = await retentionSliders()
    const [watching, relative] = sliders
    if (!watching || !relative) throw new Error('No two retention charts')
    await pointAcross(watching, 0.3)
    const onWatching = await samePointOnEvery(
      sliders,
      'A pointer on the audience retention chart did not show the same point on both',
    )
    await pointAcross(relative, 0.6)
    let onRelative: SliderState[] = []
    for (let attempt = 0; attempt < 30; attempt++) {
      onRelative = await samePointOnEvery(
        sliders,
        'A pointer on the relative retention chart did not show the same point on both',
      )
      if (Number(onRelative[0]?.valueNow) > Number(onWatching[0]?.valueNow)) break
      await delay(100)
    }
    if (Number(onRelative[0]?.valueNow) <= Number(onWatching[0]?.valueNow)) {
      throw new Error(
        `A pointer further along the relative retention chart did not move both cards: ${onWatching[0]?.valueNow} then ${onRelative[0]?.valueNow}`,
      )
    }
    await pointerAway()
    await noCardOnAny(sliders, 'The pointer leaving the retention charts did not hide the cards')
  })

  // creator-analytics#370: the keys on either retention chart move both cards, and only the
  // focused chart's own live region speaks; Escape clears both.
  await walk('state: retention charts keys', async () => {
    const sliders = await retentionSliders()
    const [watching, relative] = sliders
    if (!watching || !relative) throw new Error('No two retention charts')
    // The library's svg is under aria-hidden, so it names no second chart inside the slider.
    await eachNamesOneSlider(retentionLabels)

    /** Presses a key on the focused chart, `focused` of the pair, and checks only it speaks. */
    async function step(
      focused: number,
      key: string,
      keyCode: number,
      valueNow: string,
    ): Promise<SliderState[]> {
      await pressKey(key, keyCode)
      const states = await samePointOnEvery(sliders, `${key} did not move both retention cards`)
      if (states[focused]?.valueNow !== valueNow) {
        throw new Error(`${key} took the slider to ${states[focused]?.valueNow}, not ${valueNow}`)
      }
      if (
        !states[focused]?.spoken ||
        states.some(({ spoken }, index) => index !== focused && spoken !== '')
      ) {
        throw new Error(`After ${key}, not only the focused chart spoke: ${JSON.stringify(states)}`)
      }
      return states
    }

    await on(watching, 'function () { this.focus() }')
    if (!(await isFocused(watching))) throw new Error('The audience retention chart took no focus')
    await step(0, 'ArrowRight', 39, '1')
    await step(0, 'ArrowRight', 39, '2')
    await step(0, 'ArrowLeft', 37, '1')
    await step(
      0,
      'End',
      35,
      String(await on(watching, `function () { return this.getAttribute('aria-valuemax') }`)),
    )
    await step(0, 'Home', 36, '1')

    // Focus moving to the other chart of the pair keeps the card, and its keys move both.
    await on(relative, 'function () { this.focus() }')
    if (!(await isFocused(relative))) throw new Error('The relative retention chart took no focus')
    await samePointOnEvery(sliders, 'Focus moving to the relative retention chart lost the card')
    await step(1, 'ArrowRight', 39, '2')

    await pressKey('Escape', 27)
    await noCardOnAny(sliders, 'Escape did not clear the retention cards')
    const cleared = await sliderStates(sliders)
    if (cleared.some(({ spoken }) => spoken !== '')) {
      throw new Error(`A live region still speaks after Escape: ${JSON.stringify(cleared)}`)
    }
    await on(relative, 'function () { this.blur() }')
  })

  // creator-analytics#370: the retention pair's cursor is its own. A pointer on a retention chart
  // moves no stacked chart's card, and a pointer on a stacked chart moves no retention card.
  await walk('state: retention and stacked charts apart', async () => {
    const retention = await retentionSliders()
    const stacked = await stackedSliders()
    const [watching] = retention
    const [first] = stacked
    if (!watching || !first) throw new Error('No retention chart and stacked chart')

    /** Throws unless every chart of a group reads no point and shows no card. */
    async function noPointOn(sliders: string[], what: string): Promise<void> {
      const states = await sliderStates(sliders)
      if (states.some(({ valueText, card }) => valueText !== noPoint || card !== null)) {
        throw new Error(`${what}: ${JSON.stringify(states)}`)
      }
    }

    await pointAcross(watching, 0.3)
    await samePointOnEvery(retention, 'A pointer on the retention chart showed no card on both')
    await noPointOn(stacked, 'A pointer on the retention chart moved the stacked charts')
    await pointerAway()
    await noCardOnAny(retention, 'The pointer leaving the retention chart did not hide its cards')

    await pointAcross(first, 0.3)
    await samePointOnEvery(stacked, 'A pointer on the stacked chart showed no card on every one')
    await noPointOn(retention, 'A pointer on the stacked chart moved the retention charts')
    await pointerAway()
    await noCardOnAny(stacked, 'The pointer leaving the stacked chart did not hide its cards')
  })

  // creator-analytics#396: a pen moves the card through the library's pointer, and its leaving
  // clears it, as a mouse's does (`state: stacked charts pointer`): the plot stops only a finger's
  // moves. Before the first tap, on a screen no touch has reached yet.
  await walk('state: stacked charts pen', async () => {
    const sliders = await stackedSliders()
    const [, second] = sliders
    if (!second) throw new Error('No second stacked chart')

    /** A pen onto a share of the way across the second plot, from just left of it. */
    async function penAcross(share: number): Promise<SliderState[]> {
      const { x, y } = await across(second as string, share)
      for (const at of [x - 20, x]) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at, y, pointerType: 'pen' })
      }
      return samePointOnEvery(sliders, `A pen ${share * 100}% across did not show a card`)
    }
    const near = await penAcross(0.15)
    let far: SliderState[] = []
    for (let attempt = 0; attempt < 30; attempt++) {
      far = await penAcross(0.85)
      if (Number(far[1]?.valueNow) > Number(near[1]?.valueNow)) break
      await delay(100)
    }
    if (Number(far[1]?.valueNow) <= Number(near[1]?.valueNow)) {
      throw new Error(
        `A pen further along did not move the card: ${near[1]?.valueNow} then ${far[1]?.valueNow}`,
      )
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1, pointerType: 'pen' })
    await noCardOnAny(sliders, 'The pen leaving the stacked chart did not hide the cards')
  })

  // A tap places the card, and a second tap further along moves it. After each, focus is on the
  // tapped slider and nowhere inside its svg, so each stacked chart names one slider
  // (creator-analytics#398), as `state: retention charts tap` checks.
  await walk('state: stacked charts tap', async () => {
    const sliders = await stackedSliders()
    const [, second] = sliders
    if (!second) throw new Error('No second stacked chart')
    await on(second, 'function () { this.blur() }')
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      async function tap(share: number): Promise<SliderState[]> {
        const { x, y } = await across(second as string, share)
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        // The card stays after the finger lifts.
        await delay(settleMs)
        const states = await samePointOnEvery(
          sliders,
          `A tap ${share * 100}% across did not keep a card`,
        )
        await tapLeavesFocusOnSlider(
          second as string,
          stackedLabels,
          `A tap ${share * 100}% across`,
        )
        return states
      }
      const placed = await tap(0.15)
      const moved = await tap(0.85)
      if (Number(moved[1]?.valueNow) <= Number(placed[1]?.valueNow)) {
        throw new Error(
          `A second tap further along did not move the card: ${placed[1]?.valueNow} then ${moved[1]?.valueNow}`,
        )
      }
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  /** A finger lifted where it lands, as a tap: the card it places stays after the finger lifts. */
  async function tapAt({ x, y }: { x: number; y: number }): Promise<void> {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await delay(settleMs)
  }

  /**
   * A finger scroll that starts on a plot (creator-analytics#396): the finger lands at `from`, then
   * travels up the page by 150 pixels and across to `toX` in small moves, as a thumb scrolling the
   * page does, and lifts. With no `touch-action` on the plot the browser takes the pan, which ends
   * the finger's pointer with a `pointercancel`; the travel across moves the library's pointer even
   * where the browser never cancels it.
   */
  async function dragFrom(from: { x: number; y: number }, toX: number): Promise<void> {
    const moves = 10
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let move = 1; move <= moves; move++) {
      const x = from.x + ((toX - from.x) * move) / moves
      const y = from.y - (150 * move) / moves
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      await delay(16)
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await delay(settleMs)
  }

  /** Throws unless every chart of a group still shows the card at the point `valueNow`. */
  async function cardStaysAt(sliders: string[], valueNow: string, what: string): Promise<void> {
    const states = await samePointOnEvery(sliders, `${what} cleared the card`)
    if (!states.every((state) => state.valueNow === valueNow)) {
      throw new Error(`${what} moved the card off point ${valueNow}: ${JSON.stringify(states)}`)
    }
  }

  // creator-analytics#396: a finger scroll that starts on a stacked chart keeps the card the tap
  // placed, as the hand-written charts did: a finger's moves and the cancel that ends its pan never
  // reach the library's pointer.
  await walk('state: stacked charts touch drag', async () => {
    const sliders = await stackedSliders()
    const [, second] = sliders
    if (!second) throw new Error('No second stacked chart')
    await on(second, 'function () { this.blur() }')
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      const from = await across(second, 0.15)
      await tapAt(from)
      const [, tapped] = await samePointOnEvery(sliders, 'A tap 15% across did not keep a card')
      const valueNow = tapped?.valueNow
      if (!valueNow) throw new Error('A tap 15% across read no point')
      const to = await across(second, 0.85)
      await dragFrom(from, to.x)
      await cardStaysAt(sliders, valueNow, 'A finger scroll that starts on a stacked chart')
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  // creator-analytics#390: a tap on the audience retention chart places the card on the point
  // nearest it, on both charts of the pair, and a second tap moves it. A retention point's x is its
  // share of the video (`elapsedVideoTimeRatio`) on a domain of the whole video with no margin, so
  // the walk reads the points from the stub over HTTP, as the app does, to know where each sits.
  const retentionRatios = (
    (await (
      await fetch(
        `${stub.origin}/api/channels/${sampleChannel.id}/videos/${encodeURIComponent(newestVideo.id)}`,
      )
    ).json()) as VideoDetailAnswer
  ).audienceRetention.map(({ elapsedVideoTimeRatio }) => elapsedVideoTimeRatio)

  /**
   * A tap's place a quarter of a point's step to one side of the point at `target`, the side on
   * which rounding down (left) or up (right) would pick its neighbour, at the plot's middle, which
   * first scrolls the plot into its middle. It returns the value the slider names there: the
   * nearest point by x, which must be the target, at least 2 pixels nearer than the next nearest.
   * A quarter, not a third, since from 60rem the video player takes a column beside the pair
   * (creator-analytics#648), and at 1280px a third of the narrower plot's step is under that.
   */
  async function retentionTapAt(slider: string, target: number, side: -1 | 1) {
    const box = (await on(
      slider,
      `function () {
        this.scrollIntoView({ block: 'center' })
        const { left, top, width, height } = this.getBoundingClientRect()
        return { left, top, width, height }
      }`,
    )) as { left: number; top: number; width: number; height: number }
    const xs = retentionRatios.map((ratio) => box.left + box.width * ratio)
    const at = xs[target]
    const beside = xs[target + side]
    if (at === undefined || beside === undefined) {
      throw new Error(`No retention point ${target + 1} with a neighbour on its ${side} side`)
    }
    const x = at + (beside - at) / 4
    const [nearest, next] = xs
      .map((pointX, index) => ({ index, away: Math.abs(pointX - x) }))
      .sort((a, b) => a.away - b.away)
    if (nearest?.index !== target || !next || next.away - nearest.away < 2) {
      throw new Error(
        `A tap at ${x} is not clearly nearest retention point ${target + 1}: ${JSON.stringify({ nearest, next })}`,
      )
    }
    return { x, y: box.top + box.height / 2, valueNow: String(target + 1) }
  }

  await walk('state: retention charts tap', async () => {
    const count = retentionRatios.length
    if (count < 2) throw new Error(`The sample's retention has ${count} points, not two or more`)
    const sliders = await retentionSliders()
    const [watching] = sliders
    if (!watching) throw new Error('No audience retention chart')
    await on(watching, 'function () { document.activeElement?.blur() }')
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      /** Taps the watching chart beside a point, and waits until both charts show that point. */
      async function tap(target: number, side: -1 | 1): Promise<void> {
        const { x, y, valueNow } = await retentionTapAt(watching as string, target, side)
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        // The card stays after the finger lifts.
        await delay(settleMs)
        let states: SliderState[] = []
        for (let attempt = 0; attempt < 30; attempt++) {
          states = await samePointOnEvery(
            sliders,
            `A tap beside retention point ${valueNow} did not keep a card on both charts`,
          )
          if (states.every((state) => state.valueNow === valueNow)) break
          await delay(100)
        }
        if (!states.every((state) => state.valueNow === valueNow)) {
          throw new Error(
            `A tap beside retention point ${valueNow} did not place the card there on both charts: ${JSON.stringify(states)}`,
          )
        }
        await tapLeavesFocusOnSlider(
          watching as string,
          retentionLabels,
          `A tap beside retention point ${valueNow}`,
        )
      }
      // About a fifth and four fifths of the way along, each a quarter of a step to the side on
      // which rounding the share to a point would pick the neighbour.
      const first = Math.min(count - 1, Math.max(1, Math.round(count * 0.2) - 1))
      const second = Math.min(count - 2, Math.max(0, Math.round(count * 0.8) - 1))
      if (first === second) throw new Error(`${count} retention points leave no two places to tap`)
      await tap(first, -1)
      await tap(second, 1)
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  // creator-analytics#396: a finger scroll that starts on the audience retention chart keeps the
  // card the tap placed, on both charts of the pair.
  await walk('state: retention charts touch drag', async () => {
    const count = retentionRatios.length
    const target = Math.min(count - 1, Math.max(1, Math.round(count * 0.2) - 1))
    const sliders = await retentionSliders()
    const [watching] = sliders
    if (!watching) throw new Error('No audience retention chart')
    await on(watching, 'function () { document.activeElement?.blur() }')
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      const { x, y, valueNow } = await retentionTapAt(watching, target, -1)
      await tapAt({ x, y })
      await cardStaysAt(sliders, valueNow, `A tap beside retention point ${valueNow}`)
      const to = await across(watching, 0.85)
      await dragFrom({ x, y }, to.x)
      await cardStaysAt(sliders, valueNow, 'A finger scroll that starts on a retention chart')
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  // The launch chart on TanStack Charts (creator-analytics#371), on the channel screen in the first
  // 28 days after publish, where the sample's 10 newest videos draw 10 lines, most of them partial.
  // happy-dom lays nothing out, so the library resolves no point there (apps/web/src/app-*.test.ts);
  // these steps show, in Chrome: a real pointer selects the nearest line and day, marks that
  // video's list row, and its leaving clears both; the nearest is by pixels in both directions, so
  // a point a day to the side beats a nearer day's column, and a partial line's last point stays
  // reachable just past its end; a pointer after a key step empties the live region
  // (creator-analytics#343); Tab reaches the slider and never the library's svg, up and down
  // step between videos, Home and End go to the ends of the selected line, only the chart's own
  // live region speaks, and Escape clears it; and a real tap places the card, which stays after the
  // finger lifts, a second tap moves it, and a finger scroll that starts on it keeps it
  // (creator-analytics#396). The slider is found by its role and its approved name
  // (`launchChartText.label`, hand-copied). The walk reads the page's rows from the stub over HTTP,
  // as the app does, to know where each line's days sit.
  const launchLabel =
    "Engaged views in each video's first days. Use the left and right arrow keys to read each day, and the up and down arrow keys to choose a video."
  const launchDays = 28
  const launchAddress = '/app/?window=first28&format=all&sort=-publishedAt&pageSize=10&chart=daily'
  const launchList = (await (
    await fetch(
      `${stub.origin}/api/channels/${sampleChannel.id}/videos?window=first28&format=all&sort=-publishedAt&page=1&pageSize=10`,
    )
  ).json()) as VideoListAnswer
  // The lines the chart draws, in the page's order: the first 10 rows with a processed day.
  const launchLines = launchList.videos
    .slice(0, 10)
    .flatMap(({ title, engagedViewsByDay }) =>
      engagedViewsByDay && engagedViewsByDay.length > 0 ? [{ title, days: engagedViewsByDay }] : [],
    )
  const launchSlider = () => control('slider', launchLabel)

  /**
   * The slider's value text and value, the heading of the card on view (null with none), the
   * titles of the marked list rows, and the text of each live region of the launch chart's section
   * on the accessibility tree: its own, as the library tooltip's sits under aria-hidden.
   */
  type LaunchState = {
    valueText: string | null
    valueNow: string | null
    card: string | null
    marked: string[]
    spoken: string[]
  }
  const launchStateOf = async (slider: string) =>
    (await on(
      slider,
      `function () {
        const card = this.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-title')
        const regions = [...this.closest('section').querySelectorAll('[aria-live]')].filter(
          (region) => !region.closest('[aria-hidden="true"]'),
        )
        return {
          valueText: this.getAttribute('aria-valuetext'),
          valueNow: this.getAttribute('aria-valuenow'),
          card: card ? card.textContent : null,
          marked: [...document.querySelectorAll('tr.video-list-row-marked')].map(
            (row) => row.querySelector('a')?.textContent ?? '',
          ),
          spoken: regions.map((region) => region.textContent),
        }
      }`,
    )) as LaunchState

  /** Waits until the launch chart's state passes `check`, and returns it. */
  async function launchStateWhere(
    slider: string,
    check: (state: LaunchState) => boolean,
    what: string,
  ): Promise<LaunchState> {
    let state = await launchStateOf(slider)
    for (let attempt = 0; attempt < 30 && !check(state); attempt++) {
      await delay(100)
      state = await launchStateOf(slider)
    }
    if (!check(state)) throw new Error(`${what}: ${JSON.stringify(state)}`)
    return state
  }

  /** Whether the card's heading names the day, with or without its partial wording. */
  const cardNames = (card: string | null, day: number) => card?.split(' (')[0] === `Day ${day}`

  /** Whether the chart shows a line's day: the value text, the card, the row mark and the value. */
  const showsLaunch =
    (line: number, day: number) =>
    ({ valueText, valueNow, card, marked }: LaunchState) => {
      const title = launchLines[line]?.title
      return (
        valueText === title &&
        valueNow === String(day) &&
        cardNames(card, day) &&
        marked.length === 1 &&
        marked[0] === title
      )
    }

  /** Whether the chart shows no card, reads no point, and marks no row. */
  const showsNoLaunch = ({ valueText, card, marked }: LaunchState) =>
    valueText === noPoint && card === null && marked.length === 0

  /**
   * The point in the viewport at a day of the window, from its left edge, and a share of the way
   * down the plot, which first scrolls the plot into its middle.
   */
  const launchPointAt = async (slider: string, day: number, down: number) =>
    (await on(
      slider,
      `function () {
        this.scrollIntoView({ block: 'center' })
        const box = this.getBoundingClientRect()
        return {
          x: box.left + (box.width * ${day - 1}) / ${launchDays - 1},
          y: box.top + box.height * ${down},
        }
      }`,
    )) as { x: number; y: number }

  await walk('state: launch chart pointer', async () => {
    await send('Page.navigate', { url: `${stub.origin}${launchAddress}` })
    await ready()
    if (launchLines.length < 2) throw new Error('The sample draws fewer than two launch lines')
    // The highest drawn day sits at the plot's top edge, nearest a pointer there. It must be one
    // video's day and no other's, or the nearest line would be a tie.
    const top = Math.max(...launchLines.flatMap(({ days }) => days))
    const highest = launchLines.flatMap(({ days }, line) =>
      days.flatMap((value, index) => (value === top ? [{ line, day: index + 1 }] : [])),
    )
    const [peak] = highest
    if (!peak || highest.length !== 1) {
      throw new Error(`The highest launch day is not one video's: ${JSON.stringify(highest)}`)
    }
    const slider = await launchSlider()
    const at = await launchPointAt(slider, peak.day, 0.02)
    // A real pointer arrives by moving, so it moves onto the plot from just below the point.
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y + 40 })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y })
    await launchStateWhere(
      slider,
      showsLaunch(peak.line, peak.day),
      `A pointer at the highest day did not select ${launchLines[peak.line]?.title} on Day ${peak.day}`,
    )
    // With ten rows the card is taller than the plot, so it sits under the plot, off the lines.
    const under = await on(
      slider,
      `function () {
        const card = this.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-card')
        return card ? card.getBoundingClientRect().top - this.getBoundingClientRect().bottom : null
      }`,
    )
    if (typeof under !== 'number' || under < 0) {
      throw new Error(`The launch chart's card is not under its plot: ${under}`)
    }
    await pointerAway()
    await launchStateWhere(
      slider,
      showsNoLaunch,
      'The pointer leaving the launch chart left a card',
    )

    // A key step announces in the chart's own live region; a pointer selection empties it.
    await on(slider, 'function () { this.focus() }')
    await pressKey('ArrowDown', 40)
    const keyed = await launchStateWhere(
      slider,
      (state) => showsLaunch(0, 1)(state) && state.spoken.join('') !== '',
      'ArrowDown on the launch chart did not announce the first video',
    )
    if (keyed.spoken.filter((text) => text !== '').length !== 1) {
      throw new Error(`Not only the launch chart's own live region spoke: ${JSON.stringify(keyed)}`)
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y + 40 })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y })
    await launchStateWhere(
      slider,
      (state) => showsLaunch(peak.line, peak.day)(state) && state.spoken.join('') === '',
      "A pointer after a key step did not empty the launch chart's live region",
    )
    await pointerAway()
    await on(slider, 'function () { this.blur() }')
    await launchStateWhere(slider, showsNoLaunch, 'Focus and the pointer leaving left a card')
  })

  // stillstats#384: on a layout of the engaged views card alone, which shows no average view
  // duration note above the list, the launch chart's card under its plot reaches over the video
  // list's heading row, and the list paints over none of it. The card takes no pointer events, so
  // the step gives it them for the hit test alone.
  await walk("state: the launch chart's card paints over the video list", async () => {
    const { layout } = (await (await fetch(`${stub.origin}/api/me/preferences`)).json()) as {
      layout: object
    }
    const putLayout = (value: object) =>
      fetch(`${stub.origin}/api/me/preferences`, {
        method: 'PUT',
        body: JSON.stringify({ layout: value }),
      })
    await putLayout({ ...layout, cards: [{ type: 'engagedViews', width: 4 }] })
    try {
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      await send('Page.navigate', { url: `${stub.origin}${launchAddress}` })
      await ready()
      const slider = await launchSlider()
      const at = await launchPointAt(slider, 1, 0.5)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y + 40 })
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y })
      await launchStateWhere(slider, (state) => state.card !== null, 'The pointer showed no card')
      const hoverCard = `document.querySelector('.launch-chart .ts-chart-tooltip')`
      const cardPointerEvents = (value: string) =>
        evaluate(
          `for (const each of [${hoverCard}, ...${hoverCard}.querySelectorAll('*')]) each.style.pointerEvents = '${value}'`,
        )
      await cardPointerEvents('auto')
      const covered = (await evaluate(`(() => {
        const card = ${hoverCard}
        const list = document.querySelector('.video-list-scroll')
        const cardBox = card.getBoundingClientRect()
        const listBox = list.getBoundingClientRect()
        const top = Math.max(cardBox.top, listBox.top)
        const bottom = Math.min(cardBox.bottom, listBox.bottom)
        if (bottom - top < 2) return { reach: Math.round(cardBox.bottom - listBox.top), at: null }
        for (let x = cardBox.left + 1; x < cardBox.right - 1; x += 4) {
          for (let y = top + 1; y < bottom - 1; y += 4) {
            const shown = document.elementFromPoint(x, y)
            if (card.contains(shown)) continue
            const text = (shown?.textContent ?? '').trim().slice(0, 40)
            const where = Math.round(x) + ', ' + Math.round(y)
            const what = String(shown?.tagName).toLowerCase() + ' "' + text + '"'
            return { reach: Math.round(cardBox.bottom - listBox.top), at: where + ': ' + what }
          }
        }
        return { reach: Math.round(cardBox.bottom - listBox.top), at: null }
      })()`)) as { reach: number; at: string | null }
      await cardPointerEvents('')
      await pointerAway()
      if (covered.reach < 2) {
        throw new Error(
          `The launch chart's card does not reach over the video list: its bottom is ${-covered.reach}px above it`,
        )
      }
      if (covered.at !== null) {
        throw new Error(`The video list paints over the launch chart's card at ${covered.at}`)
      }
    } finally {
      await putLayout(layout)
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  /** A drawn point of the launch chart, by its line and its day, where the plot lays it out. */
  type LaunchPointAt = { line: number; day: number; x: number; y: number }

  /**
   * The launch chart's plot box in the viewport, which first scrolls the plot into its middle, and
   * each drawn point in it: the window's days across it, and zero to the highest drawn day up it.
   */
  async function launchPointsIn(slider: string) {
    const box = (await on(
      slider,
      `function () {
        this.scrollIntoView({ block: 'center' })
        const { left, top, width, height } = this.getBoundingClientRect()
        return { left, top, width, height }
      }`,
    )) as { left: number; top: number; width: number; height: number }
    const top = Math.max(...launchLines.flatMap(({ days }) => days))
    const points = launchLines.flatMap(({ days }, line) =>
      days.map(
        (value, index): LaunchPointAt => ({
          line,
          day: index + 1,
          x: box.left + (box.width * index) / (launchDays - 1),
          y: box.top + box.height * (1 - value / top),
        }),
      ),
    )
    return { box, points }
  }

  /**
   * The drawn point nearest (x, y) by its distance in pixels in both directions, and how much
   * nearer it is than the next nearest, so a pointer is only placed where the answer is clear.
   */
  function nearestLaunchPoint(points: LaunchPointAt[], x: number, y: number) {
    let nearest: LaunchPointAt | undefined
    let first = Number.POSITIVE_INFINITY
    let second = Number.POSITIVE_INFINITY
    for (const point of points) {
      const away = Math.hypot(point.x - x, point.y - y)
      if (away < first) {
        second = first
        first = away
        nearest = point
      } else if (away < second) second = away
    }
    return { nearest, margin: second - first }
  }

  /** Moves a real pointer onto (x, y) and waits until the chart shows that line's day. */
  async function launchPointerSelects(
    slider: string,
    { x, y, line, day }: LaunchPointAt,
    what: string,
  ): Promise<void> {
    await pointerAway()
    await launchStateWhere(slider, showsNoLaunch, `Before ${what}, a card stayed`)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + 4 })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await launchStateWhere(
      slider,
      showsLaunch(line, day),
      `${what} at ${JSON.stringify({ x, y })} did not select ${launchLines[line]?.title} on Day ${day}`,
    )
  }

  await walk('state: launch chart nearest point', async () => {
    const slider = await launchSlider()
    const { box, points } = await launchPointsIn(slider)
    const step = box.width / (launchDays - 1)

    // A pointer between two days, at least 3 pixels nearer one day's column, whose nearest point in
    // both directions sits on the other day, at least 3 pixels nearer than any other: it selects
    // that point, never one on the nearer column. The clearest such place on the plot is taken,
    // off the bottom edge, where a pointer may fall just outside the plot.
    let between: { pointer: LaunchPointAt; margin: number } | undefined
    for (let x = Math.ceil(box.left + 1); x < box.left + box.width - 1; x++) {
      const column = Math.round((x - box.left) / step)
      const columnAway = Math.abs(box.left + column * step - x)
      for (let y = Math.ceil(box.top + 1); y < box.top + box.height - 2; y++) {
        const { nearest, margin } = nearestLaunchPoint(points, x, y)
        if (!nearest || nearest.day === column + 1 || margin < 3) continue
        if (Math.abs(nearest.x - x) - columnAway < 3) continue
        if (!between || margin > between.margin) between = { pointer: { ...nearest, x, y }, margin }
      }
    }
    if (!between) throw new Error('The sample has no place nearest a point off the nearest day')
    await launchPointerSelects(slider, between.pointer, 'A pointer nearer another day')

    // Just past a partial line's end, at least 2 pixels past its last point, where complete lines
    // run on beside it: a pointer whose nearest point is that last point, at least a pixel nearer
    // than any other, selects it. The place nearest the end within half a day of it is taken.
    let pastEnd: { pointer: LaunchPointAt; away: number } | undefined
    for (const end of points) {
      const days = launchLines[end.line]?.days ?? []
      if (days.length === launchDays || end.day !== days.length) continue
      for (let x = Math.ceil(end.x + 2); x < end.x + step / 2; x++) {
        for (let y = Math.ceil(box.top + 1); y < box.top + box.height - 2; y++) {
          const { nearest, margin } = nearestLaunchPoint(points, x, y)
          if (nearest !== end || margin < 1) continue
          const away = Math.hypot(end.x - x, end.y - y)
          if (!pastEnd || away < pastEnd.away) pastEnd = { pointer: { ...end, x, y }, away }
        }
      }
    }
    if (!pastEnd) throw new Error("The sample has no partial line's end a pointer can reach")
    await launchPointerSelects(slider, pastEnd.pointer, "A pointer just past a partial line's end")

    await pointerAway()
    await launchStateWhere(slider, showsNoLaunch, 'The pointer leaving left a card')
  })

  await walk('state: launch chart keys', async () => {
    const slider = await launchSlider()
    // The library's svg is under aria-hidden, so it names no second chart inside the slider.
    await eachNamesOneSlider([launchLabel])

    await on(slider, 'function () { document.activeElement?.blur(); window.scrollTo(0, 0) }')
    for (let tabs = 0; tabs < 80 && !(await isFocused(slider)); tabs++) await pressKey('Tab', 9)
    if (!(await isFocused(slider))) throw new Error('Tab did not reach the launch chart')

    /** Presses a key and checks the chart shows the line's day and only its own region speaks. */
    async function step(key: string, keyCode: number, line: number, day: number): Promise<void> {
      await pressKey(key, keyCode)
      const state = await launchStateWhere(
        slider,
        (shown) => showsLaunch(line, day)(shown) && shown.spoken.join('') !== '',
        `${key} did not select ${launchLines[line]?.title} on Day ${day}`,
      )
      if (state.spoken.filter((text) => text !== '').length !== 1) {
        throw new Error(
          `After ${key}, not only the chart's own region spoke: ${JSON.stringify(state)}`,
        )
      }
    }

    const firstEnd = launchLines[0]?.days.length ?? 0
    await step('ArrowDown', 40, 0, 1)
    await step('ArrowDown', 40, 1, 1)
    await step('ArrowUp', 38, 0, 1)
    await step('End', 35, 0, firstEnd)
    await step('Home', 36, 0, 1)

    await pressKey('Escape', 27)
    const cleared = await launchStateWhere(slider, showsNoLaunch, 'Escape did not clear the card')
    if (cleared.spoken.some((text) => text !== '')) {
      throw new Error(`A live region still speaks after Escape: ${JSON.stringify(cleared)}`)
    }

    // The next Tab leaves the chart, never landing on the library's svg inside it.
    await pressKey('Tab', 9)
    const inside = await on(
      slider,
      'function () { return this === document.activeElement || this.contains(document.activeElement) }',
    )
    if (inside !== false) throw new Error('Tab from the launch chart stayed inside it')
  })

  await walk('state: launch chart tap', async () => {
    const slider = await launchSlider()
    await on(slider, 'function () { this.blur() }')
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      async function tap(day: number): Promise<LaunchState> {
        const { x, y } = await launchPointAt(slider, day, 0.5)
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        // The card stays after the finger lifts.
        await delay(settleMs)
        return launchStateWhere(
          slider,
          ({ valueText, card, marked }) =>
            valueText !== noPoint && card !== null && marked[0] === valueText,
          `A tap on Day ${day} did not keep a card`,
        )
      }
      const placed = await tap(4)
      const moved = await tap(24)
      if (placed.valueText === moved.valueText && placed.valueNow === moved.valueNow) {
        throw new Error(`A second tap did not move the card: ${JSON.stringify({ placed, moved })}`)
      }
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  // creator-analytics#396: a finger scroll that starts on the launch chart keeps the card and the
  // marked row the tap placed. The launch chart's touch path is the app's own (its definition turns
  // the library's pointer off), so this pins what the stacked and retention steps fix.
  await walk('state: launch chart touch drag', async () => {
    const slider = await launchSlider()
    await on(slider, 'function () { this.blur() }')
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      const from = await launchPointAt(slider, 4, 0.5)
      await tapAt(from)
      const tapped = await launchStateWhere(
        slider,
        ({ valueText, card, marked }) =>
          valueText !== noPoint && card !== null && marked[0] === valueText,
        'A tap on Day 4 did not keep a card',
      )
      const to = await launchPointAt(slider, 24, 0.5)
      await dragFrom(from, to.x)
      const same = ({ valueText, valueNow, card, marked }: LaunchState) =>
        valueText === tapped.valueText &&
        valueNow === tapped.valueNow &&
        card === tapped.card &&
        JSON.stringify(marked) === JSON.stringify(tapped.marked)
      await launchStateWhere(
        slider,
        same,
        'A finger scroll that starts on the launch chart moved or cleared the card',
      )
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  // A real mouse click on a plot focuses its slider, never the library's svg inside it: Chrome
  // drops the aria-hidden of a focused element's ancestors and keeps it dropped after focus leaves,
  // which would name the chart a second time and open the library tooltip's live region. Late, so
  // that a failure here leaves no earlier step's accessibility tree changed; the one step after it
  // loads the screen afresh.
  await walk('state: stacked charts click', async () => {
    await send('Page.navigate', {
      url: `${stub.origin}${stackedVideoAddress}`,
    })
    await ready()
    const sliders = await stackedSliders()
    const [first] = sliders
    if (!first) throw new Error('No stacked chart')
    await on(first, 'function () { document.activeElement?.blur() }')
    const { x, y } = await across(first, 0.3)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 20, y })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    const press = { x, y, button: 'left', clickCount: 1 }
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...press })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...press })
    await delay(settleMs)
    if (!(await isFocused(first))) {
      throw new Error('A click on the first stacked chart did not focus its slider')
    }
    await eachNamesOneSlider(stackedLabels)
    const { nodes } = (await send('Accessibility.queryAXTree', {
      objectId: first,
      role: 'status',
    })) as { nodes: { ignored?: boolean }[] }
    if (nodes.some(({ ignored }) => !ignored)) {
      throw new Error('A click on the first stacked chart exposed the library tooltip region')
    }

    // The keys still move the card after the click, and only the clicked chart speaks.
    await pressKey('ArrowRight', 39)
    const states = await samePointOnEvery(sliders, 'ArrowRight after a click did not move the card')
    const [clicked, ...others] = states
    if (!clicked?.spoken || others.some(({ spoken }) => spoken !== '')) {
      throw new Error(`After a click and ArrowRight, not only it spoke: ${JSON.stringify(states)}`)
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
    await on(first, 'function () { this.blur() }')
  })

  /**
   * Waits until the slider's card shows wholly inside the slider's plot, and throws with both boxes
   * when it does not, or when no card shows. The library places its tooltip in a frame of its own.
   */
  async function cardInsidePlot(slider: string, what: string): Promise<void> {
    let boxes: unknown = null
    for (let attempt = 0; attempt < 30; attempt++) {
      boxes = await on(
        slider,
        `function () {
          const card = this.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-card')
          if (!card) return null
          const { left, right, top, bottom } = this.getBoundingClientRect()
          const box = card.getBoundingClientRect()
          const inside =
            box.left >= left - 0.5 &&
            box.right <= right + 0.5 &&
            box.top >= top - 0.5 &&
            box.bottom <= bottom + 0.5
          return {
            inside,
            plot: { left, right, top, bottom },
            card: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
          }
        }`,
      )
      if ((boxes as { inside?: boolean } | null)?.inside === true) return
      await delay(100)
    }
    if (boxes === null) throw new Error(`${what}: no card shows`)
    throw new Error(`${what}: the card is not inside the plot: ${JSON.stringify(boxes)}`)
  }

  /**
   * Waits until the launch chart's card shows under the slider's plot and inside its width, with
   * every title inside the card and the longest title cut short under an ellipsis, and throws with
   * the plot's box, the card's box and the longest title's widths when it does not, or when no card
   * shows. The launch card sits under the plot, so `cardInsidePlot` cannot check it. Chrome shows
   * no drawn ellipsis to script: a title box narrower than its text under `text-overflow: ellipsis`
   * is the state in which it draws one.
   */
  async function launchCardFits(slider: string, what: string): Promise<void> {
    let boxes: unknown = null
    for (let attempt = 0; attempt < 30; attempt++) {
      boxes = await on(
        slider,
        `function () {
          const card = this.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-card')
          if (!card) return null
          const { left, right, bottom } = this.getBoundingClientRect()
          const box = card.getBoundingClientRect()
          const titles = [...card.querySelectorAll('.launch-card-title')]
          const longest = titles.reduce(
            (long, title) => (title.textContent.length > long.textContent.length ? title : long),
            titles[0],
          )
          const style = longest ? getComputedStyle(longest) : null
          const cut = longest
            ? {
                title: longest.textContent,
                scrollWidth: longest.scrollWidth,
                clientWidth: longest.clientWidth,
                textOverflow: style.textOverflow,
                overflow: style.overflowX,
                whiteSpace: style.whiteSpace,
              }
            : null
          const titlesInside = titles.every(
            (title) => title.getBoundingClientRect().right <= box.right + 0.5,
          )
          const fits =
            box.left >= left - 0.5 &&
            box.right <= right + 0.5 &&
            box.top >= bottom - 0.5 &&
            titlesInside &&
            cut !== null &&
            cut.scrollWidth > cut.clientWidth &&
            cut.textOverflow === 'ellipsis' &&
            cut.overflow === 'hidden' &&
            cut.whiteSpace === 'nowrap'
          return {
            fits,
            plot: { left, right, bottom },
            card: { left: box.left, right: box.right, top: box.top },
            titlesInside,
            longest: cut,
          }
        }`,
      )
      if ((boxes as { fits?: boolean } | null)?.fits === true) return
      await delay(100)
    }
    if (boxes === null) throw new Error(`${what}: no card shows`)
    throw new Error(`${what}: the launch card does not fit: ${JSON.stringify(boxes)}`)
  }

  /** Presses End, then Home, on the focused slider of `sliders`, and checks each card both times. */
  async function cardsInsideAtBothEnds(sliders: string[], name: string): Promise<void> {
    for (const [key, keyCode, point] of [
      ['End', 35, 'last'],
      ['Home', 36, 'first'],
    ] as const) {
      await pressKey(key, keyCode)
      await samePointOnEvery(sliders, `${key} on the ${name} showed no card`)
      for (const slider of sliders) {
        await cardInsidePlot(slider, `At the ${point} point of the ${name}`)
      }
    }
  }

  // creator-analytics#350: the Audience screen's eight sections, each in its card, by heading.
  const audienceHeadings = [
    'Countries (engaged views)',
    'US states (engaged views)',
    'Cities (engaged views)',
    'Age (share of signed-in viewers)',
    'Gender (share of signed-in viewers)',
    'Devices (engaged views)',
    'Operating systems (engaged views)',
    'Subscribers and non-subscribers (engaged views)',
  ]

  // The Audience placeholder's cards in the screen's order, each found by its heading's place, since
  // the packing by height places them in another DOM order (creator-analytics#711). An expression
  // for the page, an array with a null for each card not yet rendered.
  const busyAudienceCards = `${JSON.stringify(
    [
      'countries',
      'us-states',
      'cities',
      'age',
      'gender',
      'devices',
      'operating-systems',
      'subscribers',
    ].map((section) => `.audience-grid[aria-busy="true"] .placeholder-${section}-heading`),
  )}.map((place) => document.querySelector(place)?.closest('[data-slot="card"]') ?? null)`

  type Box = { left: number; width: number }
  type CardBox = Box & { top: number; height: number; slack: number; column: number }

  /**
   * The box of each Audience section's card, in the screen's order: the heading's Card, its top on
   * the page, its slack, how far its bottom border edge sits below its content, its last child's
   * bottom and margin, its padding and its border, and its column, the place of its
   * `.audience-column` among the grid's.
   */
  async function audienceCardBoxes(): Promise<CardBox[]> {
    const boxes: CardBox[] = []
    for (const name of audienceHeadings) {
      const box = await on(
        await control('heading', name),
        `function () {
          const card = this.closest('[data-slot="card"]')
          if (!card || !card.lastElementChild) return null
          const { left, top, width, height, bottom } = card.getBoundingClientRect()
          const style = getComputedStyle(card)
          const content =
            card.lastElementChild.getBoundingClientRect().bottom +
            parseFloat(getComputedStyle(card.lastElementChild).marginBottom) +
            parseFloat(style.paddingBottom) +
            parseFloat(style.borderBottomWidth)
          const column = card.parentElement
          const columns = column ? [...column.parentElement.children] : []
          return {
            left,
            top: top + window.scrollY,
            width,
            height,
            slack: bottom - content,
            column: column && column.matches('.audience-column') ? columns.indexOf(column) : -1,
          }
        }`,
      )
      if (box === null) throw new Error(`The "${name}" section is in no card`)
      boxes.push(box as CardBox)
    }
    return boxes
  }

  const columnsOf = (boxes: Box[]) => new Set(boxes.map(({ left }) => Math.round(left))).size

  /** The landed Audience grid's width, the root font size and how many columns it renders. */
  const audienceGridOf = async (selector = '.audience-grid:not([aria-busy])') =>
    (await evaluate(
      `(() => {
        const grid = document.querySelector(${JSON.stringify(selector)})
        return {
          width: grid.getBoundingClientRect().width,
          rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
          columns: grid.querySelectorAll(':scope > .audience-column').length,
        }
      })()`,
    )) as { width: number; rem: number; columns: number }

  const audiencePlaceholderPacked = async (what: string) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const grid = await audienceGridOf('.audience-grid[aria-busy="true"]')
      if (grid.columns === audienceColumnCountOf(grid.width, grid.rem)) return
      await delay(50)
    }
    throw new Error(`${what}: the Audience placeholder never packed into the columns that fit`)
  }

  /**
   * What is wrong with the Audience cards at `width`: a card taller than its content, a column
   * count other than the 18rem columns that fit the grid, a card in a column other than the one
   * the packing by height assigns from the cards' measured heights (creator-analytics#711), or a
   * column whose cards do not read down it in DOM order, which is the reading and the focus order.
   */
  const audienceCardFaults = async (cards: CardBox[], width: number): Promise<string[]> => {
    const faults: string[] = []
    const stretched = cards.flatMap((card, at) =>
      card.slack > 1 ? [{ section: audienceHeadings[at], slack: card.slack }] : [],
    )
    if (stretched.length > 0) {
      faults.push(
        `At ${width}px Audience cards are taller than their content: ${JSON.stringify(stretched)}`,
      )
    }
    const grid = await audienceGridOf()
    const count = audienceColumnCountOf(grid.width, grid.rem)
    if (grid.columns !== count) {
      faults.push(
        `At ${width}px the ${grid.width}px Audience grid renders ${grid.columns} columns, not the ${count} that fit`,
      )
    }
    const assigned = packAudienceCards(
      cards.map(({ height }) => height),
      count,
      audienceGapRem * grid.rem,
    )
    const misplaced = assigned.flatMap((column, at) =>
      column.flatMap((card) =>
        cards[card]?.column === at
          ? []
          : [{ section: audienceHeadings[card], column: cards[card]?.column, assigned: at }],
      ),
    )
    if (misplaced.length > 0) {
      faults.push(
        `At ${width}px Audience cards sit outside the column the packing assigns: ${JSON.stringify(misplaced)}`,
      )
    }
    const outOfOrder = assigned.flatMap((column, at) => {
      const tops = column.map((card) => cards[card]?.top ?? Number.NaN)
      return tops.every((top, place) => place === 0 || top > (tops[place - 1] ?? Number.NaN))
        ? []
        : [{ column: at, sections: column.map((card) => audienceHeadings[card]), tops }]
    })
    if (outOfOrder.length > 0) {
      faults.push(
        `At ${width}px Audience columns do not read down in DOM order: ${JSON.stringify(outOfOrder)}`,
      )
    }
    return faults
  }

  // The cards sit in as many 18rem columns as fit: more than one on a full screen, more again on a
  // 2560px one, where the screen has no 76rem cap (creator-analytics#477), and one on a phone. At
  // each width no card is taller than its content, each card sits in the column the packing by
  // height assigns from the cards' measured heights, and each column reads down in DOM order, so
  // at 375px the cards keep the DOM order (creator-analytics#711).
  await walk('state: audience grid columns', async () => {
    const faults: string[] = []
    await send('Page.navigate', { url: `${stub.origin}/app/audience` })
    await ready()
    const wideCards = await audienceCardBoxes()
    faults.push(...(await audienceCardFaults(wideCards, viewport.width)))
    const wide = columnsOf(wideCards)
    if (wide < 2) faults.push(`The Audience cards sit in ${wide} column at ${viewport.width}px`)
    await send('Emulation.setDeviceMetricsOverride', { ...wideAt(2560), mobile: false })
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/audience` })
      await ready()
      const widestCards = await audienceCardBoxes()
      faults.push(...(await audienceCardFaults(widestCards, 2560)))
      const widest = columnsOf(widestCards)
      if (widest <= wide) {
        faults.push(
          `The Audience cards sit in ${widest} columns at 2560px, against ${wide} at ${viewport.width}px`,
        )
      }
      await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/audience` })
      await ready()
      const phoneCards = await audienceCardBoxes()
      faults.push(...(await audienceCardFaults(phoneCards, narrow.width)))
      const phone = columnsOf(phoneCards)
      if (phone !== 1)
        faults.push(`The Audience cards sit in ${phone} columns at ${narrow.width}px`)
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
    if (faults.length > 0) throw new Error(faults.join('; '))
  })

  // The placeholder packs each card's place into the same columns, each place as wide as its card.
  // On a first visit the places hold the most bars a section draws and the sample answers fewer, so
  // a card may change column when the numbers land, the compromise creator-analytics#510 accepted
  // for heights and #689 and #711 for columns: this step holds the width, and the second read's
  // step holds the left edge. The DevTools Fetch domain holds the Audience read, so the placeholder stays on
  // screen to be measured, then lets it go.
  let pausedAudienceRead: string | null = null
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') pausedAudienceRead = String(params.requestId)
  })
  await walk('state: audience placeholder in the columns', async () => {
    pausedAudienceRead = null
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/audience*' }] })
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/audience` })
      await waitFor(
        `${busyAudienceCards}.every((card) => card)`,
        'The Audience placeholder did not hold eight places',
        100,
      )
      for (let attempt = 0; attempt < 100 && pausedAudienceRead === null; attempt++) {
        await delay(50)
      }
      if (pausedAudienceRead === null) throw new Error('The Audience read was never held')
      await audiencePlaceholderPacked('The first Audience placeholder')
      const places = (await evaluate(
        `${busyAudienceCards}.map((place) => {
          const { left, width } = place.getBoundingClientRect()
          return { left, width }
        })`,
      )) as Box[]
      await send('Fetch.continueRequest', { requestId: pausedAudienceRead })
      await ready()
      const cards = await audienceCardBoxes()
      const moved = cards.flatMap((card, at) => {
        const place = places[at]
        return place && Math.abs(place.width - card.width) < 0.5
          ? []
          : [{ section: audienceHeadings[at], place, card }]
      })
      if (moved.length > 0) {
        throw new Error(
          `The Audience placeholder's places are not the cards': ${JSON.stringify(moved)}`,
        )
      }
    } finally {
      await send('Fetch.disable')
    }
  })

  // creator-analytics#510: each bars section's place holds the bars the same read last answered on
  // this page load, so on a second read of the same address every card keeps its left edge, its top
  // and its height when the numbers land, and the packing by height, which reads the same heights,
  // moves none to another column (creator-analytics#711). The
  // sample answers fewer bars than the most a section draws, so a first read moves up, the cost the
  // issue accepts; the step lands the screen once, goes to Videos from the sidebar, or at 375px
  // from the header's Menu (creator-analytics#891), and back to Audience, which keeps the query, so
  // the read is the same. The DevTools Fetch domain holds that
  // second read, so the places stay on screen to be measured. At the desktop width, in more than
  // one column, and at 375px, in one.
  const heldAudienceReads: string[] = []
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') heldAudienceReads.push(String(params.requestId))
  })
  await walk('state: audience cards stay put when the numbers land on a second read', async () => {
    type Place = { left: number; top: number; height: number }
    const placeOf = `(element) => {
      const { left, top, height } = element.getBoundingClientRect()
      return { left, top: top + window.scrollY, height }
    }`
    const failures: string[] = []
    try {
      for (const metrics of [viewport, narrow]) {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        await send('Page.navigate', { url: `${stub.origin}/app/audience` })
        await ready()
        const openMenu = async () => {
          if (metrics === narrow) await click(await control('button', 'Menu'))
        }
        await openMenu()
        await click(await control('link', 'Videos'))
        await ready()
        heldAudienceReads.length = 0
        await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/audience*' }] })
        try {
          await openMenu()
          await click(await control('link', 'Audience'))
          for (let attempt = 0; attempt < 100 && heldAudienceReads.length === 0; attempt++)
            await delay(50)
          if (heldAudienceReads.length === 0)
            throw new Error(`At ${metrics.width}px the second Audience read was never held`)
          await waitFor(
            `${busyAudienceCards}.every((card) => card)`,
            `At ${metrics.width}px the Audience placeholder did not hold eight places`,
            100,
          )
          await audiencePlaceholderPacked(`At ${metrics.width}px the second Audience placeholder`)
          const places = (await evaluate(`${busyAudienceCards}.map(${placeOf})`)) as Place[]
          for (const requestId of heldAudienceReads.splice(0))
            await send('Fetch.continueRequest', { requestId })
          await ready()
          const cards: Place[] = []
          for (const name of audienceHeadings) {
            const card = await on(
              await control('heading', name),
              `function () {
                const card = this.closest('[data-slot="card"]')
                return card ? (${placeOf})(card) : null
              }`,
            )
            if (card === null) throw new Error(`The "${name}" section is in no card`)
            cards.push(card as Place)
          }
          const moved = cards.flatMap((card, at) => {
            const place = places[at]
            return place &&
              Math.abs(place.left - card.left) <= 1 &&
              Math.abs(place.top - card.top) <= 1 &&
              Math.abs(place.height - card.height) <= 1
              ? []
              : [{ section: audienceHeadings[at], place, card }]
          })
          if (moved.length > 0) {
            failures.push(
              `At ${metrics.width}px the Audience cards moved when the numbers landed: ${JSON.stringify(moved)}`,
            )
          }
        } finally {
          await send('Fetch.disable')
        }
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
    if (failures.length > 0) throw new Error(failures.join('; '))
  })

  /** The screen's width beside the sidebar, found from its date range control. */
  const screenWidth = async () => {
    const width = await on(
      await control('button', 'Date range, Last 28 days'),
      `function () {
        const screen = this.closest('[data-slot="sidebar-wrapper"] > :not([data-slot="sidebar"])')
        return screen ? screen.getBoundingClientRect().width : null
      }`,
    )
    if (typeof width !== 'number')
      throw new Error('The date range sits in no screen beside the sidebar')
    return width
  }

  // creator-analytics#477: beside the open sidebar the screen fills the window to its right, past
  // the 76rem the screen kept before, up to a 2560px window, and past that keeps its 2560px width.
  await walk('state: screen as wide at 3000px as at 2560px', async () => {
    try {
      const widths: number[] = []
      for (const width of [2560, 3000]) {
        await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        await control('button', 'Collapse sidebar')
        widths.push(await screenWidth())
      }
      const [at2560 = 0, at3000 = 0] = widths
      const rem = (await evaluate(
        'parseFloat(getComputedStyle(document.documentElement).fontSize)',
      )) as number
      if (!(at2560 > 76 * rem)) {
        throw new Error(`At 2560px the screen is ${at2560}px wide, no wider than the 76rem cap`)
      }
      if (Math.abs(at3000 - at2560) > 1) {
        throw new Error(`The screen is ${at3000}px wide at 3000px and ${at2560}px at 2560px`)
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
  })

  // creator-analytics#477: once the numbers land, each note's place under them was as tall as the
  // note, so nothing below moves, at four window widths beside the open sidebar and the collapsed
  // one: the Audience screen's notes with a format chosen, the US states' and the cities' in their
  // headings' toggletips, so each of those headings' places is as tall as its heading row with its
  // info button and no note place is held for them, at 375px too (stillstats#482), and a video's
  // running total note under its charts in Running total mode. The step saves a revenue sources
  // choice first, through the stub as the app does, as the steps after it have one
  // (creator-analytics#509). The DevTools
  // Fetch domain holds each screen's read, so the places stay on screen to be measured, then lets
  // it go. The places and the notes have no role or name, so the step finds them by class.
  // creator-analytics#463: on the Audience screen each card's heading's place is as tall as its
  // heading too, two lines where the heading wraps, at the ticket's ends as well, 320px, where the
  // header's Menu holds the sidebar's items and no sidebar renders (creator-analytics#891), and
  // 1440px.
  // creator-analytics#468: on a video's page each section heading's place outside the head and the
  // breakdowns is as tall as a landed section heading that takes one line, within 0.1px, since both
  // go through Chrome's 64th of a px and the drift this catches is about 1.1px. These places and the
  // landed sections do not pair one to one, the stacked charts and the head differ, so every shown
  // place is compared with every one-line heading. creator-analytics#512: the breakdowns' two
  // heading places, traffic sources' and the subscriber split's, pair one to one with the landed
  // breakdowns' headings in column order, and each is as tall as its heading, wrapped or not,
  // within 0.1px: the subscriber split's wraps to two lines in a column narrower than about 373px.
  // The video's headings are checked at the Audience headings' six widths, its notes at their four.
  // The Publish day bars' check is #469, the step after this one.
  let pausedRead: string | null = null
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') pausedRead = String(params.requestId)
  })
  const heightsOf = (notes: string) =>
    `[...${notes}].map((note) => Math.round(note.getBoundingClientRect().height * 100) / 100)`
  // Each card's heading's place and its notes' places, then its heading and its notes, both in
  // the card's order.
  type HeldScreen = {
    path: string
    read: string
    widths: number[]
    places: string
    notes: () => Promise<number[][]>
    headings?: {
      widths: number[]
      places: string
      landed: string
      pairedPlaces: string
      pairedLanded: string
    }
  }
  const audienceNotes: HeldScreen = {
    path: '/app/audience?format=short',
    read: '*/api/channels/*/audience*',
    widths: [320, 375, 768, 1280, 1440, 1920, 2560],
    places: `${busyAudienceCards}.map((card) => ${heightsOf(`card.querySelectorAll('.placeholder[class*="-heading"], .placeholder[class*="-note"]')`)})`,
    notes: async () => {
      const heights: number[][] = []
      for (const name of audienceHeadings) {
        heights.push(
          (await on(
            await control('heading', name),
            `function () {
              const card = this.closest('[data-slot="card"]')
              return ${heightsOf(`card.querySelectorAll('.section-heading-with-info, h2:not(.section-heading-with-info > h2), p.note')`)}
            }`,
          )) as number[],
        )
      }
      return heights
    },
  }
  const videoNotes: HeldScreen = {
    path: `/app/videos/${encodeURIComponent(newestVideo.id)}?chart=aggregate`,
    read: `*/api/channels/*/videos/${encodeURIComponent(newestVideo.id)}*`,
    widths: [768, 1280, 1920, 2560],
    places: `[${heightsOf(`document.querySelector('[aria-busy="true"] .metric-charts').querySelectorAll('.placeholder[class*="-note"]')`)}]`,
    // Every note in the charts' section: the running total note above the numbers table.
    notes: async () =>
      [
        await evaluate(
          heightsOf(`document.querySelector('section.metric-charts').querySelectorAll('p.note')`),
        ),
      ] as number[][],
    // Each shown section heading's place outside the head and the breakdowns. Then each shown landed section
    // heading's height and the lines it takes at its line height. Then the breakdowns' heading
    // places and the landed breakdowns' headings, each in column order.
    headings: {
      widths: [320, 768, 1280, 1440, 1920, 2560],
      places: heightsOf(
        `[...document.querySelectorAll('[aria-busy="true"] .placeholder-heading')].filter((place) => !place.closest('.video-detail-head, .video-detail-breakdowns') && place.getClientRects().length > 0)`,
      ),
      pairedPlaces: heightsOf(
        `document.querySelectorAll('[aria-busy="true"] .video-detail-breakdowns .placeholder[class*="-heading"]')`,
      ),
      pairedLanded: heightsOf(`document.querySelectorAll('.video-detail-breakdowns h2')`),
      landed: `[...document.querySelectorAll('.video-detail-section h2')].filter((heading) => heading.getClientRects().length > 0).map((heading) => {
        const height = Math.round(heading.getBoundingClientRect().height * 100) / 100
        return { height, lines: Math.round(height / parseFloat(getComputedStyle(heading).lineHeight)) }
      })`,
    },
  }

  async function placesHoldWhatLands(
    screen: HeldScreen,
    state: 'expanded' | 'collapsed',
    width: number,
  ): Promise<void> {
    pausedRead = null
    await send('Fetch.enable', { patterns: [{ urlPattern: screen.read }] })
    try {
      await send('Page.navigate', { url: `${stub.origin}${screen.path}` })
      for (let attempt = 0; attempt < 100 && pausedRead === null; attempt++) await delay(50)
      if (pausedRead === null) throw new Error(`The read of ${screen.path} was never held`)
      // The sidebar opens until the preferences read lands, so from 48rem the places wait for its
      // state; below it the header's Menu holds its items, and no sidebar renders.
      await waitFor(
        `(${width < 768} || document.querySelector('[data-slot="sidebar"]')?.getAttribute('data-state') === '${state}') && (${screen.places}).flat().length > 0`,
        `${screen.path} at ${width}px, sidebar ${state}: no place shows beside the sidebar`,
        100,
      )
      if (screen.path.startsWith('/app/audience'))
        await audiencePlaceholderPacked(`${screen.path} at ${width}px, sidebar ${state}`)
      const places = (await evaluate(screen.places)) as number[][]
      const headings = screen.headings?.widths.includes(width) ? screen.headings : null
      const headingPlaces = headings ? ((await evaluate(headings.places)) as number[]) : []
      const pairedPlaces = headings ? ((await evaluate(headings.pairedPlaces)) as number[]) : []
      await send('Fetch.continueRequest', { requestId: pausedRead })
      await ready()
      const problems: string[] = []
      if (screen.widths.includes(width)) {
        const notes = await screen.notes()
        const moved = places.flatMap((held, at) => {
          const landed = notes[at] ?? []
          return held.length === landed.length &&
            held.every((height, which) => Math.abs(height - (landed[which] ?? 0)) <= 1)
            ? []
            : [{ at, places: held, notes: landed }]
        })
        if (moved.length > 0 || notes.length !== places.length) {
          problems.push(`the places are not their texts' height: ${JSON.stringify(moved)}`)
        }
      }
      if (headings) {
        const landed = (await evaluate(headings.landed)) as {
          height: number
          lines: number
        }[]
        const oneLine = landed.filter((heading) => heading.lines === 1).map(({ height }) => height)
        if (
          headingPlaces.length === 0 ||
          oneLine.length === 0 ||
          headingPlaces.some((place) => oneLine.some((height) => Math.abs(place - height) > 0.1))
        ) {
          problems.push(
            `the section headings' places are not a one-line heading's height: places ${JSON.stringify(headingPlaces)}, headings ${JSON.stringify(landed)}`,
          )
        }
        const pairedLanded = (await evaluate(headings.pairedLanded)) as number[]
        if (
          pairedPlaces.length !== 2 ||
          pairedLanded.length !== pairedPlaces.length ||
          pairedPlaces.some((place, at) => Math.abs(place - (pairedLanded[at] ?? 0)) > 0.1)
        ) {
          problems.push(
            `the breakdowns' heading places are not their headings' height: places ${JSON.stringify(pairedPlaces)}, headings ${JSON.stringify(pairedLanded)}`,
          )
        }
      }
      if (problems.length > 0) {
        throw new Error(`${screen.path} at ${width}px, sidebar ${state}: ${problems.join('; ')}`)
      }
    } finally {
      await send('Fetch.disable')
    }
  }

  await walk(
    "state: notes, the Audience headings and a video page's section headings, wrapped or not, land in their places at 320px to 2560px",
    async () => {
      const failures: string[] = []
      // A saved revenue sources choice, so the charts' placeholder holds the revenue sources
      // button's place. Hidden, the default, so the numbers table keeps its one heading row and the
      // later steps still find "Show revenue sources"; it stays saved, as the stub forgets no one
      // key.
      await fetch(`${stub.origin}/api/me/preferences`, {
        method: 'PUT',
        body: JSON.stringify({ revenueSources: false }),
      })
      try {
        for (const state of ['expanded', 'collapsed'] as const) {
          await send('Page.navigate', { url: `${stub.origin}/app/` })
          await ready()
          if (state === 'collapsed') {
            await click(await control('button', 'Collapse sidebar'))
            await controlOnceShown('button', 'Expand sidebar')
            // The stub saves the state; the next page reads it.
            await delay(settleMs)
          }
          for (const width of [320, 375, 768, 1280, 1440, 1920, 2560]) {
            // Below 48rem the collapsed sidebar lays the screen out as the open one does.
            if (state === 'collapsed' && width < 768) continue
            await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
            for (const screen of [audienceNotes, videoNotes]) {
              if (!screen.widths.includes(width) && !screen.headings?.widths.includes(width))
                continue
              await placesHoldWhatLands(screen, state, width).catch((error: Error) => {
                failures.push(error.message)
              })
            }
          }
        }
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        const expand = await control('button', 'Expand sidebar').catch(() => null)
        if (expand) {
          await click(expand)
          await controlOnceShown('button', 'Collapse sidebar')
          await delay(settleMs)
        }
      }
      if (failures.length > 0) throw new Error(failures.join('; '))
    },
  )

  // stillstats#109: on a cold open of a video's address, its read held, the head's place under the
  // title is as tall as what lands there, the head's links, wrapped or not, so the sections below
  // keep their top as the head lands. Under the title, since the title's own lines vary by video.
  // The list's read is held too, since the video's row there heads the screen before its own read
  // lands.
  const heldHeadReads: string[] = []
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') heldHeadReads.push(String(params.requestId))
  })
  await walk(
    "state: the video head's links land in their place at 320px, 375px and 1280px",
    async () => {
      const underTitle = (title: string) =>
        `(() => {
        const title = document.querySelector('.video-detail-head ${title}')
        if (!title) return null
        const column = title.parentElement.getBoundingClientRect()
        return Math.round((column.bottom - title.getBoundingClientRect().bottom) * 100) / 100
      })()`
      const place = underTitle('.placeholder-heading')
      const problems: string[] = []
      try {
        for (const width of [320, 375, 1280]) {
          heldHeadReads.length = 0
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
          await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/videos*' }] })
          await send('Page.navigate', {
            url: `${stub.origin}/app/videos/${encodeURIComponent(newestVideo.id)}`,
          })
          for (let attempt = 0; attempt < 100 && heldHeadReads.length < 2; attempt++)
            await delay(50)
          if (heldHeadReads.length < 2)
            throw new Error("The video's and the list's reads were not held")
          await waitFor(`${place} !== null`, "The head's place does not show", 100)
          await evaluate('document.fonts.ready.then(() => true)')
          const held = (await evaluate(place)) as number
          // Disabling the domain lets every held read go.
          await send('Fetch.disable')
          await ready()
          const landed = (await evaluate(underTitle('h1'))) as number | null
          if (landed === null || Math.abs(landed - held) > 1) {
            const links = await evaluate(
              `[...document.querySelectorAll('.video-detail-links a')].map((link) => [link.textContent, Math.round(link.getBoundingClientRect().top)])`,
            )
            problems.push(
              `At ${width}px the head holds ${held}px under the title and lands ${landed}px: the links and their tops are ${JSON.stringify(links)}`,
            )
          }
        }
      } finally {
        await send('Fetch.disable')
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    },
  )

  // creator-analytics#469: on the publish day, `window=first1`, the summary's place holds a line
  // for each bar's name, before any title is known. A landed title keeps to one line, cut short, so
  // each bar row is as tall as its place, from a phone's 320px to 1440px. creator-analytics#510: on
  // a first read the place holds the ten rows the top holds at most, and the sample's top lands ten,
  // so the step requires a landed row for every place and compares every row. The note on how
  // current the numbers are is the controls bar's (stillstats#385), so nothing sits under the bars.
  // The DevTools Fetch domain holds the list's read, as in the step above, so the places stay on
  // screen to be measured.
  const heldPublishDayReads: string[] = []
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') heldPublishDayReads.push(String(params.requestId))
  })
  await walk('state: publish day bars land in their places at 320px to 1440px', async () => {
    const heightOf = `(element) => Math.round(element.getBoundingClientRect().height * 100) / 100`
    const placesOf = `(() => {
      const place = document.querySelector('[aria-busy="true"]:has(> .placeholder-bar-row)')
      if (!place) return null
      const height = ${heightOf}
      return { rows: [...place.querySelectorAll(':scope > .placeholder-bar-row')].map(height) }
    })()`
    // A title wraps, or is cut short, when its text on one line is wider than its column: the
    // link, a grid item, is as wide as its column whichever way the sheet lays the title out.
    const landedOf = `(() => {
      const section = document.querySelector('section.publish-day-top')
      const height = ${heightOf}
      const context = document.createElement('canvas').getContext('2d')
      const items = [...section.querySelectorAll('.bars > li')]
      return {
        rows: items.map(height),
        longTitles: items.filter((item) => {
          const link = item.querySelector(':scope > a')
          context.font = getComputedStyle(link).font
          return context.measureText(link.textContent).width > link.clientWidth
        }).length,
      }
    })()`
    const failures: string[] = []
    try {
      for (const width of [320, 375, 480, 640, 768, 1024, 1280, 1440]) {
        await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
        heldPublishDayReads.length = 0
        await send('Fetch.enable', {
          patterns: [{ urlPattern: '*/api/channels/*/videos?*window=first1*' }],
        })
        try {
          await send('Page.navigate', { url: `${stub.origin}/app/?window=first1` })
          for (let attempt = 0; attempt < 100 && heldPublishDayReads.length === 0; attempt++)
            await delay(50)
          if (heldPublishDayReads.length === 0)
            throw new Error(`At ${width}px the publish day read was never held`)
          // The sidebar opens until the preferences read lands, so from 48rem the places wait for
          // its state; below it the header's Menu holds its items, and no sidebar renders.
          await waitFor(
            `(${width < 768} || document.querySelector('[data-slot="sidebar"]')?.getAttribute('data-state') === 'expanded') && (${placesOf}) !== null`,
            `At ${width}px no publish day bar's place shows`,
            100,
          )
          const places = (await evaluate(placesOf)) as { rows: number[] }
          for (const requestId of heldPublishDayReads.splice(0))
            await send('Fetch.continueRequest', { requestId })
          await ready()
          const landed = (await evaluate(landedOf)) as { rows: number[]; longTitles: number }
          if (width === 320 && landed.longTitles === 0) {
            throw new Error('No publish day title is long enough to wrap at 320px')
          }
          if (
            landed.rows.length !== places.rows.length ||
            places.rows.some((height, at) => Math.abs(height - (landed.rows[at] ?? 0)) > 1)
          ) {
            failures.push(
              `At ${width}px the publish day bar rows are not their places: places ${JSON.stringify(places.rows)}, landed ${JSON.stringify(landed.rows)}`,
            )
          }
        } finally {
          await send('Fetch.disable')
        }
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
    if (failures.length > 0) throw new Error(failures.join('; '))
  })

  // creator-analytics#511: every bars section's place holds one line for each bar's name, before
  // any name is known, and the sample answers the longest names YouTube does (stub-api.ts). A
  // landed name keeps to that one line, so each bar row is as tall as its place, from a phone's
  // 320px to 1440px, in every Audience card, in their narrowest column, and in a video's traffic
  // sources. The places are alike, so each landed row is held to its section's place row, and a
  // first read's places hold more rows than land (creator-analytics#510), the cost #510 accepts.
  // A name wraps, or is cut short, when its text on one line is wider than its column, so at 320px
  // the Audience screen with no such name fails, and the repro cannot go stale. Measured before the
  // fix, at 1fr for the name's column, on 2026-11-08: "South Georgia & South Sandwich Islands"
  // took two lines at 320px, 375px, 1024px, 1280px and 1440px, "British Indian Ocean Territory" at
  // 320px and 1280px, the US states' two longest at 320px, and a row of two lines was 60px against
  // its place's 36px; no city and no traffic source name wrapped, "Direct or unknown sources" the
  // longest a video's sources name, so the video's page holds its rows to their places but needs no
  // long name. The DevTools Fetch domain holds each screen's read, as in the steps above, so the
  // places stay on screen to be measured.
  const heldBarsReads: string[] = []
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') heldBarsReads.push(String(params.requestId))
  })
  await walk('state: bar names land in their places at 320px to 1440px', async () => {
    type Bars = { rows: number[]; longNames: number }
    const heightOf = `(element) => Math.round(element.getBoundingClientRect().height * 100) / 100`
    // A section's place rows' heights.
    const placeRowsOf = (section: string) =>
      `[...${section}.querySelectorAll(':scope > .placeholder-bar-row')].map(${heightOf})`
    // A landed section's rows' heights, and how many of its names are wider on one line than
    // their column: the name, a grid item, is as wide as its column whichever way it is laid out.
    const landedBarsOf = `function () {
      const section = this.closest('.video-detail-section')
      const context = document.createElement('canvas').getContext('2d')
      const items = [...section.querySelectorAll('.bars > li')]
      return {
        rows: items.map(${heightOf}),
        longNames: items.filter((item) => {
          const name = item.firstElementChild
          context.font = getComputedStyle(name).font
          return context.measureText(name.textContent).width > name.clientWidth
        }).length,
      }
    }`
    const screens = [
      {
        name: 'Audience',
        path: '/app/audience',
        read: '*/api/channels/*/audience*',
        // Each card's place rows, in the screen's order; the subscribers card holds none.
        places: `${busyAudienceCards}.map((card) => ${placeRowsOf("card.querySelector('.video-detail-section')")})`,
        headings: audienceHeadings.slice(0, 7),
        longNameAt320: true,
      },
      {
        name: 'video',
        path: `/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
        read: `*/api/channels/*/videos/${encodeURIComponent(newestLongVideo.id)}*`,
        places: `[${placeRowsOf(`document.querySelector('[aria-busy="true"] .video-detail-breakdowns > .video-detail-section')`)}]`,
        headings: ['Traffic sources (engaged views)'],
        longNameAt320: false,
      },
    ]
    const failures: string[] = []
    const wrapping: string[] = []
    try {
      for (const width of [320, 375, 480, 640, 768, 1024, 1280, 1440]) {
        await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
        for (const screen of screens) {
          heldBarsReads.length = 0
          await send('Fetch.enable', { patterns: [{ urlPattern: screen.read }] })
          try {
            await send('Page.navigate', { url: `${stub.origin}${screen.path}` })
            for (let attempt = 0; attempt < 100 && heldBarsReads.length === 0; attempt++)
              await delay(50)
            if (heldBarsReads.length === 0)
              throw new Error(`At ${width}px the ${screen.name} read was never held`)
            // The sidebar opens until the preferences read lands, so from 48rem the places wait for
            // its state; below it the header's Menu holds its items, and no sidebar renders.
            await waitFor(
              `(${width < 768} || document.querySelector('[data-slot="sidebar"]')?.getAttribute('data-state') === 'expanded') && (${screen.places}).flat().length > 0`,
              `At ${width}px no ${screen.name} bar's place shows`,
              100,
            )
            if (screen.name === 'Audience') await audiencePlaceholderPacked(`At ${width}px`)
            const places = (await evaluate(screen.places)) as number[][]
            for (const requestId of heldBarsReads.splice(0))
              await send('Fetch.continueRequest', { requestId })
            await ready()
            let longNames = 0
            for (const [at, heading] of screen.headings.entries()) {
              const landed = (await on(await control('heading', heading), landedBarsOf)) as Bars
              const place = places[at]?.[0]
              longNames += landed.longNames
              if (landed.longNames > 0) wrapping.push(`${heading} at ${width}px`)
              if (
                place === undefined ||
                landed.rows.length === 0 ||
                landed.rows.some((height) => Math.abs(height - place) > 1)
              ) {
                failures.push(
                  `At ${width}px the "${heading}" bar rows are not their places' height: place ${place}, landed ${JSON.stringify(landed.rows)}`,
                )
              }
            }
            if (screen.longNameAt320 && width === 320 && longNames === 0) {
              failures.push(
                `At 320px no bar name on the ${screen.name} screen is long enough to wrap`,
              )
            }
          } finally {
            await send('Fetch.disable')
          }
        }
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
    if (failures.length > 0) {
      throw new Error(`${failures.join('; ')}; names too long for one line: ${wrapping.join(', ')}`)
    }
  })

  // The date range bar is an inset panel on every screen that shows it: padding on all four
  // sides, rounded corners, and its box inside the screen's column rather than at the viewport's
  // edge. The channel summary and the video list share one bar on /app/.
  await walk('state: date range bar inset', async () => {
    for (const path of [
      '/app/',
      `/app/videos/${encodeURIComponent(newestVideo.id)}`,
      '/app/audience',
    ]) {
      await send('Page.navigate', { url: `${stub.origin}${path}` })
      await ready()
      const bar = (await on(
        await control('button', 'Date range, Last 28 days'),
        `function () {
          let bar = this.parentElement
          while (bar && getComputedStyle(bar).position !== 'sticky') bar = bar.parentElement
          if (!bar || !bar.parentElement) return null
          const style = getComputedStyle(bar)
          const column = getComputedStyle(bar.parentElement)
          const box = bar.getBoundingClientRect()
          const outer = bar.parentElement.getBoundingClientRect()
          return {
            padding: ['Top', 'Right', 'Bottom', 'Left'].map((side) => parseFloat(style['padding' + side])),
            // The rounded line is the bar's ::before, over its square fill (creator-analytics#461).
            radius: parseFloat(getComputedStyle(bar, '::before').borderTopLeftRadius),
            left: box.left,
            right: box.right,
            columnLeft: outer.left + parseFloat(column.paddingLeft),
            columnRight: outer.right - parseFloat(column.paddingRight),
            width: document.documentElement.clientWidth,
          }
        }`,
      )) as {
        padding: number[]
        radius: number
        left: number
        right: number
        columnLeft: number
        columnRight: number
        width: number
      } | null
      if (bar === null) throw new Error(`On ${path} the date range sits in no sticky bar`)
      const inset =
        bar.padding.every((side) => side > 0) &&
        bar.radius > 0 &&
        bar.left > 0 &&
        bar.right < bar.width &&
        bar.left >= bar.columnLeft - 0.5 &&
        bar.right <= bar.columnRight + 0.5
      if (!inset)
        throw new Error(`On ${path} the date range bar is not inset: ${JSON.stringify(bar)}`)
    }
  })

  // creator-analytics#397: on a 375px screen, each chart's card stays inside its plot at the first
  // and the last points, where the library's placement holds a tooltip at 8px from the plot's edge.
  // The relative retention card is wider than its plot there, so it wraps.
  await walk('state: chart cards inside the plot at 375px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
    try {
      await send('Page.navigate', {
        url: `${stub.origin}/app/videos/${encodeURIComponent(newestVideo.id)}`,
      })
      await ready()

      const retention = await retentionSliders()
      const [watching, relative] = retention
      if (!watching || !relative) throw new Error('No two retention charts')
      await on(relative, 'function () { this.focus() }')
      if (!(await isFocused(relative))) {
        throw new Error('The relative retention chart took no focus')
      }
      await cardsInsideAtBothEnds([relative, watching], 'retention pair')
      await pressKey('Escape', 27)
      await on(relative, 'function () { this.blur() }')

      // The stacked charts the saved choice shows.
      const shown: string[] = []
      for (const label of stackedLabels) {
        try {
          shown.push(await control('slider', label))
        } catch {
          // Not chosen.
        }
      }
      if (shown.length === 0) throw new Error('No stacked chart shows at 375px')
      for (const slider of shown) {
        await on(slider, 'function () { this.focus() }')
        if (!(await isFocused(slider))) throw new Error('The stacked chart took no focus')
        await cardsInsideAtBothEnds([slider], 'stacked chart')
        await pressKey('Escape', 27)
        await on(slider, 'function () { this.blur() }')
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  /**
   * Waits until the slider's plot is `rems` tall at the root's font size, the library's svg inside
   * it spans the plot's top to its bottom, and the x labels fit across the plot without overlap.
   * The two y labels straddle the plot's edges, so check their centres and the gap between them.
   * Reports the boxes if any of these checks fail.
   */
  async function plotHeightWithLabels(slider: string, rems: number, what: string): Promise<void> {
    let boxes: unknown = null
    for (let attempt = 0; attempt < 30; attempt++) {
      boxes = await on(
        slider,
        `function () {
          const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
          const plot = this.getBoundingClientRect()
          const svg = this.querySelector('.cursor-plot-chart svg')?.getBoundingClientRect()
          const labels = [...this.parentElement.querySelectorAll(':scope > .chart-label')].map(
            (label) => {
              const { top, bottom, right } = label.getBoundingClientRect()
              return { top, bottom, right, centre: (top + bottom) / 2 }
            },
          )
          const [upper, lower] = labels
          const axis = this.closest('.metric-chart').nextElementSibling
          const axisLeft = axis.getBoundingClientRect().left
          const dates = [...axis.querySelectorAll('.chart-tick span')].map((span) => {
            const { left, right } = span.getBoundingClientRect()
            return { left, right }
          })
          const fits =
            dates.length > 0 &&
            Math.abs(axisLeft - plot.left) <= 0.5 &&
            dates.every(({ left, right }, i) =>
              left >= plot.left - 0.5 && right <= plot.right + 0.5 &&
              (i === 0 || left > dates[i - 1].right)
            ) &&
            Math.abs(plot.height - ${rems} * rem) <= 0.5 &&
            svg !== undefined &&
            Math.abs(svg.top - plot.top) <= 0.5 &&
            Math.abs(svg.bottom - plot.bottom) <= 0.5 &&
            labels.length === 2 &&
            labels.every(
              ({ centre, right }) =>
                centre >= plot.top - 0.5 && centre <= plot.bottom + 0.5 && right < plot.left,
            ) &&
            upper.bottom <= lower.top
          return {
            fits,
            expected: ${rems} * rem,
            axisLeft,
            dates,
            plot: { left: plot.left, top: plot.top, bottom: plot.bottom, height: plot.height },
            svg: svg ? { top: svg.top, bottom: svg.bottom, height: svg.height } : null,
            labels,
          }
        }`,
      )
      if ((boxes as { fits?: boolean }).fits === true) return
      await delay(100)
    }
    throw new Error(
      `${what}: the plot is not ${rems}rem with its labels inside: ${JSON.stringify(boxes)}`,
    )
  }

  // creator-analytics#418: with the four chosen, engaged views stays the primary chart at 10rem
  // and each chart below it plots at 6rem, with its axis labels and its card at both ends inside
  // the shorter plot; a chart shown alone on a 375px screen stays 10rem, watch hours included.
  await walk('state: stacked chart heights and axis labels', async () => {
    await send('Page.navigate', {
      url: `${stub.origin}${stackedVideoAddress}`,
    })
    await ready()
    const stacked = await stackedSliders()
    const [engaged, ...below] = stacked
    if (!engaged || below.length !== 3) throw new Error('No four stacked charts')
    await plotHeightWithLabels(engaged, 10, 'The stacked engaged views chart')
    for (const [index, slider] of below.entries()) {
      const name = ['watch hours', 'revenue', 'RPM'][index]
      await plotHeightWithLabels(slider, 6, `The stacked ${name} chart`)
      await on(slider, 'function () { this.focus() }')
      if (!(await isFocused(slider))) throw new Error('The stacked chart took no focus')
      await cardsInsideAtBothEnds([slider], `stacked ${name} chart`)
      await pressKey('Escape', 27)
      await on(slider, 'function () { this.blur() }')
    }

    await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
    try {
      for (const [card, label] of [
        ['engagedViews', stackedLabels[0]],
        ['watchTime', stackedLabels[1]],
        ['rpm', stackedLabels[3]],
      ] as const) {
        await send('Page.navigate', {
          url: `${stub.origin}/app/videos/${encodeURIComponent(newestVideo.id)}?card=${card}`,
        })
        await ready()
        const alone = await control('slider', label ?? '')
        await plotHeightWithLabels(alone, 10, `The ${card} chart alone at 375px`)
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  // stillstats#662: the shared y-axis gutter clears long Average viewed scale labels ("134,2 %"
  // in German, French and Spanish, and "1,024.5%" in English) in the bundled monospace font while
  // keeping stacked charts, their axes, upload markers and the retention chart aligned, and at
  // 375px no x-axis tick overlaps.
  await walk('state: chart scale labels clear the plot and shared gutters align', async () => {
    await send('Page.navigate', {
      url: `${stub.origin}/app/videos/${encodeURIComponent(newestVideo.id)}`,
    })
    await ready()
    let retention: { ok: boolean } = { ok: false }
    for (let attempt = 0; attempt < 30 && !retention.ok; attempt++) {
      retention = (await evaluate(`(async () => {
        await document.fonts.ready
        const axes = [...document.querySelectorAll('.retention-chart-axis')]
        if (axes.length === 0) return { ok: false, reason: 'no retention axis' }
        const checks = axes.map((axis) => {
          const plot = axis.previousElementSibling?.querySelector('.chart-plot')
          if (!plot) return { ok: false, reason: 'no retention plot' }
          const plotBox = plot.getBoundingClientRect()
          const axisBox = axis.getBoundingClientRect()
          const ticks = [...axis.querySelectorAll('.chart-tick span')].map((span) => {
            const { left, right } = span.getBoundingClientRect()
            return { left, right }
          })
          const ticksOk =
            ticks.length > 0 &&
            ticks.every(
              ({ left, right }, i) =>
                left >= plotBox.left - 0.5 &&
                right <= plotBox.right + 0.5 &&
                (i === 0 || left > ticks[i - 1].right),
            )
          return {
            ok: Math.abs(axisBox.left - plotBox.left) <= 0.5 && ticksOk,
            plotLeft: plotBox.left,
            axisLeft: axisBox.left,
            ticks,
          }
        })
        return { ok: checks.every((check) => check.ok), checks }
      })()`)) as { ok: boolean }
      if (!retention.ok) await delay(100)
    }
    if (!retention.ok) {
      throw new Error(`Retention chart gutter or axis check failed: ${JSON.stringify(retention)}`)
    }

    for (const [label, size] of [
      ['1280px', viewport],
      ['375px', narrow],
    ] as const) {
      await send('Emulation.setDeviceMetricsOverride', { ...size, mobile: false })
      try {
        await send('Page.navigate', {
          url: `${stub.origin}/app/?window=last28&card=averageViewPercentage,engagedViews`,
        })
        await ready()
        let read: { ok: boolean } = { ok: false }
        for (let attempt = 0; attempt < 30 && !read.ok; attempt++) {
          read = (await evaluate(`(async () => {
            await document.fonts.ready
            const section = document.querySelector('section.metric-charts')
            if (!section) return { ok: false, reason: 'no metric-charts section' }
            const plots = [...section.querySelectorAll('.chart .chart-plot')]
            const axes = [...section.querySelectorAll('.metric-charts-axis')]
            const markers = [...section.querySelectorAll('.upload-markers-track')]
            if (plots.length < 2 || axes.length === 0 || markers.length === 0) {
              return {
                ok: false,
                reason: 'missing stacked chart parts',
                counts: { plots: plots.length, axes: axes.length, markers: markers.length },
              }
            }
            const left = plots[0].getBoundingClientRect().left
            const aligned = [...plots, ...axes, ...markers].every(
              (el) => Math.abs(el.getBoundingClientRect().left - left) <= 0.5,
            )
            const labelsClear = [...section.querySelectorAll('.chart')].every((chart) => {
              const plotLeft = chart.querySelector('.chart-plot').getBoundingClientRect().left
              return [...chart.querySelectorAll(':scope > .chart-label')].every(
                (el) => el.getBoundingClientRect().right < plotLeft,
              )
            })
            const firstChart = section.querySelector('.chart')
            const firstPlotLeft = firstChart
              .querySelector('.chart-plot')
              .getBoundingClientRect().left
            const probe = document.createElement('span')
            probe.className = 'chart-label'
            probe.style.top = '0%'
            firstChart.appendChild(probe)
            const named = []
            try {
              for (const text of ['134,2\\u00a0%', '1,024.5%']) {
                probe.textContent = text
                const rect = probe.getBoundingClientRect()
                named.push({
                  text,
                  width: Math.round(rect.width * 100) / 100,
                  gap: Math.round((firstPlotLeft - rect.right) * 100) / 100,
                  clear: rect.right < firstPlotLeft,
                })
              }
            } finally {
              probe.remove()
            }
            const ticksOk = axes.every((axis) => {
              const plotBox = axis.previousElementSibling
                ?.querySelector('.chart-plot')
                ?.getBoundingClientRect()
              if (!plotBox) return false
              const spans = [...axis.querySelectorAll('.chart-tick span')].map((span) => {
                const { left: l, right: r } = span.getBoundingClientRect()
                return { left: l, right: r }
              })
              return (
                spans.length > 0 &&
                spans.every(
                  ({ left: l, right: r }, i) =>
                    l >= plotBox.left - 0.5 &&
                    r <= plotBox.right + 0.5 &&
                    (i === 0 || l > spans[i - 1].right),
                )
              )
            })
            return {
              ok: aligned && labelsClear && named.every((each) => each.clear) && ticksOk,
              aligned,
              labelsClear,
              named,
              ticksOk,
            }
          })()`)) as { ok: boolean }
          if (!read.ok) await delay(100)
        }
        if (!read.ok) {
          throw new Error(
            `At ${label}, chart scale label clearance or shared gutter alignment failed: ${JSON.stringify(read)}`,
          )
        }
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      }
    }
  })

  // creator-analytics#783: the sample is a paid channel whose history starts inside the last 28
  // days, so with these six charts chosen its summary draws them, impressions and CTR last, each
  // plotting at 6rem with its axis labels inside, and each marks the history start with a line
  // inside its plot, right of its left edge, since the window starts before the history.
  await walk('state: impressions and CTR charts', async () => {
    await send('Page.navigate', {
      url: `${stub.origin}/app/?card=engagedViews,watchTime,revenue,rpm,impressions,ctr`,
    })
    await ready()
    const sliders = await slidersNamed(labelsOf(['Impressions', 'Impressions click-through rate']))
    for (const [index, slider] of sliders.entries()) {
      const name = ['impressions', 'CTR'][index]
      await plotHeightWithLabels(slider, 6, `The stacked ${name} chart`)
      const marker = (await on(
        slider,
        `function () {
          const plot = this.getBoundingClientRect()
          const lines = [...this.querySelectorAll('.history-start-line')]
          const line = lines[0]?.getBoundingClientRect()
          return {
            lines: lines.length,
            inside: !!line && line.left > plot.left + 0.5 && line.right <= plot.right + 0.5 &&
              line.top >= plot.top - 0.5 && line.bottom <= plot.bottom + 0.5,
            charts: this.closest('section.metric-charts').querySelectorAll('.metric-chart').length,
          }
        }`,
      )) as { lines: number; inside: boolean; charts: number }
      if (marker.charts !== 6) {
        throw new Error(`The paid channel's summary stacks ${marker.charts} charts, not six`)
      }
      if (marker.lines !== 1 || !marker.inside) {
        throw new Error(
          `The stacked ${name} chart does not mark the history start once inside its plot: ${JSON.stringify(marker)}`,
        )
      }
    }
  })

  // The bar has to hide what passes under its corners, but its square fill should be
  // indistinguishable from the page just outside the rounded line (stillstats#722).
  await walk('state: date range bar corners', async () => {
    try {
      // On taller screens the Year report can fit without scrolling.
      await send('Emulation.setDeviceMetricsOverride', {
        ...viewport,
        width: 768,
        height: 600,
        mobile: false,
      })
      for (const mode of ['light', 'dark']) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: mode }],
        })
        for (const path of ['/app/', '/app/audience', '/app/year-report']) {
          await send('Page.navigate', { url: stub.origin + path })
          await ready()
          for (const stuck of [false, true]) {
            const clip = (await evaluate(`(async () => {
              const bar = document.querySelector('.controls-bar')
              if (${stuck}) {
                scrollTo(0, bar.getBoundingClientRect().top + 180)
                await new Promise(requestAnimationFrame)
                // Put a dark or light strip right under the stuck bar, behind both corners.
                const strip = document.createElement('div')
                const box = bar.getBoundingClientRect()
                Object.assign(strip.style, {
                  position: 'fixed', top: '0', left: box.left + 'px',
                  width: box.width + 'px', height: '4px', background: 'var(--ink)',
                })
                bar.before(strip)
              }
              const box = bar.getBoundingClientRect()
              if (${stuck} && box.top !== 0) throw new Error('The bar did not stick')
              return { x: box.left - 4, y: box.top + scrollY, width: 8, height: 16, scale: 1 }
            })()`)) as { x: number; y: number; width: number; height: number; scale: number }
            const { data } = (await send('Page.captureScreenshot', { format: 'png', clip })) as {
              data: string
            }
            const difference = (await evaluate(`(async () => {
              const image = new Image()
              image.src = 'data:image/png;base64,${data}'
              await image.decode()
              const paint = document.createElement('canvas').getContext('2d')
              paint.drawImage(image, 0, 0)
              const pixel = (x, y = 1) => paint.getImageData(Math.floor(x * image.width), y, 1, 1).data
              // The Year report has its own bar. Its solid square cover matches the panel inside.
              const reference = ${path === '/app/year-report'} ? pixel(0.75, image.height - 1) : pixel(0.25)
              return Math.max(...Array.from(pixel(0.75), (channel, i) => Math.abs(channel - reference[i])))
            })()`)) as number
            // Allow for the page's grain on the two sides of the corner.
            if (difference > 8) {
              throw new Error(
                `Bar corner differs by ${difference} on ${path} in ${mode}, stuck=${stuck}`,
              )
            }
          }
        }
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: 'light' }],
      })
      await send('Page.navigate', { url: stub.origin + '/app/' })
      await ready()
    }
  })

  await walk('state: history labels on long ranges', async () => {
    for (const metrics of [narrow, viewport]) {
      await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
      try {
        for (const range of ['last365', 'lifetime']) {
          await send('Page.navigate', {
            url: `${stub.origin}/app/?window=${range}&card=impressions,ctr`,
          })
          await ready()
          const inside = await evaluate(`(() => {
            const page = document.documentElement
            const labels = [...document.querySelectorAll('.history-start-label')]
            return page.scrollWidth <= page.clientWidth && labels.length === 2 &&
              labels.every(label => {
                const plot = label.closest('[role="slider"]').getBoundingClientRect()
                const box = label.getBoundingClientRect()
                return box.width > 0 && box.left >= plot.left - 0.5 && box.right <= plot.right + 0.5 &&
                  label.scrollWidth <= label.clientWidth
              })
          })()`)
          if (!inside)
            throw new Error(`History labels or page overflow on ${range} at ${metrics.width}px`)
        }
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      }
    }
  })

  // creator-analytics#785: the sample is a paid channel, so the video list shows Impressions and
  // CTR after Engaged views, every row with a number in each, and the wider table still scrolls
  // inside its own box, which stays inside the page at 1280px and at 375px. A video's screen shows
  // each traffic source's impressions and CTR in a table in a row of its own under the traffic
  // sources and subscriber split, as wide as that row (creator-analytics#1048): at 375px the table
  // scrolls inside its box, which stays inside the page, and the page does not scroll sideways.
  // The whole table at 1280px is checked on staging by hand, as the stub's last28 table is
  // narrower than the old column. At both widths the video's own
  // impressions and CTR are the last two of the headline cards, inside the page, with none left
  // under the table (creator-analytics#1048), and the "stored up to" line is a muted caption with
  // no tint (creator-analytics#1042).
  await walk('state: impressions and CTR in the video list and traffic sources', async () => {
    for (const metrics of [viewport, narrow]) {
      await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
      try {
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        const list = (await evaluate(`(() => {
          const rows = document.querySelector('.video-list-rows')
          const headings = [...rows.querySelectorAll('thead th')].map((th) => th.textContent)
          const at = headings.indexOf('Impressions')
          const box = rows.querySelector('.video-list-scroll').getBoundingClientRect()
          const cells = [...rows.querySelectorAll('tbody tr')].map((row) => [
            row.children[at]?.textContent ?? '',
            row.children[at + 1]?.textContent ?? '',
          ])
          return {
            headings: headings.slice(at - 1, at + 2),
            cells,
            inside: box.left >= -0.5 && box.right <= document.documentElement.clientWidth + 0.5,
          }
        })()`)) as { headings: string[]; cells: string[][]; inside: boolean }
        const where = `at ${metrics.width}px`
        if (
          JSON.stringify(list.headings) !== JSON.stringify(['Engaged views', 'Impressions', 'CTR'])
        )
          throw new Error(`The list's headings ${where} are ${JSON.stringify(list.headings)}`)
        if (
          list.cells.length === 0 ||
          list.cells.some(([impressions]) => !/^[\d,]+/.test(impressions ?? ''))
        )
          throw new Error(`A list row ${where} has no impressions: ${JSON.stringify(list.cells)}`)
        if (!list.inside) throw new Error(`The list's scroll box ${where} runs past the page`)
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      }
    }
    for (const metrics of [viewport, narrow]) {
      await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
      try {
        await send('Page.navigate', {
          url: `${stub.origin}/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
        })
        await ready()
        const reach = (await evaluate(`(() => {
          const table = document.querySelector('.traffic-reach')
          const section = table.closest('.video-detail-section')
          const grid = document.querySelector('.video-detail-breakdowns').getBoundingClientRect()
          const row = section.getBoundingClientRect()
          const box = table.getBoundingClientRect()
          const width = document.documentElement.clientWidth
          const stored = [...section.querySelectorAll(':scope > p')].find((p) =>
            p.textContent.includes('stored up to'),
          )
          const look = (element) => {
            const style = getComputedStyle(element)
            return { background: style.backgroundColor, padding: style.padding, color: style.color }
          }
          return {
            rows: [...table.querySelectorAll('tr')].map((row) =>
              [...row.children].map((cell) => cell.textContent),
            ),
            row: {
              ownRow: section.closest('.video-detail-breakdowns') === null,
              underGrid: row.top >= grid.bottom - 0.5,
              fullWidth: Math.abs(row.left - grid.left) <= 0.5 && Math.abs(row.right - grid.right) <= 0.5,
              inside: box.left >= -0.5 && box.right <= width + 0.5,
              pageScrolls: document.documentElement.scrollWidth > width,
            },
            cardsInRow: section.querySelectorAll('.cards').length,
            cards: [...document.querySelectorAll('.video-detail-sections > .cards > div')].map((card) => {
              const box = card.getBoundingClientRect()
              return {
                label: card.querySelector('dt').textContent,
                inside: box.left >= -0.5 && box.right <= width + 0.5,
              }
            }),
            stored: stored && look(stored),
            ink: getComputedStyle(document.querySelector('main')).color,
          }
        })()`)) as {
          rows: string[][]
          row: {
            ownRow: boolean
            underGrid: boolean
            fullWidth: boolean
            inside: boolean
            pageScrolls: boolean
          }
          cardsInRow: number
          cards: { label: string; inside: boolean }[]
          stored?: { background: string; padding: string; color: string }
          ink: string
        }
        const where = `at ${metrics.width}px`
        const [head, ...rows] = reach.rows
        if (JSON.stringify(head?.slice(1, 3)) !== JSON.stringify(['Impressions', 'CTR']))
          throw new Error(
            `The traffic sources' table ${where} has the headings ${JSON.stringify(head)}`,
          )
        if (rows.length === 0 || rows.some((row) => !/%$/.test(row[2] ?? '')))
          throw new Error(
            `A traffic source ${where} has no impressions and CTR: ${JSON.stringify(rows)}`,
          )
        if (
          !reach.row.ownRow ||
          !reach.row.underGrid ||
          !reach.row.fullWidth ||
          !reach.row.inside ||
          reach.row.pageScrolls
        )
          throw new Error(`The impressions table's row ${where} is ${JSON.stringify(reach.row)}`)
        if (
          JSON.stringify(reach.cards.slice(-2).map(({ label }) => label)) !==
            JSON.stringify(['Impressions', 'Impressions click-through rate']) ||
          reach.cards.some(({ inside }) => !inside) ||
          reach.cardsInRow !== 0
        )
          throw new Error(
            `The video's own impressions and CTR cards ${where} are ${JSON.stringify(reach.cards)}`,
          )
        const transparent = 'rgba(0, 0, 0, 0)'
        if (
          !reach.stored ||
          reach.stored.background !== transparent ||
          reach.stored.padding !== '0px' ||
          reach.stored.color === reach.ink
        )
          throw new Error(
            `The "stored up to" line ${where} is ${JSON.stringify(reach.stored)}, the ink ${reach.ink}`,
          )
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      }
    }
  })

  // The "Upgrade" item's text and its hide button's name, restated from
  // apps/web/src/upgrade-prompt.ts, which reaches modules the walk's tsconfig does not compile.
  const upgradeLinkText = 'Upgrade'
  const hideUpgradeLabel = 'Hide Upgrade'

  /**
   * The sidebar's "Upgrade" item and its hide button, found on the accessibility tree, each inside
   * the screen's width (creator-analytics#907). Fails when either is missing.
   */
  async function sidebarUpgradeItem(where: string): Promise<string> {
    const link = await control('link', upgradeLinkText)
    const hide = await control('button', hideUpgradeLabel)
    for (const [name, objectId] of [
      [`"${upgradeLinkText}"`, link],
      [`"${hideUpgradeLabel}"`, hide],
    ] as const) {
      const { left, right, width } = (await on(
        objectId,
        `function () {
          const box = this.getBoundingClientRect()
          return { left: box.left, right: box.right, width: document.documentElement.clientWidth }
        }`,
      )) as { left: number; right: number; width: number }
      if (left < 0 || right > width) {
        throw new Error(
          `In ${where}, the sidebar's ${name} runs from ${left}px to ${right}px of ${width}px`,
        )
      }
    }
    return link
  }

  /** Clicks `link` and waits for the web app's upgrade screen, its heading on view. */
  async function opensUpgradeScreen(link: string, what: string): Promise<void> {
    await click(link)
    await waitFor(`location.pathname === '/app/upgrade'`, `${what} did not open the upgrade screen`)
    await ready()
    await pageHeading(upgradeText.heading)
  }

  // creator-analytics#788, as creator-analytics#915 and stillstats#133 left it: the sample channel
  // free, to its owner, on a product that offers Pro, shows only its own numbers. The summary holds
  // every card of Everything, and its impressions and CTR cards say no history is stored, with no
  // number; no chart heading, numbers table column or list column is impressions or CTR; a video's
  // traffic sources have no impressions and CTR table; and no "Sample" mark or sample note shows. The sidebar's "Upgrade" item opens the upgrade screen, with its heading and both
  // pricing cards at the configured prices (creator-analytics#913). The walk's policy listener
  // fails the step on any violation. The stub answers as the paid channel again after it, whether
  // it passes or fails.
  await walk(
    'state: a free channel shows only its own numbers, and the upgrade screen',
    async () => {
      stub.setTier('free')
      try {
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        const reach = await evaluate(`(() => {
        const reach = (selector) => [...document.querySelectorAll(selector)]
          .map((each) => each.textContent)
          .filter((text) => text.startsWith('Impressions') || text.startsWith('CTR'))
        return {
          cardCount: document.querySelectorAll('.summary-grid .card').length,
          cards: reach('.summary-grid .card dt'),
          unheld: [...document.querySelectorAll('.summary-grid .card')]
            .filter((card) => card.querySelector('dt')?.textContent.startsWith('Impressions'))
            .map((card) => card.querySelector('.card-number, .card-message')?.textContent),
          charts: reach('.metric-chart h2'),
          table: reach('.numbers-table thead th'),
          columns: reach('.video-list-rows thead th'),
          sample: /sample/i.test(document.querySelector('main')?.textContent ?? ''),
        }
      })()`)
        const expected = {
          // The nine metric cards and the Subscribers card (stillstats#152, stillstats#634).
          cardCount: 10,
          cards: ['Impressions', 'Impressions click-through rate'],
          unheld: ['No stored history in this range', 'No stored history in this range'],
          charts: [],
          table: [],
          columns: [],
          sample: false,
        }
        if (JSON.stringify(reach) !== JSON.stringify(expected))
          throw new Error(`A free channel's channel screen shows ${JSON.stringify(reach)}`)

        await send('Page.navigate', {
          url: `${stub.origin}/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
        })
        await ready()
        const sources = (await evaluate(`({
        bars: document.querySelectorAll('.bars li').length,
        reach: document.querySelector('.traffic-reach') !== null,
        sample: /sample/i.test(document.querySelector('main')?.textContent ?? ''),
      })`)) as { bars: number; reach: boolean; sample: boolean }
        if (sources.bars === 0 || sources.reach || sources.sample)
          throw new Error(`A free channel's video screen shows ${JSON.stringify(sources)}`)

        await opensUpgradeScreen(
          await sidebarUpgradeItem('the video screen at 1280px'),
          'The sidebar\'s "Upgrade"',
        )
        // creator-analytics#913: the two pricing cards at the stub's configured prices, $7 and $70.
        const plans = await evaluate(
          `JSON.stringify([...document.querySelectorAll('.upgrade-plan')].map((card) => [card.querySelector('.upgrade-badge')?.textContent ?? null, card.querySelector('.upgrade-price')?.textContent ?? null, card.querySelector('button')?.textContent ?? null]))`,
        )
        const expectedPlans = JSON.stringify([
          [null, '$7 a month', 'Subscribe monthly'],
          ['Save $14', '$70 a year', 'Subscribe yearly'],
        ])
        if (plans !== expectedPlans) {
          throw new Error(`The upgrade screen's pricing cards are ${String(plans)}`)
        }
      } finally {
        stub.setTier('paid')
      }
    },
  )

  // stillstats#758: the upgrade screen's cards fill the screen's width, three in a row where they fit,
  // two at 1024px and one from 768px down, and the two pricing cards sit on the first columns of the
  // same grid, or stack where it has one. Its answer held, the screen holds the place of each pricing
  // card, of the prices note and of the Upload comparisons card's ready line, so no card moves as the
  // answer lands when both comparisons count uploads, as the stub answers. When neither reaches 2,
  // the longer lines may move the cards below down, and every card keeps its column. Nothing scrolls
  // sideways.
  const heldUpgradeReads: string[] = []
  listen(({ method, params }) => {
    if (method !== 'Fetch.requestPaused') return
    const { url } = params.request as { url: string }
    if (new URL(url).pathname.endsWith('/upgrade')) heldUpgradeReads.push(String(params.requestId))
  })
  await walk(
    "state: the upgrade screen's cards fill the screen and hold still as its answer lands at 320px to 1920px (stillstats#758)",
    async () => {
      type Box = [left: number, top: number, width: number, height: number]
      interface UpgradeBoxes {
        screen: { left: number; right: number }
        sideways: number
        features: Box[]
        plans: Box[]
        note: Box[]
      }
      const boxesOf = (plan: string, note: string) =>
        evaluate(`(() => {
          const boxes = (selector) => [...document.querySelectorAll(selector)].map((each) => {
            const { left, top, width, height } = each.getBoundingClientRect()
            return [left, top + scrollY, width, height]
          })
          const { left, right } = document.querySelector('.signed-in-screen').getBoundingClientRect()
          return {
            screen: { left, right },
            sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            features: boxes('.upgrade-feature'),
            plans: boxes(${JSON.stringify(plan)}),
            note: boxes(${JSON.stringify(note)}),
          }
        })()`) as Promise<UpgradeBoxes>
      const off = (one: number, other: number) => Math.abs(one - other) > 0.5
      const moved = (held: Box[], landed: Box[]) =>
        held.length !== landed.length ||
        held.some((box, at) => box.some((edge, side) => off(edge, landed[at]?.[side] ?? -1)))
      const neitherReaches2: UpgradeComparison[] = [
        { window: 'first7', count: 0, availableOn: null },
        { window: 'first28', count: 0, availableOn: null },
      ]
      const problems: string[] = []
      stub.setTier('free')
      try {
        for (const [width, columns] of [
          [320, 1],
          [375, 1],
          [768, 1],
          [1024, 2],
          [1280, 3],
          [1920, 3],
        ] as const) {
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
          for (const comparisons of [null, neitherReaches2]) {
            const where = `At ${width}px${comparisons ? ' with neither comparison at 2' : ''}`
            heldUpgradeReads.length = 0
            await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/upgrade*' }] })
            await send('Page.navigate', { url: `${stub.origin}/app/upgrade` })
            for (let attempt = 0; attempt < 100 && heldUpgradeReads.length === 0; attempt++)
              await delay(50)
            const [requestId] = heldUpgradeReads
            if (!requestId) throw new Error(`${where}, the upgrade read was never held`)
            await waitFor(
              `document.fonts.ready.then(() => document.fonts.status === 'loaded' && document.querySelector('[data-slot="sidebar"], main header') !== null && document.querySelector('.upgrade-feature') !== null)`,
              `${where}, the feature cards never showed`,
            )
            const held = await boxesOf('.upgrade-plan-place', '.upgrade-prices-note-place')
            if (comparisons) {
              const read = `${stub.origin}/api/channels/${encodeURIComponent(sampleChannel.id)}/upgrade`
              const answer = (await (await fetch(read)).json()) as UpgradeAnswer
              await send('Fetch.fulfillRequest', {
                requestId,
                responseCode: 200,
                responseHeaders: [{ name: 'content-type', value: 'application/json' }],
                body: Buffer.from(JSON.stringify({ ...answer, comparisons })).toString('base64'),
              })
            } else await send('Fetch.continueRequest', { requestId })
            await send('Fetch.disable')
            await waitFor(
              `document.querySelectorAll('.upgrade-plan').length === 2 && document.querySelector('.upgrade-comparisons li') !== null`,
              `${where}, the answer never landed`,
            )
            await ready()
            const landed = await boxesOf('.upgrade-plan', '.upgrade-prices-note')
            const { screen, features, plans } = landed

            const row = features.filter(([, top]) => !off(top, features[0]?.[1] ?? -1))
            const last = row.at(-1)
            if (
              row.length !== columns ||
              !last ||
              off(row[0]?.[0] ?? -1, screen.left) ||
              off(last[0] + last[2], screen.right)
            ) {
              problems.push(
                `${where}, the first row is not ${columns} cards across the screen: ${JSON.stringify({ screen, row })}`,
              )
            }
            if (
              plans.some(([left, , planWidth], at) => {
                const column = features[columns === 1 ? 0 : at]
                return !column || off(left, column[0]) || off(planWidth, column[2])
              })
            ) {
              problems.push(
                `${where}, the pricing cards are off the feature cards' columns: ${JSON.stringify({ plans, features })}`,
              )
            }
            for (const part of ['features', 'plans', 'note'] as const) {
              const columnsOf = (boxes: Box[]) =>
                boxes.map(([left, , width]): Box => [left, 0, width, 0])
              const [before, after] = comparisons
                ? [columnsOf(held[part]), columnsOf(landed[part])]
                : [held[part], landed[part]]
              if (moved(before, after)) {
                problems.push(
                  `${where}, the ${part} moved as the answer landed: ${JSON.stringify({ held: held[part], landed: landed[part] })}`,
                )
              }
            }
            const sideways = Math.max(held.sideways, landed.sideways)
            if (sideways > 0) problems.push(`${where}, the page scrolls ${sideways}px sideways`)
          }
        }
      } finally {
        await send('Fetch.disable')
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        stub.setTier('paid')
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    },
  )

  // creator-analytics#907: the sample channel free, to its owner, on a product that offers Pro.
  // Beside the column at 1280px, and in the header's Menu panel at 375px, the "Upgrade" item
  // and its hide button sit inside the screen, and the item opens the upgrade screen. The walk never
  // presses the hide button, which would take the item off every screen after it. Then the
  // homepage's Pro card's "Subscribe" opens the upgrade screen signed in, and signed out the web
  // app's sign-in screen at the same address, whose sign-in lands back there (the API's sign-in
  // tests follow that through Google). The stub answers as the paid channel, signed in, after it.
  await walk('state: the sidebar\'s "Upgrade" item and the homepage\'s "Subscribe"', async () => {
    stub.setTier('free')
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      await opensUpgradeScreen(
        await sidebarUpgradeItem('the column at 1280px'),
        'The sidebar\'s "Upgrade"',
      )

      await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
      try {
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        await click(await control('button', 'Menu'))
        await opensUpgradeScreen(
          await sidebarUpgradeItem("the header's Menu panel at 375px"),
          'The Menu panel\'s "Upgrade"',
        )
        // creator-analytics#918: on the upgrade screen the panel's "Upgrade" is the current item,
        // filled in the accent token and inked in the on-accent token, as the panel's other
        // current items are, not in the row's soft ink.
        await click(await control('button', 'Menu'))
        const ink = await on(
          await sidebarUpgradeItem("the header's Menu panel on the upgrade screen"),
          `function () {
            const probe = document.createElement('span')
            probe.style.color = 'var(--on-accent)'
            probe.style.backgroundColor = 'var(--accent)'
            this.append(probe)
            const want = getComputedStyle(probe)
            const style = getComputedStyle(this)
            const result = JSON.stringify({
              current: this.getAttribute('aria-current'),
              color: style.color === want.color,
              background: style.backgroundColor === want.backgroundColor,
            })
            probe.remove()
            return result
          }`,
        )
        if (ink !== JSON.stringify({ current: 'page', color: true, background: true })) {
          throw new Error(
            `The Menu panel's current "Upgrade" is not on-accent ink on the accent: ${String(ink)}`,
          )
        }
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      }

      await send('Page.navigate', { url: `${stub.origin}/` })
      await waitFor(pageReadyCheck('/'), 'The homepage did not load')
      await opensUpgradeScreen(await control('link', 'Subscribe'), 'The homepage\'s "Subscribe"')

      stub.signedIn(false)
      await send('Page.navigate', { url: `${stub.origin}/` })
      await waitFor(pageReadyCheck('/'), 'The homepage did not load')
      await click(await control('link', 'Subscribe'))
      await waitFor(
        `location.pathname === '/app/upgrade'`,
        'Signed out, the homepage\'s "Subscribe" did not open /app/upgrade',
      )
      await waitFor(
        `[...document.querySelectorAll('button')].some((button) => button.textContent === 'Sign in with Google')`,
        'Signed out, /app/upgrade shows no "Sign in with Google"',
      )
    } finally {
      stub.signedIn(true)
      stub.setTier('paid')
    }
  })

  /**
   * The revenue card's "RPM: …" line, a button whose accessible name opens "RPM: ", by DevTools
   * object id. Fails, naming `where`, when no such button is on screen.
   */
  async function rpmLine(where: string): Promise<string> {
    const { root } = (await send('DOM.getDocument', { depth: 0 })) as {
      root: { nodeId: number }
    }
    const { nodes } = (await send('Accessibility.queryAXTree', {
      nodeId: root.nodeId,
      role: 'button',
    })) as { nodes: { backendDOMNodeId?: number; name?: { value?: string } }[] }
    const backendNodeId = nodes.find(
      ({ name, backendDOMNodeId }) => backendDOMNodeId && name?.value?.startsWith('RPM: '),
    )?.backendDOMNodeId
    if (!backendNodeId) throw new Error(`No "RPM: …" button on the revenue card ${where}`)
    const { object } = (await send('DOM.resolveNode', { backendNodeId })) as {
      object: { objectId: string }
    }
    return object.objectId
  }

  // creator-analytics#356: on a 375px screen the revenue card's "RPM: …" line is a button of its
  // own, raised above the label's button stretched over the card. A real press at the line's centre
  // toggles the RPM chart on under the default engaged views chart, and not the revenue chart the
  // label's button toggles (stillstats#297), which only Chrome's hit testing can show: happy-dom
  // lays nothing out. The RPM chart's card then names the slider's point and reads the sample
  // channel's currency.
  await walk('state: RPM line chooses the RPM chart at 375px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
    try {
      await send('Page.navigate', {
        url: `${stub.origin}/app/videos/${encodeURIComponent(newestVideo.id)}`,
      })
      await ready()
      const line = await rpmLine('at 375px')
      await on(line, "function () { this.scrollIntoView({ block: 'center' }) }")
      const { x, y } = await centreOf(line)
      await pressAt(x, y)

      await waitFor(
        `(() => {
          const sliders = [...document.querySelectorAll('[role="slider"]')].map((slider) =>
            slider.getAttribute('aria-label'),
          )
          return sliders.includes(${JSON.stringify(stackedLabels[3])}) &&
            sliders.includes(${JSON.stringify(stackedLabels[0])}) &&
            !sliders.includes(${JSON.stringify(stackedLabels[2])})
        })()`,
        'A press on the RPM line did not show the RPM chart under engaged views, without revenue',
      )
      if ((await on(line, "function () { return this.getAttribute('aria-pressed') }")) !== 'true') {
        throw new Error('The RPM line is not pressed after a press on it')
      }

      const rpm = await control('slider', stackedLabels[3] ?? '')
      await plotHeightWithLabels(rpm, 6, 'The RPM chart under engaged views at 375px')
      await on(rpm, 'function () { this.focus() }')
      if (!(await isFocused(rpm))) throw new Error('The RPM chart took no focus')
      await pressKey('End', 35)
      await samePointOnEvery([rpm], 'End on the RPM chart showed no card for its point')
      const value = await on(
        rpm,
        `function () {
          const card = this.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-card')
          return card ? card.querySelector('.chart-hover-value')?.textContent ?? '' : null
        }`,
      )
      if (typeof value !== 'string' || !/^\$\d/.test(value)) {
        throw new Error(`The RPM card at the last day is not in USD: ${JSON.stringify(value)}`)
      }
      await pressKey('Escape', 27)
      await on(rpm, 'function () { this.blur() }')
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  // creator-analytics#268, Nick's phone walk on 2026-11-06: the RPM line's button is raised above
  // the label's stretched ::after, and the sticky date range bar sits at the same z-index, so a line
  // scrolled under the stuck bar painted over it. On the list's route and a video's page, on a
  // phone and on a 1280px by 640px desktop window, the page scrolls until the line's centre sits
  // under the stuck bar, and the topmost element there, by Chrome's own hit testing, is inside the
  // bar.
  await walk('state: RPM line under the stuck date range bar', async () => {
    const shortDesktop = { width: 1280, height: 640, deviceScaleFactor: 1 }
    const failures: string[] = []
    try {
      for (const [size, metrics] of [
        ['375px', narrow],
        ['1280px by 640px', shortDesktop],
      ] as const) {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        for (const path of ['/app/', `/app/videos/${encodeURIComponent(newestVideo.id)}`]) {
          await send('Page.navigate', { url: `${stub.origin}${path}` })
          await ready()
          const where = `on ${path} at ${size}`
          const line = await rpmLine(where)
          const bar = await control('button', 'Date range, Last 28 days')
          const barBox = `function () {
            let bar = this.parentElement
            while (bar && getComputedStyle(bar).position !== 'sticky') bar = bar.parentElement
            if (!bar) return null
            const box = bar.getBoundingClientRect()
            return { top: box.top, bottom: box.bottom, height: box.height }
          }`
          const before = (await on(bar, barBox)) as { height: number } | null
          if (before === null) throw new Error(`${where} the date range sits in no sticky bar`)
          // The stuck bar runs from the window's top, so its middle is half its height down.
          const { y } = await centreOf(line)
          await evaluate(
            `window.scrollTo({ top: window.scrollY + ${y - before.height / 2}, behavior: 'instant' })`,
          )
          await evaluate(
            'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
          )
          const { x, y: under } = await centreOf(line)
          const stuck = (await on(bar, barBox)) as { top: number; bottom: number }
          if (!(stuck.top <= 0.5 && under > stuck.top && under < stuck.bottom)) {
            throw new Error(
              `${where} the RPM line's centre at ${under}px is not under the stuck bar: ${JSON.stringify(stuck)}`,
            )
          }
          const top = await on(
            bar,
            `function () {
              let bar = this.parentElement
              while (bar && getComputedStyle(bar).position !== 'sticky') bar = bar.parentElement
              const top = document.elementFromPoint(${x}, ${under})
              return bar.contains(top)
                ? null
                : (top?.textContent ?? '').trim().slice(0, 60) || String(top?.tagName)
            }`,
          )
          if (top !== null) {
            failures.push(`${where} the RPM line paints over the stuck date range bar: "${top}"`)
          }
        }
      }
      if (failures.length > 0) throw new Error(failures.join('; '))
    } finally {
      await evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  // creator-analytics#461: the stuck date range bar reads as one piece, with nothing of the page
  // showing through its rounded corners. On the list's route after a real press on "Next page",
  // which lands the table under the bar (creator-analytics#236), and on the channel screen and the
  // Audience screen scrolled by 400px, the topmost element one pixel in from each of the stuck
  // bar's four corners, by Chrome's own hit testing, is inside the bar. Chrome hit tests a rounded
  // box by its curve, so a corner cut out of the bar's fill hits whatever scrolls under it.
  await walk('state: stuck date range bar has no gaps at its corners', async () => {
    const failures: string[] = []
    try {
      for (const [where, path, reach] of [
        ['on /app/ after "Next page"', '/app/', 'next page'],
        ['on /app/ scrolled by 400px', '/app/', 400],
        ['on /app/audience scrolled by 400px', '/app/audience', 400],
      ] as const) {
        await send('Page.navigate', { url: `${stub.origin}${path}` })
        await ready()
        if (reach === 'next page') {
          await click(await control('link', 'Next page'))
          await waitFor('window.scrollY > 0', `${where} the page did not scroll to the list`)
          await ready()
        } else {
          await evaluate(`window.scrollTo({ top: ${reach}, behavior: 'instant' })`)
        }
        await evaluate(
          'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
        )
        const corners = (await on(
          await control('button', 'Date range, Last 28 days'),
          `function () {
            let bar = this.parentElement
            while (bar && getComputedStyle(bar).position !== 'sticky') bar = bar.parentElement
            if (!bar) return null
            const box = bar.getBoundingClientRect()
            const points = {
              'top left': [box.left + 1, box.top + 1],
              'top right': [box.right - 1.5, box.top + 1],
              'bottom left': [box.left + 1, box.bottom - 1.5],
              'bottom right': [box.right - 1.5, box.bottom - 1.5],
            }
            const gaps = []
            for (const [corner, [x, y]] of Object.entries(points)) {
              const top = document.elementFromPoint(x, y)
              if (bar.contains(top)) continue
              const text = (top?.textContent ?? '').trim().slice(0, 40)
              gaps.push(corner + ' shows ' + String(top?.tagName).toLowerCase() + ' "' + text + '"')
            }
            return { top: box.top, gaps }
          }`,
        )) as { top: number; gaps: string[] } | null
        if (corners === null) {
          failures.push(`${where} the date range sits in no sticky bar`)
        } else if (corners.top > 0.5) {
          failures.push(`${where} the date range bar is not stuck: its top is at ${corners.top}px`)
        } else {
          failures.push(...corners.gaps.map((gap) => `${where} the stuck bar's ${gap}`))
        }
      }
      if (failures.length > 0) throw new Error(failures.join('; '))
    } finally {
      await evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
    }
  })

  // creator-analytics#399: the launch chart's plot carries `cursor-plot` too, so #397's rule bounds
  // its card on a 375px screen, and a long title now cuts short with an ellipsis rather than
  // running past the card. The keys place the card on the first line the sample draws on every day
  // of the window, at its first day and then its last.
  await walk('state: launch chart card at 375px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
    try {
      await send('Page.navigate', { url: `${stub.origin}${launchAddress}` })
      await ready()
      const full = launchLines.findIndex(({ days }) => days.length === launchDays)
      if (full === -1) throw new Error(`The sample draws no launch line on all ${launchDays} days`)
      const slider = await launchSlider()
      await on(slider, 'function () { this.focus() }')
      if (!(await isFocused(slider))) throw new Error('The launch chart took no focus')

      // The first ArrowDown selects the first line at Day 1, and each one after it the next line.
      for (let press = 0; press <= full; press++) await pressKey('ArrowDown', 40)
      await launchStateWhere(
        slider,
        showsLaunch(full, 1),
        `ArrowDown did not select ${launchLines[full]?.title} on Day 1`,
      )
      await launchCardFits(slider, 'At the first day of the launch chart')

      await pressKey('End', 35)
      await launchStateWhere(
        slider,
        showsLaunch(full, launchDays),
        `End did not select ${launchLines[full]?.title} on Day ${launchDays}`,
      )
      await launchCardFits(slider, 'At the last day of the launch chart')

      await pressKey('Escape', 27)
      await on(slider, 'function () { this.blur() }')
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  /**
   * The engaged views card's height on a video's screen and its card placeholder's, in CSS pixels,
   * with the number of lines its ratio line takes. The placeholder is planted in a cards row of its
   * own after the card's row, as `CardsPlaceholder` lays it out, and removed once measured. The
   * channel summary's cards are as tall as their content, and the summary's own placeholder holds
   * each card's height (stillstats#257's step). Throws when no engaged views card
   * shows, or when no ratio line shows, so the check cannot pass on a card that lost its line.
   */
  async function engagedViewsCardHeights(): Promise<{
    card: number
    placeholder: number
    ratioLines: number
  }> {
    const heights = (await evaluate(`(() => {
      const card = [...document.querySelectorAll('.cards .card')].find(
        (each) => each.querySelector('dt')?.textContent === 'Engaged views',
      )
      if (!card) return 'no engaged views card'
      const ratio = card.querySelector('.card-detail [aria-hidden="true"]')
      if (!ratio) return 'no ratio line in the engaged views card'
      const row = document.createElement('div')
      row.className = 'cards'
      const placeholder = document.createElement('div')
      placeholder.className = 'placeholder placeholder-card'
      row.append(placeholder)
      card.closest('.cards').after(row)
      const placeholderHeight = placeholder.getBoundingClientRect().height
      row.remove()
      return {
        card: card.getBoundingClientRect().height,
        placeholder: placeholderHeight,
        ratioLines: ratio ? ratio.getClientRects().length : 0,
      }
    })()`)) as { card: number; placeholder: number; ratioLines: number } | string
    if (typeof heights === 'string') throw new Error(heights)
    return heights
  }

  // creator-analytics#242: the ratio line under the views line wraps on a card narrower than about
  // 18rem, as three cards to a row are at 800px, and stays on one line at 1280px. Either
  // way a video's engaged views card is as tall as the card placeholder that holds its place, so
  // the row does not move when the answer lands (creator-analytics issue 119, W24). The summary's
  // cards, the Live summary's at zero engaged views among them, are checked against the summary's
  // own placeholder in stillstats#257's step. The paid sample's video screen has five cards to a row since
  // creator-analytics#1048, so its ratio line wraps at 1280px too, and the free sample's video
  // screen, three cards to a row, is the one that keeps it on one line there. The stub answers as
  // the paid channel again after it, whether it passes or fails.
  await walk('state: engaged views card as tall as its placeholder', async () => {
    const mismatches: string[] = []
    const lines = new Set<number>()
    try {
      for (const width of [viewport.width, 800]) {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, width, mobile: false })
        for (const tier of ['paid', 'free'] as const) {
          const path = `/app/videos/${encodeURIComponent(newestVideo.id)}`
          stub.setTier(tier)
          await send('Page.navigate', { url: `${stub.origin}${path}` })
          await ready()
          const { card, placeholder, ratioLines } = await engagedViewsCardHeights()
          lines.add(ratioLines)
          if (Math.abs(card - placeholder) > 0.5) {
            mismatches.push(
              `${path}, ${tier}, at ${width}px: the card is ${card}px, its placeholder ${placeholder}px, ` +
                `the ratio line ${ratioLines} lines`,
            )
          }
        }
      }
    } finally {
      stub.setTier('paid')
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
    if (mismatches.length > 0) throw new Error(mismatches.join('; '))
    if (!lines.has(1) || !lines.has(2)) {
      throw new Error(
        `The ratio line took ${[...lines].join(' and ')} lines, not one somewhere and two elsewhere`,
      )
    }
  })

  // creator-analytics#891: on a 375px screen, with the second channel listed, the header is one
  // row, the wordmark, the "Menu" button and the avatar, each vertical centre on the wordmark's,
  // and the sidebar's items sit behind the button: a real press opens its panel under the header,
  // inside the screen, with the channel screens, "Thumbnail preview", "Get more views"
  // (stillstats#100), "Send feedback", the support
  // item with its "Hide" text (creator-analytics#413, #476) and the channel picker, its select
  // inside the screen with the fixture's long channel names (review pass 1 finding 1: in the row,
  // a second channel's picker wrapped it); a real press on Audience opens that screen and closes
  // the panel; Enter on the focused button opens it again, Audience current, Tab moves onto its
  // first link, and Escape closes it with focus back on the button. No collapse button on view. It
  // never presses a new-tab link, which would open a page off the stub.
  await walk("state: the header's Menu at 375px", async () => {
    type Box = { top: number; left: number; right: number; height: number; width: number }
    const boxOf = `function () {
      const box = this.getBoundingClientRect()
      const width = document.documentElement.clientWidth
      return { top: box.top, left: box.left, right: box.right, height: box.height, width }
    }`
    const centreOf = (box: Box) => box.top + box.height / 2
    const menuExpanded = `document.querySelector('.header-menu-button')?.getAttribute('aria-expanded')`
    /** Fails when a control with this role and name is on the accessibility tree. */
    const absent = async (role: string, name: string, when: string) => {
      const found = await control(role, name).then(
        () => true,
        () => false,
      )
      if (found) throw new Error(`${when}, the ${role} "${name}" is on the accessibility tree`)
    }
    stub.listSecondChannel(true)
    await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      const menu = await control('button', 'Menu')
      const items = {
        'the wordmark': await control('link', 'stillstats'),
        '"Menu"': menu,
        'the avatar': await control('button', settingsName),
      }
      const boxes: Record<string, Box> = {}
      for (const [name, objectId] of Object.entries(items)) {
        const inHeader = await on(objectId, `function () { return !!this.closest('header') }`)
        if (inHeader !== true) throw new Error(`At 375px ${name} is not in the header`)
        boxes[name] = (await on(objectId, boxOf)) as Box
      }
      const wordmark = boxes['the wordmark']
      if (!wordmark) throw new Error('No box for the wordmark')
      const header = (await on(
        menu,
        `function () { return this.closest('header').getBoundingClientRect().height }`,
      )) as number
      const tallest = Math.max(...Object.values(boxes).map(({ height }) => height))
      if (
        Object.values(boxes).some(
          (box) =>
            Math.abs(centreOf(box) - centreOf(wordmark)) > 0.5 ||
            box.left < 0 ||
            box.right > box.width,
        ) ||
        !(header < tallest * 1.5)
      ) {
        throw new Error(
          `At 375px the header, ${header}px tall, is not one row: ${JSON.stringify(boxes)}`,
        )
      }
      if ((await evaluate(menuExpanded)) !== 'false') {
        throw new Error('At 375px the Menu button does not start closed')
      }
      await absent('link', 'Videos', 'At 375px with the Menu closed')
      await absent('link', 'Audience', 'At 375px with the Menu closed')
      for (const name of ['Collapse sidebar', 'Expand sidebar']) {
        await absent('button', name, 'At 375px')
      }

      const menuBox = (await on(menu, boxOf)) as Box
      await pressAt((menuBox.left + menuBox.right) / 2, centreOf(menuBox))
      await waitFor(`${menuExpanded} === 'true'`, 'A press on "Menu" did not open its panel', 30)
      const names = [
        'Videos',
        'Audience',
        'Retention',
        'Year report',
        "What's new",
        thumbnailPreviewItem,
        getMoreViewsItem,
        'Send feedback',
        'Support Stillstats',
      ]
      for (const name of names) await control('link', name)
      const listed = (await evaluate(
        `[...document.querySelectorAll('.header-menu-panel a')].map((link) => link.getAttribute('aria-label') ?? link.textContent)`,
      )) as string[]
      if (JSON.stringify(listed) !== JSON.stringify(names)) {
        throw new Error(`At 375px the Menu panel lists ${JSON.stringify(listed)}`)
      }
      await sidebarSupportItem()
      const hideText = await on(
        await control('button', 'Hide Support Stillstats'),
        'function () { return this.textContent }',
      )
      if (hideText !== 'Hide') {
        throw new Error(`At 375px the support item's button reads "${hideText}"`)
      }
      const picker = (await on(
        await control('combobox', 'Channel'),
        `function () {
          const box = this.getBoundingClientRect()
          const width = document.documentElement.clientWidth
          return { inPanel: !!this.closest('.header-menu-panel'), left: box.left, right: box.right, width }
        }`,
      )) as { inPanel: boolean; left: number; right: number; width: number }
      if (!picker.inPanel || picker.left < 0 || picker.right > picker.width) {
        throw new Error(
          `At 375px the channel picker is not inside the Menu panel and the screen: ${JSON.stringify(picker)}`,
        )
      }
      const panel = (await evaluate(`(() => {
        const box = document.querySelector('.header-menu-panel').getBoundingClientRect()
        const header = document.querySelector('header').getBoundingClientRect()
        const width = document.documentElement.clientWidth
        return { top: box.top, left: box.left, right: box.right, headerBottom: header.bottom, width }
      })()`)) as { top: number; left: number; right: number; headerBottom: number; width: number }
      if (panel.top < panel.headerBottom - 0.5 || panel.left < 0 || panel.right > panel.width) {
        throw new Error(`At 375px the Menu panel is not under the header: ${JSON.stringify(panel)}`)
      }

      // The panel lies over the page, the date range select under it included: with the panel at
      // the controls bar's z-index, the select took this press (creator-analytics#891).
      const audienceLink = await control('link', 'Audience')
      const audience = (await on(audienceLink, boxOf)) as Box
      const [x, y] = [(audience.left + audience.right) / 2, centreOf(audience)]
      const onTop = await on(
        audienceLink,
        `function () { return this.contains(document.elementFromPoint(${x}, ${y})) }`,
      )
      if (onTop !== true) {
        throw new Error("At 375px something on the page sits over the Menu panel's Audience link")
      }
      await pressAt(x, y)
      await waitFor(
        `location.pathname === '/app/audience'`,
        'A press on Audience in the Menu panel did not open the Audience screen',
        30,
      )
      await ready()
      await control('heading', 'Audience')
      if ((await evaluate(menuExpanded)) !== 'false') {
        throw new Error('After a press on Audience the Menu panel is still open')
      }

      await on(menu, 'function () { this.focus() }')
      await pressKey('Enter', 13, { text: '\r' })
      await waitFor(`${menuExpanded} === 'true'`, 'Enter on "Menu" did not open its panel', 30)
      const current = await on(
        await control('link', 'Audience'),
        `function () { return this.getAttribute('aria-current') }`,
      )
      if (current !== 'page') {
        throw new Error(`On the Audience screen its Menu link carries aria-current ${current}`)
      }
      await pressKey('Tab', 9)
      const inPanel = await focusedRoleAndName()
      if (inPanel !== 'link Videos') {
        throw new Error(`Tab from "Menu" moved focus onto ${inPanel}, not the panel's first link`)
      }
      await pressKey('Escape', 27)
      await waitFor(
        `document.querySelector('.header-menu-panel')?.hidden === true`,
        'Escape did not close the Menu panel',
        30,
      )
      const focused = await focusedRoleAndName()
      if (focused !== 'button Menu') {
        throw new Error(`After Escape in the Menu panel, focus is on ${focused}`)
      }
    } finally {
      stub.listSecondChannel(false)
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
    }
  })

  // stillstats#531: in the header's Menu at 375px, a real press near the right end of the "Thumbnail
  // preview" row and of the "Get more views" row, past the text, reaches the row's link, which opens
  // a new tab. The page catches the click before the link opens, so no page off the stub loads.
  await walk(
    "state: the right end of the Menu's new-tab rows opens their links at 375px",
    async () => {
      await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
      try {
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        await click(await control('button', 'Menu'))
        await evaluate(`document.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopImmediatePropagation()
          const link = event.target.closest('a[target="_blank"]')
          window.pressedLink = link?.getAttribute('aria-label') ?? 'no link'
        }, { capture: true })`)
        const missed: string[] = []
        for (const name of [thumbnailPreviewItem, getMoreViewsItem]) {
          const row = (await on(
            await control('link', name),
            `function () {
              const { right, top, height } = this.closest('li').getBoundingClientRect()
              window.pressedLink = null
              return { right, middle: top + height / 2 }
            }`,
          )) as { right: number; middle: number }
          await pressAt(row.right - 8, row.middle)
          const pressed = await evaluate('window.pressedLink')
          if (pressed !== name) missed.push(`the "${name}" row's reached ${pressed}`)
        }
        if (missed.length > 0) {
          throw new Error(`Of the presses at a row's right end, ${missed.join(', and ')}`)
        }
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
      }
    },
  )

  /** The table on screen whose accessible name, its caption, starts with `start`. */
  async function tableNamed(start: string): Promise<string> {
    const { root } = (await send('DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } }
    const { nodes } = (await send('Accessibility.queryAXTree', {
      nodeId: root.nodeId,
      role: 'table',
    })) as { nodes: { name?: { value?: string }; backendDOMNodeId?: number }[] }
    const backendNodeId = nodes.find(
      (node) => node.backendDOMNodeId && String(node.name?.value ?? '').startsWith(start),
    )?.backendDOMNodeId
    if (!backendNodeId) throw new Error(`No table named "${start}..." on screen`)
    const { object } = (await send('DOM.resolveNode', { backendNodeId })) as {
      object: { objectId: string }
    }
    return object.objectId
  }

  /** The colour the line token resolves to in the current mode, as Chrome writes a computed colour. */
  const lineColour = async () =>
    String(
      await evaluate(`(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--line)'
        document.body.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
      })()`),
    )

  /**
   * Each drawn cell of the table whose line before it is wrong: 1px, solid, in `line` for every
   * cell but the first column's, which has none. The first column is the cells at the table's
   * start, so a cell spanning heading rows or the second heading row's first cell is placed by
   * where Chrome draws it, not by its markup.
   */
  const wrongColumnLines = async (table: string, line: string) =>
    (await on(
      table,
      `function () {
        const start = this.getBoundingClientRect().left
        const wrong = []
        for (const row of this.rows) {
          for (const cell of row.cells) {
            if (cell.getClientRects().length === 0) continue
            const first = Math.abs(cell.getBoundingClientRect().left - start) < 1
            const style = getComputedStyle(cell)
            const drawn = [
              style.borderInlineStartWidth,
              style.borderInlineStartStyle,
              style.borderInlineStartColor,
            ]
            const right = first
              ? drawn[0] === '0px'
              : drawn[0] === '1px' && drawn[1] === 'solid' && drawn[2] === ${JSON.stringify(line)}
            if (!right) {
              wrong.push(
                (first ? 'first column ' : '') + '"' + cell.textContent.trim().slice(0, 30) + '" ' +
                  drawn.join(' '),
              )
            }
          }
        }
        return wrong
      }`,
    )) as string[]

  /**
   * Where the video list's fixed column fails to keep its line with the list scrolled sideways: in
   * the first heading row and the first body row, the fixed cell stays at the scroll box's start,
   * the second column's cell sits under it, and the fixed cell draws its 1px line in `line`.
   */
  const fixedColumnLineLost = async (table: string, line: string) =>
    (await on(
      table,
      `function () {
        const box = this.parentElement
        box.scrollLeft = 120
        if (box.scrollLeft === 0) return ['the list did not scroll sideways']
        const boxStart = box.getBoundingClientRect().left
        const lost = []
        for (const [name, row] of [['heading', this.tHead.rows[0]], ['body', this.tBodies[0].rows[0]]]) {
          const [fixed, next] = row.cells
          const at = fixed.getBoundingClientRect()
          if (Math.abs(at.left - boxStart) >= 1) lost.push(name + ' row: the fixed cell moved')
          if (!(next.getBoundingClientRect().left < at.right)) {
            lost.push(name + ' row: the second column is not under the fixed cell')
          }
          const shadow = getComputedStyle(fixed).boxShadow
          if (shadow !== ${JSON.stringify(`${line} 1px 0px 0px 0px`)}) {
            lost.push(name + ' row: the fixed cell draws ' + shadow)
          }
        }
        box.scrollLeft = 0
        return lost
      }`,
    )) as string[]

  // creator-analytics#645 and #684: on a video's page at 1280px and at 375px, the video player
  // loads with the screen, with no press: the fake player from 'self' (fake-youtube-iframe-api.js),
  // its frame on YouTube's privacy-enhanced host, which the page's frame-src must admit, and the
  // only request to YouTube is that frame's, which the YouTube session answers. Once the fake
  // reports ready the box holds the frame alone, which fills it, and sits above the audience
  // retention pair. The box has no role, so it is found from the frame, by its title, as its
  // nearest 16:9 ancestor. At 1280px a real mouse click on the audience retention plot then moves
  // the fake player to the start of the clicked point's slice, which the fake writes to its frame's
  // `data-time` (creator-analytics#646, #686); its frame stays unstarted after ready, so the player
  // boundary cues it at that time. The step's listener fails it on any content security policy
  // violation.
  /**
   * The page's frame named `title`, by DevTools object id, once the fake player has run in it and
   * reported ready, and the thumbnail has left its box.
   */
  const loadedFrame = async (title: string, what: string): Promise<string> => {
    const expression = `[...document.querySelectorAll('iframe')].find((each) => each.title === ${JSON.stringify(title)})`
    await waitFor(`Boolean(${expression}?.dataset.fakePlayer)`, what, 50)
    await waitFor(
      `!${expression}.closest('.video-player').querySelector('img')`,
      `${what}: the thumbnail stayed over the ready player`,
      50,
    )
    const { result: frame } = (await send('Runtime.evaluate', { expression })) as {
      result: { objectId: string }
    }
    return frame.objectId
  }
  /**
   * A real mouse click a third of the way across the audience retention plot, after the pointer
   * moves there, and the wait until the fake player's frame names the start of the slice of the
   * point the slider then shows, from the sample's own points and the video's duration. The time is
   * the app's own `playerSecondsAt`, whose rule `video-player.test.ts` holds: the walk shows only
   * that a real click in Chrome reaches the player with it. Answers that time, in seconds.
   */
  const clickMovesPlayer = async (frameTitle: string): Promise<number> => {
    const points = (
      (await (
        await fetch(
          `${stub.origin}/api/channels/${sampleChannel.id}/videos/${encodeURIComponent(newestLongVideo.id)}`,
        )
      ).json()) as VideoDetailAnswer
    ).audienceRetention
    const [watching] = await retentionSliders()
    if (!watching) throw new Error('No audience retention plot beside the loaded player')
    await on(watching, `function () { this.scrollIntoView({ block: 'center' }) }`)
    await delay(100)
    const at = (await on(
      watching,
      `function () {
        const { left, top, width, height } = this.getBoundingClientRect()
        return { x: left + width / 3, y: top + height / 2 }
      }`,
    )) as { x: number; y: number }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y })
    await pressAt(at.x, at.y)
    const shown = (await on(
      watching,
      `function () { return { now: this.getAttribute('aria-valuenow'), text: this.getAttribute('aria-valuetext') } }`,
    )) as { now: string | null; text: string | null }
    const picked = Number(shown.now) - 1
    if (shown.text === noPoint || points[picked] === undefined) {
      throw new Error(
        `The click on the audience retention plot showed no point: ${JSON.stringify(shown)}`,
      )
    }
    const expected = String(playerSecondsAt(points, picked, newestLongVideo.durationSeconds))
    const frameTime = `[...document.querySelectorAll('iframe')].find((each) => each.title === ${JSON.stringify(frameTitle)})?.dataset.time`
    await waitFor(
      `${frameTime} === ${JSON.stringify(expected)}`,
      `The click on the audience retention plot did not move the fake player to ${expected} seconds: it reads ${String(await evaluate(frameTime))}`,
      50,
    )
    return Number(expected)
  }

  await walk(
    "state: video player beside the retention pair at 1280px and 2560px and above it at 375px, 1.5rem from it, loaded with the screen in its box, and a Short's 9:16 frame",
    async () => {
      type Rect = { left: number; top: number; right: number; bottom: number }
      type Box = Rect & { width: number; height: number }
      // The player's box: the nearest ancestor that is 16:9, or 9:16 for a Short.
      const boxOf = `function () {
      let box = this
      while (box && !['16 / 9', '9 / 16'].includes(getComputedStyle(box).aspectRatio)) {
        box = box.parentElement
      }
      if (!box) return null
      const { left, top, right, width, height, bottom } = box.getBoundingClientRect()
      return { left, top, right, width, height, bottom }
    }`
      const rectOf =
        'function () { const { left, top, right, bottom } = this.getBoundingClientRect(); return { left, top, right, bottom } }'
      const moved = (before: Box, after: Box) =>
        (['left', 'top', 'width', 'height'] as const).some(
          (side) => Math.abs(before[side] - after[side]) > 0.5,
        )
      const scrollToRetention = (objectId: string) =>
        on(objectId, `function () { this.closest('section').scrollIntoView({ block: 'start' }) }`)
      const windowSize = async () =>
        (await evaluate('({ width: innerWidth, height: innerHeight })')) as {
          width: number
          height: number
        }
      const inside = (rect: Rect, { width, height }: { width: number; height: number }) =>
        rect.left >= -0.5 &&
        rect.top >= -0.5 &&
        rect.right <= width + 0.5 &&
        rect.bottom <= height + 0.5
      const frameTitle = `Video player: ${newestLongVideo.title}`
      try {
        for (const [width, metrics] of [
          ['1280px', viewport],
          ['2560px', wideAt(2560)],
          ['375px', narrow],
        ] as const) {
          youtubeRequests.length = 0
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await send('Page.navigate', {
            url: `${stub.origin}/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
          })
          await ready()
          const frame = await loadedFrame(
            frameTitle,
            `At ${width} the screen loaded no player named "${frameTitle}"`,
          )
          await scrollToRetention(frame)
          await delay(100)
          const before = (await on(frame, boxOf)) as Box | null
          if (!before) throw new Error(`At ${width} the player has no 16:9 box`)
          const sliders = await retentionSliders()
          const [firstRetention] = sliders
          if (!firstRetention || sliders.length !== 2) {
            throw new Error(`At ${width} the audience retention pair does not show`)
          }
          const slider = (await on(firstRetention, rectOf)) as Rect
          // The pair's own box, since the plot's labels stand inside it, left of the plot.
          const pair = (await on(
            firstRetention,
            `function () { return (${rectOf}).call(this.closest('.retention-pair')) }`,
          )) as Rect
          if (metrics !== narrow) {
            const view = await windowSize()
            const plots = await Promise.all(
              sliders.map(async (each) => (await on(each, rectOf)) as Rect),
            )
            if (
              before.right > slider.left + 0.5 ||
              before.bottom < slider.top ||
              before.top > slider.bottom
            ) {
              throw new Error(
                `At ${width} the player's box is not beside the retention pair: ${JSON.stringify({ box: before, slider })}`,
              )
            }
            if (before.width > 640.5 || Math.abs(pair.left - before.right - 24) > 0.5) {
              throw new Error(
                `At ${width} the player's box is not at most 40rem wide and 1.5rem from the retention pair: ${JSON.stringify({ box: before, pair })}`,
              )
            }
            const outside = [before, ...plots].filter((rect) => !inside(rect, view))
            if (outside.length > 0) {
              throw new Error(
                `At ${width} the player and both retention plots are not inside the ${view.width} by ${view.height} window together: ${JSON.stringify(outside)}`,
              )
            }
          } else {
            if (Math.abs(pair.top - before.bottom - 24) > 0.5) {
              throw new Error(
                `At ${width} the player's box ends at ${before.bottom}px, not 1.5rem above the retention pair's first plot at ${pair.top}px`,
              )
            }
            if (before.width < 200 || before.height < 200) {
              throw new Error(
                `At ${width} the player's box is ${before.width} by ${before.height}, under Google's 200 by 200 minimum`,
              )
            }
          }
          const shown = (await on(
            frame,
            `function () {
            const box = this.closest('.video-player')
            const { left, top, width, height, right, bottom } = this.getBoundingClientRect()
            return {
              origin: new URL(this.src).origin,
              rect: { left, top, width, height, right, bottom },
              others: [...box.querySelectorAll('*')].filter(
                (each) => each !== this && !each.contains(this),
              ).length,
            }
          }`,
          )) as { origin: string; rect: Box; others: number }
          if (shown.origin !== 'https://www.youtube-nocookie.com') {
            throw new Error(`At ${width} the player frames from ${shown.origin}`)
          }
          if (moved(before, shown.rect) || shown.others > 0) {
            throw new Error(
              `At ${width} the ready player's frame does not fill its box alone: ${JSON.stringify({ box: before, ...shown })}`,
            )
          }
          const unexpected = youtubeRequests.filter(
            (url) => !url.startsWith('https://www.youtube-nocookie.com/embed/'),
          )
          if (unexpected.length > 0 || youtubeRequests.length === 0) {
            throw new Error(
              `At ${width} the screen asked YouTube for ${JSON.stringify(youtubeRequests)}, not the player's frame alone`,
            )
          }
          if (width === '1280px') await clickMovesPlayer(frameTitle)
        }

        // A Short's box: 9:16, its height at most 60% of the window's and its sides at least
        // Google's 200 pixels, centred in the first column of the section's body.
        for (const [width, metrics] of [
          ['1280px', viewport],
          ['375px', narrow],
        ] as const) {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await send('Page.navigate', {
            url: `${stub.origin}/app/videos/${encodeURIComponent(newestShort.id)}`,
          })
          await ready()
          const shortTitle = `Video player: ${newestShort.title}`
          const frame = await loadedFrame(
            shortTitle,
            `At ${width} the Short's screen loaded no player named "${shortTitle}"`,
          )
          await scrollToRetention(frame)
          await delay(100)
          const short = (await on(
            frame,
            `function () {
            const box = this.closest('.video-player')
            const column = box.parentElement
            const { left, right, width, height } = box.getBoundingClientRect()
            const [track] = getComputedStyle(column).gridTemplateColumns.split(' ')
            const columnLeft = column.getBoundingClientRect().left
            return {
              aspectRatio: getComputedStyle(box).aspectRatio,
              width,
              height,
              leftGap: left - columnLeft,
              rightGap: columnLeft + parseFloat(track) - right,
            }
          }`,
          )) as {
            aspectRatio: string
            width: number
            height: number
            leftGap: number
            rightGap: number
          }
          const view = await windowSize()
          if (
            short.aspectRatio !== '9 / 16' ||
            short.height > 0.6 * view.height + 0.5 ||
            short.height < 200 ||
            short.width < 200 ||
            Math.abs(short.leftGap - short.rightGap) > 1
          ) {
            throw new Error(
              `At ${width} the Short's player box is not 9:16, at most 60% of the window's ${view.height}px height and at least 200 by 200, centred in its column: ${JSON.stringify(short)}`,
            )
          }
        }
      } finally {
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      }
    },
  )

  // creator-analytics#649: a video that does not allow embedding shows, in the player box, the
  // not-embeddable text and the Watch on YouTube link, at 1280px and at 375px, and asks YouTube
  // for nothing. The walk's listener fails it on any content security policy
  // violation.
  await walk('state: a video that does not allow embedding, at 1280px and at 375px', async () => {
    try {
      for (const [width, metrics] of [
        ['1280px', viewport],
        ['375px', narrow],
      ] as const) {
        youtubeRequests.length = 0
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        await send('Page.navigate', {
          url: `${stub.origin}/app/videos/${encodeURIComponent(notEmbeddableVideo.id)}`,
        })
        await ready()
        await waitFor(
          `Boolean(document.querySelector('.video-player'))`,
          `At ${width} the video that does not allow embedding shows no player box`,
          50,
        )
        const shown = (await evaluate(`(() => {
          const box = document.querySelector('.video-player')
          box.scrollIntoView({ block: 'center' })
          const line = box.querySelector('.video-player-cannot-play p')
          const link = box.querySelector('.video-player-cannot-play a')
          const inBox = (element) => {
            if (!element) return false
            const rect = element.getBoundingClientRect()
            const outer = box.getBoundingClientRect()
            return rect.width > 0 && rect.height > 0 && rect.left >= outer.left - 0.5 &&
              rect.right <= outer.right + 0.5 && rect.right <= innerWidth + 0.5
          }
          return {
            line: line?.textContent ?? null,
            link: link?.textContent ?? null,
            href: link?.getAttribute('href') ?? null,
            inBox: inBox(line) && inBox(link),
            frame: Boolean(box.querySelector('iframe')),
          }
        })()`)) as {
          line: string | null
          link: string | null
          href: string | null
          inBox: boolean
          frame: boolean
        }
        const watchUrl = `https://www.youtube.com/watch?${new URLSearchParams({ v: notEmbeddableVideo.id })}`
        if (
          shown.line !== 'This video does not allow embedding.' ||
          shown.link !== 'Watch on YouTube' ||
          shown.href !== watchUrl ||
          !shown.inBox ||
          shown.frame
        ) {
          throw new Error(
            `At ${width} the player box of a video that does not allow embedding does not show the text and the link alone, inside it: ${JSON.stringify(shown)}`,
          )
        }
        if (youtubeRequests.length > 0) {
          throw new Error(
            `At ${width} a video that does not allow embedding asked YouTube for ${youtubeRequests.join(', ')}`,
          )
        }
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  // stillstats#718: with YouTube's player script blocked, as a content blocker does, the box of a
  // video's page and a Short's shows the not-loaded text and the link, inside it, and no frame, and
  // a real click on the audience retention plot shows its point and says nothing of the player.
  // Then, with the script let through and no reload, the next video's page loads the player.
  await walk("state: YouTube's player script blocked, then let through", async () => {
    let blocked = true
    listen(({ method, params }) => {
      if (method !== 'Fetch.requestPaused') return
      const { requestId, request } = params as { requestId: string; request: { url: string } }
      if (!request.url.endsWith(fakeYouTubeIframeApiPath)) return
      void (blocked
        ? send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
        : send('Fetch.continueRequest', { requestId }))
    })
    try {
      await send('Fetch.enable', { patterns: [{ urlPattern: `*${fakeYouTubeIframeApiPath}` }] })
      for (const [where, metrics, video] of [
        ['a Short at 375px', narrow, newestShort],
        ['1280px', viewport, newestLongVideo],
        ['1024px', { ...viewport, width: 1024 }, newestLongVideo],
        ['768px', { ...viewport, width: 768 }, newestLongVideo],
        ['375px', narrow, newestLongVideo],
      ] as const) {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        await goTo({ path: `/app/videos/${encodeURIComponent(video.id)}`, page: false })
        await waitFor(
          `Boolean(document.querySelector('.video-player-cannot-play'))`,
          `At ${where} the page says nothing of the blocked player`,
          50,
        )
        const shown = (await evaluate(`(() => {
          const box = document.querySelector('.video-player')
          box.scrollIntoView({ block: 'center' })
          const panel = box.querySelector('.video-player-cannot-play')
          const rect = panel.getBoundingClientRect()
          const outer = box.getBoundingClientRect()
          return {
            line: panel.querySelector('p')?.textContent ?? null,
            link: panel.querySelector('a')?.textContent ?? null,
            inBox: rect.top >= outer.top && rect.bottom <= outer.bottom && rect.left >= outer.left &&
              rect.right <= outer.right && panel.scrollWidth <= panel.clientWidth,
            frame: Boolean(box.querySelector('iframe')),
          }
        })()`)) as { line: string | null; link: string | null; inBox: boolean; frame: boolean }
        if (
          shown.line !==
            'The video player did not load. A content blocker or your connection may be stopping YouTube.' ||
          shown.link !== 'Watch on YouTube' ||
          !shown.inBox ||
          shown.frame
        ) {
          throw new Error(`At ${where} the blocked player's box shows ${JSON.stringify(shown)}`)
        }
      }
      const plot = await evaluate(`(() => {
        const plot = document.querySelector('.retention-pair [role="slider"]')
        plot.scrollIntoView({ block: 'center' })
        const { left, top, width, height } = plot.getBoundingClientRect()
        return { x: left + width / 3, y: top + height / 2 }
      })()`)
      const { x, y } = plot as { x: number; y: number }
      await pressAt(x, y)
      await delay(100)
      const spoken = String(
        await evaluate(
          `document.querySelector('.retention-pair [role="slider"]').parentElement.textContent`,
        ),
      )
      if (spoken.includes('Video player')) {
        throw new Error(`With the player blocked, a click on the plot says "${spoken}"`)
      }
      blocked = false
      await evaluate(
        `document.querySelector('a[aria-label^="Older video: "], a[aria-label^="Newer video: "]').click()`,
      )
      await waitFor(
        `Boolean(document.querySelector('.video-player iframe[data-fake-player]')) && !document.querySelector('.video-player-cannot-play')`,
        'With the script let through, the next video loaded no player',
        50,
      )
    } finally {
      await send('Fetch.disable')
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    }
  })

  // creator-analytics#684: only a video's screen loads YouTube's player (ADR 0020), so the channel
  // screen, with its video list, and the audience screen ask YouTube for nothing. The sample
  // channel has no video whose screen holds no player, so a video with no duration, no curve or
  // awaiting processing is video-player.test.ts's alone.
  await walk('state: the channel and audience screens ask YouTube for nothing', async () => {
    for (const path of ['/app/', '/app/audience']) {
      youtubeRequests.length = 0
      await send('Page.navigate', { url: `${stub.origin}${path}` })
      await ready()
      if (youtubeRequests.length > 0) {
        throw new Error(`${path} asked YouTube for ${youtubeRequests.join(', ')}`)
      }
    }
  })

  // creator-analytics#647: at 1280px, with the fake player loaded and playing at half the video's
  // duration, the playhead shows on both audience retention plots, its centre at half the plot's
  // width. The fake reports playing through its frame's handle (fake-youtube-iframe-api.js), as
  // YouTube's player does once its own play button is pressed. Each plot is found by its role and
  // name; the line inside it, which is aria-hidden and has neither, by its class.
  await walk('state: the playhead on both retention plots while the player plays', async () => {
    const frameTitle = `Video player: ${newestLongVideo.title}`
    const frameExpression = `[...document.querySelectorAll('iframe')].find((each) => each.title === ${JSON.stringify(frameTitle)})`
    await send('Page.navigate', {
      url: `${stub.origin}/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
    })
    await ready()
    await loadedFrame(frameTitle, `The screen loaded no fake player named "${frameTitle}"`)
    const sliders = await retentionSliders()
    const placed = async () => {
      const places: ({ centre: number; half: number } | null)[] = []
      for (const slider of sliders) {
        places.push(
          (await on(
            slider,
            `function () {
            const line = this.querySelector('.retention-playhead')
            if (!line) return null
            const plot = this.getBoundingClientRect()
            const { left, width } = line.getBoundingClientRect()
            return { centre: left + width / 2, half: plot.left + plot.width / 2 }
          }`,
          )) as { centre: number; half: number } | null,
        )
      }
      return places
    }
    const before = await placed()
    if (before.some((place) => place !== null)) {
      throw new Error(`A playhead shows before the player plays: ${JSON.stringify(before)}`)
    }
    await evaluate(
      `${frameExpression}.stillstatsFakePlayer.play(${newestLongVideo.durationSeconds / 2})`,
    )
    let places = await placed()
    for (
      let attempt = 0;
      attempt < 30 &&
      !places.every((place) => place !== null && Math.abs(place.centre - place.half) <= 1);
      attempt++
    ) {
      await delay(100)
      places = await placed()
    }
    if (
      sliders.length !== 2 ||
      !places.every((place) => place !== null && Math.abs(place.centre - place.half) <= 1)
    ) {
      throw new Error(
        `Playing at half the video, the playheads are not at half of both plots: ${JSON.stringify(places)}`,
      )
    }
    // stillstats#717: paused, a real click on the plot moves the playheads to the time it asked
    // for, though the fake reports no state change.
    await evaluate(`${frameExpression}.stillstatsFakePlayer.pause()`)
    const share = (await clickMovesPlayer(frameTitle)) / newestLongVideo.durationSeconds
    await delay(100)
    const moved = await Promise.all(
      sliders.map((slider) =>
        on(
          slider,
          `function (share) {
            const line = this.querySelector('.retention-playhead')?.getBoundingClientRect()
            const plot = this.getBoundingClientRect()
            return line ? line.left + line.width / 2 - (plot.left + plot.width * share) : null
          }`,
          share,
        ),
      ),
    )
    if (!moved.every((off) => typeof off === 'number' && Math.abs(off) <= 1)) {
      throw new Error(
        `A click on the paused player's plot left the playheads ${JSON.stringify(moved)}px off its time`,
      )
    }
  })

  // creator-analytics#351: a line between every pair of columns of the numbers table and the video
  // list, in the line token, in light and dark mode, with the revenue sources hidden and shown, and
  // the video list's fixed column keeping its line as the list scrolls sideways on a 375px screen.
  // web.test.ts reads the rules as written; here Chrome resolves which rule wins each cell.
  await walk('state: a line between every column in light and dark mode', async () => {
    try {
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      const colours: string[] = []
      for (const mode of ['light', 'dark']) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: mode }],
        })
        const line = await lineColour()
        colours.push(line)
        const tables = {
          'numbers table': await tableNamed('Numbers by day'),
          'video list': await tableNamed('Videos, page '),
        }
        const headingRows = async (rows: number) => {
          for (const table of Object.values(tables)) {
            if ((await on(table, 'function () { return this.tHead.rows.length }')) !== rows) {
              return false
            }
          }
          return true
        }
        for (const sources of ['hidden', 'shown']) {
          if (sources === 'shown') {
            await click(await control('button', 'Show revenue sources'))
            for (let attempt = 0; attempt < 30 && !(await headingRows(2)); attempt++) {
              await delay(100)
            }
            if (!(await headingRows(2))) {
              throw new Error(`In ${mode} mode the revenue sources did not show in both tables`)
            }
          }
          for (const [name, table] of Object.entries(tables)) {
            const wrong = await wrongColumnLines(table, line)
            if (wrong.length > 0) {
              const more = wrong.length > 5 ? ` and ${wrong.length - 5} more cells` : ''
              throw new Error(
                `In ${mode} mode, sources ${sources}, the ${name}'s column lines are wrong at: ${wrong.slice(0, 5).join('; ')}${more}`,
              )
            }
          }
        }
        await click(await control('button', 'Hide revenue sources'))
        for (let attempt = 0; attempt < 30 && !(await headingRows(1)); attempt++) {
          await delay(100)
        }
        if (!(await headingRows(1))) {
          throw new Error(`In ${mode} mode the revenue sources did not hide`)
        }

        await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
        await ready()
        const lost = await fixedColumnLineLost(await tableNamed('Videos, page '), line)
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        if (lost.length > 0) {
          throw new Error(`In ${mode} mode at 375px, scrolled sideways: ${lost.join('; ')}`)
        }
      }
      if (colours[0] === colours[1]) {
        throw new Error(`The line token is ${colours[0]} in both modes, so dark mode did not take`)
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: 'light' }],
      })
    }
  })

  // creator-analytics#691: the theme. With the browser's copy of Dark on a light system, and of
  // Light on a dark system, the server holding the same theme, the first frame already draws the
  // chosen tokens: a probe installed before the page's scripts reads the root's `--bg` and
  // `data-theme` in the first animation frame, while the Fetch domain holds the preferences read, so
  // only the head script can have set them. On Settings, a real press on Dark, then on Light, in the
  // "Theme" group changes the root's `--bg` at once, and a reload keeps it; "Reset preferences",
  // its confirmation accepted, leaves no attribute, and the tokens follow the system again; and
  // with the copy Dark on a light system, the site's `/` still draws its light `--bg`. It ends with
  // no copy, the system light, and the stub's preferences as they were before it, so later steps
  // draw System.
  let pausedPreferencesRead: string | null = null
  let acceptDialogs = false
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') pausedPreferencesRead = String(params.requestId)
    if (method === 'Page.javascriptDialogOpening' && acceptDialogs) {
      void send('Page.handleJavaScriptDialog', { accept: true })
    }
  })
  // The theme steps' helpers (creator-analytics#691, #692): the root's attribute and `--bg`, the
  // system's emulated scheme, the stub's preferences, and the browser's copy.
  const rootTheme = `(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
  }))()`
  type RootTheme = { theme: string | null; bg: string }
  const systemIs = (mode: 'light' | 'dark') =>
    send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: mode }],
    })
  const preferencesCall = (method: string, body?: object) =>
    evaluate(`fetch('/api/me/preferences', {
      method: ${JSON.stringify(method)},
      headers: { 'content-type': 'application/json' },
      ${body ? `body: ${JSON.stringify(JSON.stringify(body))},` : ''}
    }).then((response) => response.json())`)
  const setCopy = (theme: string | null) =>
    evaluate(
      theme === null
        ? `localStorage.removeItem(${JSON.stringify(themeCopyKey)})`
        : `localStorage.setItem(${JSON.stringify(themeCopyKey)}, ${JSON.stringify(theme)})`,
    )
  /** The root's theme once it reads `bg`, within about three seconds, or the last one read. */
  async function rootThemeOnceDrawn(bg: string): Promise<RootTheme> {
    let drawn = (await evaluate(rootTheme)) as RootTheme
    for (let attempt = 0; attempt < 30 && drawn.bg !== bg; attempt++) {
      await delay(100)
      drawn = (await evaluate(rootTheme)) as RootTheme
    }
    return drawn
  }
  /**
   * The `--bg` each system draws with no attribute, the light and the dark one, read with no copy
   * and System saved, on the page as reloaded. It leaves the system dark.
   */
  async function bgOfEachSystem(): Promise<{ light: string; dark: string }> {
    await setCopy(null)
    await preferencesCall('PUT', { theme: 'system' })
    await send('Page.reload')
    await ready()
    await systemIs('light')
    const lightBg = ((await evaluate(rootTheme)) as RootTheme).bg
    await systemIs('dark')
    const darkBg = ((await evaluate(rootTheme)) as RootTheme).bg
    if (lightBg === '' || lightBg === darkBg) {
      throw new Error(`The light system draws --bg ${lightBg} and the dark ${darkBg}`)
    }
    return { light: lightBg, dark: darkBg }
  }
  /** Puts the system light, the copy empty and the stub's preferences back to `saved`. */
  async function themeBackTo(saved: object): Promise<void> {
    await systemIs('light')
    await send('Page.navigate', { url: `${stub.origin}/app/` })
    await ready()
    await setCopy(null)
    await preferencesCall('DELETE')
    if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
    await send('Page.reload')
    await ready()
  }

  await walk('state: the theme from the first frame, in Settings and after a reset', async () => {
    await send('Page.navigate', { url: `${stub.origin}/app/` })
    await ready()
    const saved = (await preferencesCall('GET')) as object
    let probe: string | null = null
    try {
      const bgOf = await bgOfEachSystem()

      ;({ identifier: probe } = (await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `requestAnimationFrame(() => { window.__firstFrame = ${rootTheme} })`,
      })) as { identifier: string })
      for (const [system, chosen] of [
        ['light', 'dark'],
        ['dark', 'light'],
      ] as const) {
        await setCopy(chosen)
        await preferencesCall('PUT', { theme: chosen })
        await systemIs(system)
        pausedPreferencesRead = null
        await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/me/preferences' }] })
        try {
          await send('Page.navigate', { url: `${stub.origin}/app/` })
          for (let attempt = 0; attempt < 100 && pausedPreferencesRead === null; attempt++) {
            await delay(50)
          }
          if (pausedPreferencesRead === null) throw new Error('The preferences read was never held')
          await waitFor('window.__firstFrame !== undefined', 'No first frame drew', 50)
          const first = (await evaluate('window.__firstFrame')) as RootTheme
          if (first.theme !== chosen || first.bg !== bgOf[chosen]) {
            throw new Error(
              `With ${chosen} stored on a ${system} system the first frame drew ${JSON.stringify(first)}, not data-theme ${chosen} and --bg ${bgOf[chosen]}`,
            )
          }
          await send('Fetch.continueRequest', { requestId: pausedPreferencesRead })
        } finally {
          await send('Fetch.disable')
        }
        await ready()
        const landed = (await evaluate(rootTheme)) as RootTheme
        if (landed.theme !== chosen || landed.bg !== bgOf[chosen]) {
          throw new Error(
            `With ${chosen} saved, the read landing left ${JSON.stringify(landed)} on a ${system} system`,
          )
        }
      }
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: probe })
      probe = null

      // A real press in Settings applies at once, and a reload keeps it.
      await systemIs('light')
      await send('Page.navigate', { url: `${stub.origin}/app/settings` })
      await ready()
      for (const chosen of ['dark', 'light'] as const) {
        const name = chosen === 'dark' ? 'Dark' : 'Light'
        const { x, y } = await centreOf(await control('radio', name))
        await pressAt(x, y)
        const pressed = await rootThemeOnceDrawn(bgOf[chosen])
        if (pressed.theme !== chosen || pressed.bg !== bgOf[chosen]) {
          throw new Error(`A press on ${name} drew ${JSON.stringify(pressed)}`)
        }
        await send('Page.reload')
        await ready()
        const reloaded = (await evaluate(rootTheme)) as RootTheme
        if (reloaded.theme !== chosen || reloaded.bg !== bgOf[chosen]) {
          throw new Error(`After a press on ${name} a reload drew ${JSON.stringify(reloaded)}`)
        }
      }

      // A reset goes back to the system: no attribute, and the tokens follow it.
      await systemIs('dark')
      acceptDialogs = true
      try {
        // Below the fold at 800px tall, so it is scrolled to before the press.
        const reset = await control('button', 'Reset preferences')
        await on(reset, `function () { this.scrollIntoView({ block: 'center' }) }`)
        const { x, y } = await centreOf(reset)
        await pressAt(x, y)
        await waitFor(
          `document.documentElement.getAttribute('data-theme') === null`,
          'The theme attribute stayed after "Reset preferences"',
          30,
        )
      } finally {
        acceptDialogs = false
      }
      for (const system of ['dark', 'light'] as const) {
        await systemIs(system)
        const after = (await evaluate(rootTheme)) as RootTheme
        if (after.theme !== null || after.bg !== bgOf[system]) {
          throw new Error(`After a reset, a ${system} system draws ${JSON.stringify(after)}`)
        }
      }
      if ((await evaluate(`localStorage.getItem(${JSON.stringify(themeCopyKey)})`)) !== null) {
        throw new Error('The copy stayed after "Reset preferences"')
      }

      // The site follows the system, whatever the app's copy says.
      await setCopy('dark')
      await systemIs('light')
      await send('Page.navigate', { url: `${stub.origin}/` })
      await waitFor(pageReadyCheck('/'), 'The site did not finish loading')
      const site = (await evaluate(rootTheme)) as RootTheme
      if (site.theme !== null || site.bg !== bgOf.light) {
        throw new Error(
          `With the copy Dark on a light system the site draws ${JSON.stringify(site)}`,
        )
      }
    } finally {
      if (probe !== null)
        await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: probe })
      await themeBackTo(saved)
    }
  })

  // creator-analytics#692: the theme from the account menu, at 1280px with the sidebar's column,
  // with no copy, System saved and a light system. With focus on Settings, from a real ArrowDown
  // on the focused account row, real ArrowDowns reach the menu's items in order on Chrome's
  // accessibility tree, the Theme items among them, past the group labels and the separators. A
  // real press on the account row opens the menu, and a real press on its "Dark" radio item sets
  // `data-theme="dark"` and the dark `--bg` at once, and checks it; a real press on the menu's
  // Settings item then opens Settings, whose "Theme" radio "Dark" is checked. It ends as the step
  // above does, so later steps draw System.
  await walk('state: the theme from the account menu', async () => {
    await send('Page.navigate', { url: `${stub.origin}/app/` })
    await ready()
    const saved = (await preferencesCall('GET')) as object
    try {
      const bgOf = await bgOfEachSystem()
      await systemIs('light')
      const before = (await evaluate(rootTheme)) as RootTheme
      if (before.theme !== null || before.bg !== bgOf.light) {
        throw new Error(
          `With System saved on a light system the page drew ${JSON.stringify(before)}`,
        )
      }

      // The arrow keys, in order. Base UI's own focus moves; this reads where Chrome says it is.
      // The menu's words, restated from apps/web/src/settings.ts (`themeOptions`) and
      // account-menu.ts: both pull in the app's modules, which the walk's tsconfig does not
      // compile. The version is the stub's.
      const { version } = (await evaluate(
        `fetch('/api/client-settings').then((response) => response.json())`,
      )) as { version: string | null }
      const expected = [
        `menuitem ${settingsName}`,
        ...['Light', 'Dark', 'System'].map((label) => `menuitemradio ${label}`),
        'menuitem Mid-Roll Manager (opens in a new tab)',
        'menuitem Sign out',
        ...(version ? [`menuitem Version ${version}`] : []),
      ]
      await on(await control('button', accountRow), 'function () { this.focus() }')
      await pressKey('ArrowDown', 40)
      await waitFor(
        `document.activeElement?.getAttribute('role') === 'menuitem' && document.activeElement.textContent.trim() === ${JSON.stringify(settingsName)}`,
        'ArrowDown on the account row did not open the account menu with focus on Settings',
        30,
      )
      const reached = [await focusedRoleAndName()]
      for (let step = 1; step < expected.length; step++) {
        await pressKey('ArrowDown', 40)
        // Base UI moves focus after the key; the item reached is the first that differs.
        let next = await focusedRoleAndName()
        for (let attempt = 0; attempt < 30 && next === reached.at(-1); attempt++) {
          await delay(100)
          next = await focusedRoleAndName()
        }
        reached.push(next)
      }
      if (reached.join(' | ') !== expected.join(' | ')) {
        throw new Error(
          `The arrow keys reached ${reached.join(', ')}, not ${expected.join(', ')}, in the account menu`,
        )
      }
      await pressKey('Escape', 27)
      await waitFor(menuClosed, 'The account menu did not close on Escape', 30)

      // A real press on Dark changes the page at once, behind the menu, which stays open.
      const row = await control('button', accountRow)
      const rowAt = await centreOf(row)
      await pressAt(rowAt.x, rowAt.y)
      await waitFor(menuOpen, 'The account menu did not open on a press of the account row', 30)
      await control('group', 'Theme')
      const dark = await control('menuitemradio', 'Dark')
      const darkAt = await centreOf(dark)
      await pressAt(darkAt.x, darkAt.y)
      const pressed = await rootThemeOnceDrawn(bgOf.dark)
      if (pressed.theme !== 'dark' || pressed.bg !== bgOf.dark) {
        throw new Error(`A press on Dark in the account menu drew ${JSON.stringify(pressed)}`)
      }
      await waitFor(
        `document.querySelector('[role="menu"] [role="menuitemradio"][aria-checked="true"]')?.textContent.trim() === 'Dark'`,
        'Dark is not the checked item in the account menu after a press on it',
        30,
      )

      // Settings, opened from the menu, shows the same choice.
      const settings = await control('menuitem', settingsName)
      const settingsAt = await centreOf(settings)
      await pressAt(settingsAt.x, settingsAt.y)
      await waitFor(
        `location.pathname === '/app/settings'`,
        "The menu's Settings item did not open Settings",
        30,
      )
      await ready()
      const checked = await on(
        await control('radio', 'Dark'),
        `function () { return this.getAttribute('aria-checked') }`,
      )
      if (checked !== 'true') {
        throw new Error('Settings does not check Dark after Dark was chosen in the account menu')
      }
    } finally {
      await themeBackTo(saved)
    }
  })

  // creator-analytics#281: the channel summary's upload marker row in each mode, light and dark, at
  // 1280px and 375px. On the list's route it finds the row by its role and name on Chrome's tree,
  // right under the charts' axis (the element before it), with the sample uploads of the last 28
  // days as its links, the row and each marker inside the window once scrolled to its middle. A
  // real Right arrow from the first marker moves focus to the second, which shows its tooltip with
  // its text alternative. A violation in a mode carries that mode's step name. Every sample upload
  // publishes on a day of its own, so the second marker is a single upload with its tooltip; should
  // a sample day ever yield a tile there, which has no tooltip of its own (its card opens on hover,
  // creator-analytics#763), the tooltip check fails. app-*.test.ts opens a tile's card. Every plot
  // draws its upload day lines inside its box; with engaged views and RPM chosen in the address,
  // the aria-hidden row under the first plot sits between it and the second chart's heading with as
  // many markers, and the second chart keeps its 6rem plot; with engaged views alone there is one
  // row, under the axis and inside the window (stillstats#297). Every marker in both rows frames
  // itself in the axis's ink (creator-analytics#763).
  const uploadMarkersIn = `[...this.querySelectorAll('a, button')]`
  try {
    for (const mode of walkModes) {
      const suffix = `${mode.colorScheme === 'dark' ? ' in dark mode' : ''}${mode.phone ? ' at a phone width' : ''}`
      await walk(`state: upload markers${suffix}`, async () => {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
        })
        await send('Emulation.setDeviceMetricsOverride', {
          ...(mode.phone ? narrow : viewport),
          mobile: false,
        })
        await send('Page.navigate', { url: `${stub.origin}/app/?card=engagedViews,rpm` })
        await ready()
        const where = `${mode.colorScheme} mode at ${mode.phone ? '375px' : '1280px'}`
        const row = await controlOnceShown('group', 'Uploads')
        const placed = (await on(
          row,
          `function () {
            this.scrollIntoView({ block: 'center' })
            const axis = this.previousElementSibling
            const box = this.getBoundingClientRect()
            const inside = (each) =>
              each.width > 0 && each.height > 0 && each.left >= 0 && each.right <= innerWidth &&
              each.top >= 0 && each.bottom <= innerHeight
            const markers = ${uploadMarkersIn}
            return {
              count: markers.length,
              underAxis: !!axis && axis.getAttribute('aria-hidden') === 'true' &&
                box.top >= axis.getBoundingClientRect().bottom - 0.5,
              rowInside: inside(box),
              outside: markers
                .filter((marker) => !inside(marker.getBoundingClientRect()))
                .map((marker) => marker.getAttribute('aria-label')),
            }
          }`,
        )) as { count: number; underAxis: boolean; rowInside: boolean; outside: string[] }
        if (placed.count < 2) {
          throw new Error(`In ${where} the upload marker row holds ${placed.count} markers`)
        }
        if (!placed.underAxis) {
          throw new Error(`In ${where} the upload marker row is not right under the charts' axis`)
        }
        if (!placed.rowInside) {
          throw new Error(`In ${where} the upload marker row is not inside the window`)
        }
        if (placed.outside.length > 0) {
          throw new Error(
            `In ${where} these upload markers sit outside the window: ${placed.outside.join(', ')}`,
          )
        }
        // creator-analytics#763: every marker's frame in the axis's ink, in both rows; each plot's
        // upload day lines, inside its box; and the pointer-only row under the first plot, holding
        // as many markers as the row under the axis, above the second chart, which keeps its 6rem
        // plot.
        const drawn = (await on(
          row,
          `function () {
            const section = this.closest('section.metric-charts')
            const plots = [...section.querySelectorAll('.chart-plot')]
            const charts = [...section.querySelectorAll('.metric-chart')]
            const rows = [...section.querySelectorAll('.upload-markers')]
            const mirror = section.querySelector('.upload-markers-mirror')
            const within = (inner, outer) =>
              inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 &&
              inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5
            const firstChart = charts[0]?.querySelector('.chart')?.getBoundingClientRect()
            const secondChart = charts[1]
            const secondHeading = secondChart?.querySelector('h2')?.getBoundingClientRect()
            const mirrorBox = mirror?.getBoundingClientRect()
            const ink = getComputedStyle(section.querySelector('.metric-charts-axis')).color
            return {
              offInk: [...section.querySelectorAll('.upload-marker')]
                .filter((marker) => !marker.matches(':hover') && getComputedStyle(marker).borderTopColor !== ink)
                .map((marker) => marker.getAttribute('aria-label')),
              plots: plots.length,
              unlined: plots
                .map((plot, index) => ({ plot, index }))
                .filter(({ plot }) => plot.querySelectorAll('.upload-day-line').length === 0)
                .map(({ index }) => index),
              linesOutside: plots.flatMap((plot, index) =>
                [...plot.querySelectorAll('.upload-day-line')]
                  .filter((line) => !within(line.getBoundingClientRect(), plot.getBoundingClientRect()))
                  .map(() => index),
              ),
              rows: rows.length,
              mirror: mirror
                ? {
                    hidden: mirror.getAttribute('aria-hidden') === 'true',
                    markers: mirror.querySelectorAll('.upload-marker').length,
                    shown: mirrorBox.width > 0 && mirrorBox.height > 0,
                    underFirstPlot: !!firstChart && mirrorBox.top >= firstChart.bottom - 0.5,
                    aboveSecondHeading: !!secondHeading && mirrorBox.bottom <= secondHeading.top + 0.5,
                  }
                : null,
              secondPlotHeight: secondChart?.querySelector('.cursor-plot')?.getBoundingClientRect().height ?? null,
              rem: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
            }
          }`,
        )) as {
          offInk: (string | null)[]
          plots: number
          unlined: number[]
          linesOutside: number[]
          rows: number
          mirror: {
            hidden: boolean
            markers: number
            shown: boolean
            underFirstPlot: boolean
            aboveSecondHeading: boolean
          } | null
          secondPlotHeight: number | null
          rem: number
        }
        if (drawn.offInk.length > 0) {
          throw new Error(
            `In ${where} these upload markers draw their frame in another ink than the axis's: ${drawn.offInk.join(', ')}`,
          )
        }
        if (drawn.plots === 0 || drawn.unlined.length > 0) {
          throw new Error(
            `In ${where} these of the ${drawn.plots} plots draw no upload day line: ${drawn.unlined.join(', ')}`,
          )
        }
        if (drawn.linesOutside.length > 0) {
          throw new Error(
            `In ${where} an upload day line sits outside its plot, on plots ${drawn.linesOutside.join(', ')}`,
          )
        }
        const { mirror } = drawn
        if (drawn.rows !== 2 || !mirror) {
          throw new Error(`In ${where} the charts show ${drawn.rows} upload marker rows, not two`)
        }
        if (!mirror.hidden || !mirror.shown) {
          throw new Error(`In ${where} the row under the first plot is not shown and aria-hidden`)
        }
        if (mirror.markers !== placed.count) {
          throw new Error(
            `In ${where} the row under the first plot holds ${mirror.markers} markers, the row under the axis ${placed.count}`,
          )
        }
        if (!mirror.underFirstPlot || !mirror.aboveSecondHeading) {
          throw new Error(
            `In ${where} the row under the first plot is not between it and the second chart's heading`,
          )
        }
        if (
          drawn.secondPlotHeight === null ||
          Math.abs(drawn.secondPlotHeight - 6 * drawn.rem) > 0.5
        ) {
          throw new Error(
            `In ${where} the second plot is ${drawn.secondPlotHeight}px tall, not 6rem`,
          )
        }
        await on(row, `function () { ${uploadMarkersIn}[0].focus() }`)
        await pressKey('ArrowRight', 39)
        const second = (await on(
          row,
          `function () {
            const second = ${uploadMarkersIn}[1]
            return second === document.activeElement ? second.getAttribute('aria-label') : null
          }`,
        )) as string | null
        if (second === null) {
          throw new Error(`In ${where} the Right arrow did not move focus to the second marker`)
        }
        if (!(await tooltipShown(second))) {
          throw new Error(
            `In ${where} the focused upload marker shows no tooltip reading "${second}"`,
          )
        }

        await send('Page.navigate', { url: `${stub.origin}/app/?card=engagedViews` })
        await ready()
        const alone = (await on(
          await controlOnceShown('group', 'Uploads'),
          `function () {
            this.scrollIntoView({ block: 'center' })
            const section = this.closest('section.metric-charts')
            const axis = this.previousElementSibling
            const box = this.getBoundingClientRect()
            return {
              rows: section.querySelectorAll('.upload-markers').length,
              mirror: section.querySelector('.upload-markers-mirror') !== null,
              underAxis: !!axis && axis.getAttribute('aria-hidden') === 'true' &&
                box.top >= axis.getBoundingClientRect().bottom - 0.5,
              rowInside: box.width > 0 && box.height > 0 && box.left >= 0 &&
                box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
            }
          }`,
        )) as { rows: number; mirror: boolean; underAxis: boolean; rowInside: boolean }
        if (alone.rows !== 1 || alone.mirror) {
          throw new Error(
            `In ${where} the engaged views chart alone shows ${alone.rows} upload marker rows, not one`,
          )
        }
        if (!alone.underAxis || !alone.rowInside) {
          throw new Error(
            `In ${where} the engaged views chart's lone upload marker row is not right under its axis and inside the window`,
          )
        }
      })
    }
  } finally {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }],
    })
  }

  // creator-analytics#283: the upload marker row in the lifetime window at 375px, light and dark.
  // The sample channel's lifetime runs over two years with an upload every few days, so at a phone
  // width markers on nearby days would overlap and join into tiles. Every sample upload publishes
  // on a day of its own, so any tile here is a join of nearby days. Once the row is scrolled to its
  // middle, at least one marker is a tile named "N uploads", no two markers' boxes overlap, and
  // every marker sits inside the window. app-*.test.ts opens a joined tile's card.
  try {
    for (const mode of walkModes.filter(({ phone }) => phone)) {
      const suffix = `${mode.colorScheme === 'dark' ? ' in dark mode' : ''} at a phone width`
      await walk(`state: joined upload markers in a long window${suffix}`, async () => {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
        })
        await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
        await send('Page.navigate', { url: `${stub.origin}/app/?window=lifetime` })
        await ready()
        const where = `${mode.colorScheme} mode at 375px in the lifetime window`
        const row = await controlOnceShown('group', 'Uploads')
        const placed = (await on(
          row,
          `function () {
            this.scrollIntoView({ block: 'center' })
            const inside = (each) =>
              each.width > 0 && each.height > 0 && each.left >= 0 && each.right <= innerWidth &&
              each.top >= 0 && each.bottom <= innerHeight
            const markers = ${uploadMarkersIn}
            const boxes = markers
              .map((marker) => ({ name: marker.getAttribute('aria-label'), box: marker.getBoundingClientRect() }))
              .toSorted((a, b) => a.box.left - b.box.left)
            return {
              count: markers.length,
              tiles: boxes
                .map(({ name }) => name)
                .filter((name) => /^\\d+ uploads$/.test(name ?? '')),
              overlapping: boxes
                .slice(1)
                .map((next, index) => ({ before: boxes[index], next }))
                .filter(({ before, next }) => next.box.left < before.box.right - 0.5)
                .map(({ before, next }) => \`\${before.name} and \${next.name}\`),
              outside: boxes.filter(({ box }) => !inside(box)).map(({ name }) => name),
            }
          }`,
        )) as { count: number; tiles: string[]; overlapping: string[]; outside: string[] }
        if (placed.tiles.length === 0) {
          throw new Error(
            `In ${where} none of the ${placed.count} upload markers is a tile of joined markers`,
          )
        }
        if (placed.overlapping.length > 0) {
          throw new Error(
            `In ${where} these upload markers overlap: ${placed.overlapping.join('; ')}`,
          )
        }
        if (placed.outside.length > 0) {
          throw new Error(
            `In ${where} these upload markers sit outside the window: ${placed.outside.join(', ')}`,
          )
        }
      })
    }
  } finally {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }],
    })
  }

  // stillstats#123: the channel summary's "Get more views", a short card of its own under the main
  // cards, its text on one line, less than half as tall as the tallest main card, as each card is
  // as tall as its type's lines (stillstats#257), and the whole of it the
  // link; and a lone card, the revenue card in Revenue only on the summary and on a video's detail
  // screen, as wide as a card in a row of three at 1280px and as wide as the row at 375px. The
  // widths are read against the summary's grid (stillstats#127), or a video's `.cards` row, and its
  // column gap, so they hold whatever width the sidebar leaves the screen: a card 4 of the grid's 12
  // columns wide is as wide as one of three in a row with the same gap. At 375px the grid is one
  // column, so each of its cards is as wide as the grid, at its left, in the layout's order, each
  // below the one before it.
  type SummaryCardBox = { top: number; bottom: number; width: number; height: number }
  const px = (value: number) => `${Math.round(value)}px`
  /** The summary grid's or a video's cards row's width and column gap, and its cards' boxes. */
  async function cardRowOf(): Promise<{ row: number; gap: number; cards: SummaryCardBox[] }> {
    return (await evaluate(`(() => {
      const row = document.querySelector('.summary-grid, .cards')
      return {
        row: row?.getBoundingClientRect().width ?? 0,
        gap: row ? parseFloat(getComputedStyle(row).columnGap) : 0,
        cards: [...(row?.querySelectorAll('.card') ?? [])].map((card) => {
          const { top, bottom, width, height } = card.getBoundingClientRect()
          return { top, bottom, width, height }
        }),
      }
    })()`)) as { row: number; gap: number; cards: SummaryCardBox[] }
  }
  /** The width of one card in a row of three at 1280px, or of the whole row at 375px. */
  const oneCardOf = ({ row, gap }: { row: number; gap: number }, phone: boolean) =>
    phone ? row : (row - 2 * gap) / 3
  /** How a lone card breaks its width, as one line, or nothing when the row holds more cards. */
  async function loneCardProblems(phone: boolean): Promise<string[]> {
    const row = await cardRowOf()
    const [lone, ...rest] = row.cards
    const oneCard = oneCardOf(row, phone)
    return lone && rest.length === 0 && Math.abs(lone.width - oneCard) > 1
      ? [`the lone card is ${px(lone.width)} wide in a ${px(row.row)} row, not ${px(oneCard)}`]
      : []
  }
  /** How the summary's short card breaks its rules, as one line each. */
  async function shortCardProblems(phone: boolean): Promise<string[]> {
    const read = (await evaluate(`(() => {
      const shortCards = [...document.querySelectorAll('a.short-card')]
      const link = shortCards[0]
      link?.scrollIntoView({ block: 'center' })
      const box = link?.getBoundingClientRect()
      const points = box
        ? [
            [box.left + 4, box.top + box.height / 2],
            [box.right - 4, box.top + box.height / 2],
            [box.left + box.width / 2, box.top + 4],
            [box.left + box.width / 2, box.bottom - 4],
          ]
        : []
      const text = document.createRange()
      if (link?.firstChild) text.selectNodeContents(link.firstChild)
      return {
        shortCards: shortCards.length,
        inCard: link?.closest('.card, dl') != null,
        onGrid: link?.parentElement?.dataset.cardType === 'getMoreViews' && link.parentElement.parentElement?.matches('.summary-grid'),
        shortCard: box ? { top: box.top, bottom: box.bottom, width: box.width, height: box.height } : null,
        lines: text.getClientRects().length,
        missed: points.filter(([x, y]) => document.elementFromPoint(x, y)?.closest('a') !== link).length,
      }
    })()`)) as {
      shortCards: number
      inCard: boolean
      onGrid: boolean
      shortCard: SummaryCardBox | null
      lines: number
      missed: number
    }
    const { shortCard } = read
    if (read.shortCards !== 1 || !shortCard) return [`${read.shortCards} short cards show`]
    // Read after the scroll above, so the cards' boxes and the short card's share one scroll.
    const row = await cardRowOf()
    const oneCard = oneCardOf(row, phone)
    const problems: string[] = []
    if (read.inCard) problems.push('the short card sits inside a card')
    if (!read.onGrid) problems.push("the short card is not a card of the summary's grid")
    const cardsBottom = Math.max(...row.cards.map(({ bottom }) => bottom))
    if (shortCard.top < cardsBottom) {
      problems.push(
        `the short card's top, ${px(shortCard.top)}, is above the cards' bottom, ${px(cardsBottom)}`,
      )
    }
    if (read.lines !== 1) problems.push(`the short card's text takes ${read.lines} lines`)
    const mainCard = Math.max(...row.cards.map(({ height }) => height))
    if (shortCard.height >= mainCard / 2) {
      problems.push(
        `the short card is ${px(shortCard.height)} tall, beside a ${px(mainCard)} main card`,
      )
    }
    if (Math.abs(shortCard.width - oneCard) > 1) {
      problems.push(`the short card is ${px(shortCard.width)} wide, not ${px(oneCard)}`)
    }
    if (read.missed > 0) {
      problems.push(`${read.missed} of 4 points inside the short card miss its link`)
    }
    return problems
  }
  /**
   * How the summary grid's children break the layout's order, `types`, at any width, and at 375px
   * the one column, as one line each: each child as wide as the grid and at its left, and each one's
   * top below the one before it. The notes' row, which carries no card type, is among them.
   */
  async function gridOrderProblems(types: string[], phone: boolean): Promise<string[]> {
    const read = (await evaluate(`(() => {
      const grid = document.querySelector('.summary-grid')
      if (!grid) return null
      const box = grid.getBoundingClientRect()
      return {
        left: box.left,
        width: box.width,
        children: [...grid.children]
          .map((child) => ({ type: child.dataset.cardType ?? null, box: child.getBoundingClientRect() }))
          .filter(({ box }) => box.height > 0)
          .map(({ type, box }) => ({ type, left: box.left, top: box.top, bottom: box.bottom, width: box.width })),
      }
    })()`)) as {
      left: number
      width: number
      children: { type: string | null; left: number; top: number; bottom: number; width: number }[]
    } | null
    if (!read) return ['no summary grid shows']
    const problems: string[] = []
    const shown = read.children.flatMap(({ type }) => (type === null ? [] : [type]))
    if (JSON.stringify(shown) !== JSON.stringify(types)) {
      problems.push(`the grid's cards are ${JSON.stringify(shown)}, not ${JSON.stringify(types)}`)
    }
    if (!phone) return problems
    read.children.forEach(({ type, left, top, width }, index) => {
      const name = type ?? 'the notes'
      if (Math.abs(width - read.width) > 1 || Math.abs(left - read.left) > 1) {
        problems.push(
          `${name} is ${px(width)} wide from ${px(left)}, not the grid's ${px(read.width)} from ${px(read.left)}`,
        )
      }
      const before = read.children[index - 1]
      if (before && top < before.bottom - 0.5) {
        problems.push(`${name}'s top, ${px(top)}, is not below ${before.type ?? 'the notes'}`)
      }
    })
    return problems
  }
  /** How the summary's cards and its short card break their rules, as one line each. */
  async function summaryCardsProblems(types: string[], phone: boolean): Promise<string[]> {
    return [
      ...(await shortCardProblems(phone)),
      ...(await loneCardProblems(phone)),
      ...(await gridOrderProblems(types, phone)),
    ]
  }
  /** The sample channel's cards on the summary in each built-in layout, in its order. */
  const everythingCards = [
    'engagedViews',
    'watchTime',
    'revenue',
    'views',
    'subscribersGained',
    'averageViewDuration',
    'averageViewPercentage',
    'impressions',
    'ctr',
    'subscribers',
    'getMoreViews',
    'charts',
    'numbersTable',
  ]
  const revenueOnlyCards = ['revenue', 'getMoreViews', 'charts', 'numbersTable']
  // The DevTools Fetch domain holds the summary's reads, so its short card's place stays on the
  // screen to be measured; the short card then lands as wide and as tall as its place, as far under
  // the card above it, so nothing under it moves for the short card (creator-analytics#509). Its top
  // on the page is not compared, only its distance under the card above it, though the placeholder
  // now holds every card's place, the history cards' too (stillstats#133).
  const heldSummaryReads: string[] = []
  // The preference saves the change switch step holds (stillstats#279): a held PUT to
  // /api/me/preferences goes here, and every other held request to `heldSummaryReads`.
  const heldPreferenceSaves: string[] = []
  listen(({ method, params }) => {
    if (method !== 'Fetch.requestPaused') return
    const { url, method: verb } = params.request as { url: string; method: string }
    if (verb === 'PUT' && new URL(url).pathname === '/api/me/preferences') {
      heldPreferenceSaves.push(String(params.requestId))
    } else heldSummaryReads.push(String(params.requestId))
  })
  /** Waits up to five seconds for a request to be held in `held`, and throws `never` when none is. */
  async function awaitHeld(held: string[], never: string): Promise<void> {
    for (let attempt = 0; attempt < 100 && held.length === 0; attempt++) {
      await delay(50)
    }
    if (held.length === 0) throw new Error(never)
  }
  /** Waits up to five seconds for a summary read to be held, and throws `never` when none is. */
  async function awaitHeldSummaryRead(never: string): Promise<void> {
    await awaitHeld(heldSummaryReads, never)
  }
  /**
   * The box of the element at `selector`, its top read from the bottom of the lowest card, or card
   * place, above it on the summary's grid.
   */
  const underCardsBoxOf = (selector: string) =>
    evaluate(`(() => {
      const element = document.querySelector('${selector}')
      const box = element?.getBoundingClientRect()
      const grid = element?.closest('.summary-grid')
      const above = [...(grid?.querySelectorAll('.card, .placeholder-card') ?? [])]
        .map((card) => card.getBoundingClientRect().bottom)
        .filter((bottom) => box && bottom <= box.top + 0.5)
      return box && above.length > 0 ? { under: box.top - Math.max(...above), width: box.width, height: box.height } : null
    })()`) as Promise<{ under: number; width: number; height: number } | null>
  for (const mode of walkModes) {
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
    })
    await send('Emulation.setDeviceMetricsOverride', {
      ...(mode.phone ? narrow : viewport),
      mobile: false,
    })
    const modeName = `${mode.colorScheme === 'dark' ? ' in dark mode' : ''}${mode.phone ? ' at a phone width' : ''}`
    await walk(`state: "Get more views" under the summary's cards${modeName}`, async () => {
      await goTo({ path: '/app/', page: false })
      let problems = await summaryCardsProblems(everythingCards, mode.phone)
      for (let attempt = 0; attempt < 30 && problems.length > 0; attempt++) {
        await delay(100)
        problems = await summaryCardsProblems(everythingCards, mode.phone)
      }
      if (problems.length > 0) throw new Error(`In Everything, /app/: ${problems.join('; ')}`)
    })
    await walk(`state: "Get more views" lands in its place${modeName}`, async () => {
      heldSummaryReads.length = 0
      await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/summary*' }] })
      try {
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await waitFor(
          `document.querySelector('.placeholder-short-card') !== null`,
          'The summary placeholder held no place for the short card',
        )
        await awaitHeldSummaryRead('The summary read was never held')
        const place = await underCardsBoxOf('.placeholder-short-card')
        await send('Fetch.disable')
        await waitFor(
          `document.querySelector('a.short-card') !== null`,
          'The short card never landed',
        )
        const card = await underCardsBoxOf('a.short-card')
        const off =
          !place ||
          !card ||
          (['under', 'width', 'height'] as const).some(
            (key) => Math.abs(place[key] - card[key]) > 0.5,
          )
        if (off) {
          throw new Error(
            `The short card's place is not the short card: ${JSON.stringify({ place, card })}`,
          )
        }
      } finally {
        await send('Fetch.disable')
      }
    })
  }
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: walkModes[0].colorScheme }],
  })
  await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })

  /**
   * Runs `act` with `flags` on, which the stub serves for those steps alone (`setFlags`), so every
   * other step walks the page with them off. The web app reads the flags at load, so `act` navigates
   * after they are set; after `act` they go off, any held read is let go, the window is 1280px again
   * and the page loads again with them off.
   */
  async function withFlags(
    flags: Record<string, boolean>,
    act: () => Promise<void>,
  ): Promise<void> {
    stub.setFlags(flags)
    try {
      await act()
    } finally {
      stub.setFlags({})
      await send('Fetch.disable')
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await goTo({ path: '/app/', page: false })
    }
  }

  // stillstats#677: the sample channel's Year report at 1280, 728 and 390px in light and dark mode,
  // on its running year and then on 2025, picked in the Year select: the page never scrolls
  // sideways, every row of cards fills the grid, each bar starts at the plot's edge and is as long
  // as its year's share of the largest total, and the selected year's bar is filled and its year
  // heavier where the others are outlined and light.
  await walk('state: the Year report at three widths in light and dark mode (stillstats#677)', () =>
    withFlags({ release_phone_controls: true }, async () => {
      const problems: string[] = []
      for (const scheme of ['light', 'dark'] as const) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: scheme }],
        })
        for (const width of [1280, 728, 390]) {
          await send('Emulation.setDeviceMetricsOverride', {
            width,
            height: 844,
            deviceScaleFactor: 1,
            mobile: false,
          })
          await goTo({ path: '/app/year-report', page: false })
          const where = `At ${width}px in ${scheme} mode`
          await yearReportChecked({ selected: '2026', years: 3, cards: 3 }, where, problems)
          await pick(await control('combobox', 'Year'), '2025')
          await waitFor(
            "document.querySelector('main h1')?.textContent === '2025'",
            'The Year report did not move to 2025',
          )
          await ready()
          await yearReportChecked({ selected: '2025', years: 2, cards: 3 }, where, problems)
        }
      }
      // Chrome puts a space before the visually hidden words, which it lays out as their own box.
      await control('rowheader', '2025 , selected year')
      if (problems.length > 0) throw new Error(problems.join('; '))
    }),
  )

  // stillstats#679: with 1, 2, 4, 5, 7, 11 and all 12 metrics stored, the three defaults being the step
  // above, the page holds its rules at the same three widths in both modes. One card alone at 1280px
  // takes half the row.
  await walk('state: the Year report with 1, 2, 4, 5, 7, 11 and 12 metrics (stillstats#679)', () =>
    withFlags({ release_phone_controls: true }, async () => {
      const problems: string[] = []
      try {
        for (const cards of [1, 2, 4, 5, 7, 11, 12]) {
          stub.setYearReportChoice(yearReportMetrics.slice(0, cards))
          await goTo({ path: '/app/year-report', page: false })
          for (const scheme of ['light', 'dark'] as const) {
            await send('Emulation.setEmulatedMedia', {
              features: [{ name: 'prefers-color-scheme', value: scheme }],
            })
            for (const width of [1280, 728, 390]) {
              await send('Emulation.setDeviceMetricsOverride', {
                width,
                height: 844,
                deviceScaleFactor: 1,
                mobile: false,
              })
              await ready()
              await yearReportChecked(
                { selected: '2026', years: 3, cards, halfRow: cards === 1 && width === 1280 },
                `With ${cards} metrics at ${width}px in ${scheme} mode`,
                problems,
              )
            }
          }
        }
      } finally {
        stub.setYearReportChoice(null)
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    }),
  )

  // stillstats#679: at 1280px and on a phone, by the keyboard alone. Enter on the Metrics button opens
  // the checklist inside the window with focus on its first box, Tab and Space tick Views, whose card
  // shows at once, and Escape closes it with focus back on the button. Then the Views card's info
  // button: the pointer over it opens nothing, Enter opens its note inside the window, and Escape
  // closes that with focus back on it. No other card has one.
  await walk(
    'state: the Metrics checklist and the note on views by keyboard (stillstats#679)',
    () =>
      withFlags({ release_phone_controls: true }, async () => {
        const dialogBox = `(() => {
        const box = document.querySelector('[role="dialog"]')?.getBoundingClientRect()
        return box && { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
      })()`
        const dialogOpen = `!!document.querySelector('[role="dialog"]')`
        const enter = () => pressKey('Enter', 13, { text: '\r' })
        const focus = (objectId: string) => on(objectId, 'function () { this.focus() }')
        const focusIsOn = async (expected: string, when: string) => {
          const focused = await focusedRoleAndName()
          if (focused !== expected)
            throw new Error(`${when} focus is on ${focused}, not ${expected}`)
        }
        for (const width of [1280, 390]) {
          await send('Emulation.setDeviceMetricsOverride', {
            width,
            height: 844,
            deviceScaleFactor: 1,
            mobile: false,
          })
          const where = `At ${width}px,`
          const opened = async (what: string) => {
            await waitFor(dialogOpen, `${where} Enter did not open ${what}`)
            await delay(settleMs)
            const box = (await evaluate(dialogBox)) as Record<
              'left' | 'top' | 'right' | 'bottom',
              number
            >
            if (box.left < 0 || box.top < 0 || box.right > width || box.bottom > 844) {
              throw new Error(`${where} ${what} runs out of the window: ${JSON.stringify(box)}`)
            }
          }
          const closedByEscape = async (what: string) => {
            await pressKey('Escape', 27)
            await waitFor(`!${dialogOpen}`, `${where} Escape did not close ${what}`)
            await delay(settleMs)
          }
          stub.setYearReportChoice(null)
          try {
            await goTo({ path: '/app/year-report', page: false })
            await focus(await control('button', 'Metrics, 3 of 12'))
            await enter()
            await opened('the checklist')
            await focusIsOn('checkbox Estimated revenue', `${where} on opening the checklist`)
            for (let box = 0; box < 4; box++) await pressKey('Tab', 9)
            await focusIsOn('checkbox Views', `${where} four Tabs on`)
            await pressKey(' ', 32, { code: 'Space', text: ' ' })
            await waitFor(
              `[...document.querySelectorAll('.year-cards > .card dt')].some(({ textContent }) => textContent === 'Views')`,
              `${where} Space on the Views box showed no Views card`,
            )
            await closedByEscape('the checklist')
            await focusIsOn('button Metrics, 4 of 12', `${where} on closing the checklist`)

            const buttons = await evaluate(
              `[...document.querySelectorAll('.year-cards .card-info')].map((button) => button.closest('.card').querySelector('dt').textContent)`,
            )
            if (JSON.stringify(buttons) !== '["Views"]') {
              throw new Error(
                `${where} the cards with an info button are ${JSON.stringify(buttons)}`,
              )
            }
            const info = await control('button', 'About these views')
            await on(info, `function () { this.scrollIntoView({ block: 'center' }) }`)
            await delay(settleMs)
            const { x, y } = await centreOf(info)
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
            await delay(settleMs)
            if ((await evaluate(dialogOpen)) === true) {
              throw new Error(
                `${where} the pointer over the Views card's info button opened its note`,
              )
            }
            await focus(info)
            await enter()
            await opened('the note on views')
            await closedByEscape('the note on views')
            await focusIsOn('button About these views', `${where} on closing the note on views`)
          } finally {
            stub.setYearReportChoice(null)
          }
        }
      }),
  )
  // stillstats#688: with the report's read held, the place of the heading and its buttons is as tall
  // as they are once they land, so the cards under them stay put: as the page loads, then as 2025 is
  // picked, whose shorter heading leaves the two buttons room beside it at 390px.
  await walk('state: the Year report heading lands as tall as its place (stillstats#688)', () =>
    withFlags({ release_phone_controls: true }, async () => {
      const headHeight = `document.querySelector('.year-head').getBoundingClientRect().height`
      const problems: string[] = []
      for (const width of [1280, 728, 390]) {
        await send('Emulation.setDeviceMetricsOverride', {
          width,
          height: 844,
          deviceScaleFactor: 1,
          mobile: false,
        })
        const landsAsHeld = async (when: string, act: () => Promise<unknown>) => {
          await send('Fetch.enable', {
            patterns: [{ urlPattern: '*/api/channels/*/year-report*' }],
          })
          await act()
          await waitFor(
            `!!document.querySelector('.placeholder-year-action')`,
            `At ${width}px, ${when}, the Year report held no place for its buttons`,
          )
          const place = await evaluate(headHeight)
          await send('Fetch.disable')
          await waitFor(
            `!!document.querySelector('.year-actions button') && !document.querySelector('.placeholder-year-action')`,
            'The Year report never landed',
          )
          const landed = await evaluate(headHeight)
          if (Math.abs(Number(place) - Number(landed)) > 0.5) {
            problems.push(
              `At ${width}px, ${when}, the heading's place is ${place}px and it lands ${landed}px`,
            )
          }
        }
        await landsAsHeld('as the page loads', () =>
          send('Page.navigate', { url: `${stub.origin}/app/year-report` }),
        )
        await landsAsHeld('as 2025 is picked', async () =>
          pick(await control('combobox', 'Year'), '2025'),
        )
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    }),
  )

  /** The picture on view in the Share image panel, once it is the wanted size and has loaded. */
  const yearPicture = `document.querySelector('.year-image img')`
  const yearPictureShows = (width: number, height: number) =>
    waitFor(
      `${yearPicture}?.complete === true && ${yearPicture}.naturalWidth === ${width} && ${yearPicture}.naturalHeight === ${height}`,
      `The Share image panel showed no picture of ${width} by ${height} pixels`,
    )

  // stillstats#688: the Year report's Share image panel at 1280, 728 and 390px in light and dark mode,
  // by the keyboard alone. Enter on "Share image" opens a modal dialog of that name inside the window
  // with focus on "Chat" and the Chat picture drawn, Right moves to the Story's, neither the page nor
  // the panel scrolls sideways, and Escape closes it with focus back on the button. In light mode, in
  // both sizes, Tab goes round the panel and back to the size without leaving it, and every control
  // it lands on is on view, under nothing. At 1280px a change to dark mode draws the picture on view
  // again. On paper neither the button nor the open panel shows.
  await walk('state: the Share image panel by keyboard at three widths (stillstats#688)', () =>
    withFlags({ release_phone_controls: true }, async () => {
      const problems: string[] = []
      for (const scheme of ['light', 'dark'] as const) {
        const media = (type: string, value: 'light' | 'dark' = scheme) =>
          send('Emulation.setEmulatedMedia', {
            media: type,
            features: [{ name: 'prefers-color-scheme', value }],
          })
        await media('')
        for (const width of [1280, 728, 390]) {
          const say = (problem: string) =>
            problems.push(`At ${width}px in ${scheme} mode, ${problem}`)
          const focusShouldBe = async (expected: string, when: string) => {
            const focused = await focusedRoleAndName()
            if (focused !== expected) say(`${when} focus is on ${focused}, not ${expected}`)
          }
          await send('Emulation.setDeviceMetricsOverride', {
            width,
            height: 844,
            deviceScaleFactor: 1,
            mobile: false,
          })
          await goTo({ path: '/app/year-report', page: false })
          await on(await control('button', 'Share image'), 'function () { this.focus() }')
          await pressKey('Enter', 13, { text: '\r' })
          await yearPictureShows(1650, 1050)
          await delay(settleMs)
          const modal = await on(
            await control('dialog', 'Share image'),
            `function () { return this.getAttribute('aria-modal') }`,
          )
          if (modal !== 'true') say('the panel is not modal')
          await focusShouldBe('radio Chat', 'on opening')
          for (const size of ['Chat', 'Story']) {
            if (size === 'Story') {
              await pressKey('ArrowRight', 39)
              await yearPictureShows(1080, 1920)
              await focusShouldBe('radio Story', 'after Right')
            }
            const read = (await evaluate(`(() => {
              const panel = document.querySelector('.year-image')
              const { left, top, right, bottom } = panel.getBoundingClientRect()
              return {
                box: { left, top, right, bottom },
                page: document.documentElement.scrollWidth,
                sideways: [panel, ...panel.querySelectorAll('*')]
                  .filter((each) => each.scrollWidth > each.clientWidth && getComputedStyle(each).overflowX !== 'visible' && each.clientWidth > 1)
                  .map((each) => each.className || each.tagName),
              }
            })()`)) as {
              box: Record<'left' | 'top' | 'right' | 'bottom', number>
              page: number
              sideways: string[]
            }
            const { left, top, right, bottom } = read.box
            if (left < 0 || top < 0 || right > width || bottom > 844) {
              say(`on ${size} the panel runs out of the window: ${JSON.stringify(read.box)}`)
            }
            if (read.page > width) say(`on ${size} the page scrolls sideways to ${read.page}px`)
            if (read.sideways.length > 0) {
              say(`on ${size} these scroll sideways: ${read.sideways.join(', ')}`)
            }
            if (scheme === 'dark') continue
            const passed: string[] = []
            for (let press = 0; press < 30 && passed.at(-1) !== `radio ${size}`; press++) {
              await pressKey('Tab', 9)
              // The dialog moves focus round in a frame of its own.
              await delay(50)
              const seen = await evaluate(`(() => {
                const focused = document.activeElement
                if (!document.querySelector('.year-image').contains(focused)) return 'outside the panel'
                const box = focused.getBoundingClientRect()
                const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
                const label = focused.closest('label')
                return onTop && (focused.contains(onTop) || label?.contains(onTop)) ? '' : 'out of view'
              })()`)
              const focused = await focusedRoleAndName()
              if (seen !== '') say(`on ${size} Tab put focus on ${focused}, ${seen}`)
              passed.push(focused)
            }
            for (const expected of [`radio ${size}`, 'button Close share image']) {
              if (!passed.includes(expected)) {
                say(`on ${size} Tab never came to ${expected}: ${passed.join(', ')}`)
              }
            }
          }
          if (scheme === 'light' && width === 1280) {
            await evaluate(`{ window.lightYearPicture = ${yearPicture}.src }`)
            await media('', 'dark')
            await waitFor(
              `${yearPicture}.src !== window.lightYearPicture`,
              'A change to dark mode left the Share image panel on the picture drawn in light mode',
            )
            await media('')
          }
          await media('print')
          const printed = await evaluate(
            `['.year-actions', '.year-image'].filter((selector) => document.querySelector(selector).getClientRects().length > 0)`,
          )
          await media('')
          if (JSON.stringify(printed) !== '[]') say(`paper holds ${JSON.stringify(printed)}`)
          await pressKey('Escape', 27)
          await waitFor(
            `!document.querySelector('.year-image')`,
            `At ${width}px in ${scheme} mode, Escape did not close the Share image panel`,
          )
          await delay(settleMs)
          await focusShouldBe('button Share image', 'on closing')
        }
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    }),
  )

  // stillstats#695: the panel's order list with three metrics, the longest name among them, at 1280px
  // by the mouse, at 728px by Enter and Space, and at 390px by a finger. Each press moves its metric
  // one place in the list and in the picture, with the focus never off the pressed button, at both
  // ends of the list too, and the new place said once. A press on a faded button changes nothing. The
  // checkboxes stay where they are through a tick and every move. No name is cut or runs into its
  // buttons, nothing scrolls sideways, and in the phone's sheet each button is 44 by 44 pixels.
  await walk('state: the order of the Year image, by mouse, key and finger (stillstats#695)', () =>
    withFlags({ release_phone_controls: true }, async () => {
      const problems: string[] = []
      const longest = 'Average view percentage'
      const state = `(() => {
        const rows = [...document.querySelectorAll('.year-image-order li')]
        const names = rows.map((row) => row.querySelector('.year-image-placed')?.textContent ?? '')
        const spoken = document.querySelector('.year-image img').alt
        const at = names.filter(Boolean).map((name) => spoken.indexOf('. ' + name + ' '))
        const body = document.querySelector('.year-image-body')
        const list = document.querySelector('.year-image-choices fieldset')
        return {
          names,
          drawn: at.every((each, index) => each > (at[index - 1] ?? 0)),
          boxes: [...list.querySelectorAll('label')].map((label) =>
            Math.round((label.getBoundingClientRect().top + body.scrollTop) * 10) / 10),
          sideways: Math.max(
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
            ...[...document.querySelectorAll('.year-image-body, .year-image-order ol, .year-image-order li, .year-image-placed')]
              .map((each) => each.scrollWidth - each.clientWidth),
          ),
          tight: rows.flatMap((row) => {
            const name = row.querySelector('.year-image-placed')
            const [button] = row.querySelectorAll('button')
            if (!name || !button) return []
            const range = document.createRange()
            range.selectNodeContents(name)
            const [lines, box] = [name.getBoundingClientRect(), row.getBoundingClientRect()]
            const clear = range.getBoundingClientRect().right <= button.getBoundingClientRect().left
              && lines.top > box.top + 1 && lines.bottom < box.bottom - 1
            return clear ? [] : [name.textContent]
          }),
          buttons: [...document.querySelectorAll('.year-image-order button')].map((each) => {
            const { width, height } = each.getBoundingClientRect()
            return Math.min(width, height)
          }),
        }
      })()`
      type OrderState = {
        names: string[]
        drawn: boolean
        boxes: number[]
        sideways: number
        tight: string[]
        buttons: number[]
      }
      try {
        for (const { width, by } of [
          { width: 1280, by: 'mouse' },
          { width: 728, by: 'key' },
          { width: 390, by: 'finger' },
        ] as const) {
          const say = (problem: string) => problems.push(`At ${width}px by ${by}, ${problem}`)
          const mobile = by === 'finger'
          await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 1 })
          const metrics = { width, height: 844, deviceScaleFactor: 1, mobile }
          await send('Emulation.setDeviceMetricsOverride', metrics)
          await goTo({ path: '/app/year-report', page: false })
          await click(await control('button', 'Share image'))
          await yearPictureShows(1650, 1050)
          const opened = (await evaluate(state)) as OrderState
          await click(await control('checkbox', longest))
          await waitFor(`(${state}).names[2] === ${JSON.stringify(longest)}`, 'The tick never came')
          // What the list says and where the focus goes, from the first press to the last.
          await evaluate(`{
            window.orderSaid = []
            window.orderLeft = []
            const region = document.querySelector('.year-image-order [aria-live]')
            new MutationObserver(() => window.orderSaid.push(region.textContent))
              .observe(region, { characterData: true, childList: true, subtree: true })
            document.querySelector('.year-image-order')
              .addEventListener('focusout', ({ target }) => window.orderLeft.push(target.getAttribute('aria-label')))
          }`)
          const press = async (name: string) => {
            const button = await control('button', name)
            await on(button, `function () { this.scrollIntoView({ block: 'center' }) }`)
            // Focus comes to the button here, so only the press itself could take it away.
            await on(button, 'function () { this.focus() }')
            await evaluate('{ window.orderSaid = []; window.orderLeft = [] }')
            if (by === 'key') {
              if (name.endsWith('up')) await pressKey('Enter', 13, { text: '\r' })
              else await pressKey(' ', 32, { code: 'Space', text: ' ' })
            } else {
              const { x, y } = await centreOf(button)
              if (by === 'mouse') await pressAt(x, y)
              else {
                await send('Input.dispatchTouchEvent', {
                  type: 'touchStart',
                  touchPoints: [{ x, y }],
                })
                await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
              }
            }
            await delay(settleMs)
            const focused = await focusedRoleAndName()
            if (focused !== `button ${name}`) say(`"${name}" left the focus on ${focused}`)
            const left = (await evaluate('window.orderLeft')) as string[]
            if (left.length > 0) say(`"${name}" took the focus off ${left.join(', ')}`)
          }
          for (const { name, names, says } of [
            {
              name: `Move ${longest} up`,
              names: ['Engaged views', longest, 'Estimated revenue'],
              says: [`${longest}, 2 of 3`],
            },
            {
              name: `Move ${longest} up`,
              names: [longest, 'Engaged views', 'Estimated revenue'],
              says: [`${longest}, 1 of 3`],
            },
            // Faded now, with the focus still on it.
            {
              name: `Move ${longest} up`,
              names: [longest, 'Engaged views', 'Estimated revenue'],
              says: [],
            },
            {
              name: 'Move Engaged views down',
              names: [longest, 'Estimated revenue', 'Engaged views'],
              says: ['Engaged views, 3 of 3'],
            },
            {
              name: `Move ${longest} down`,
              names: ['Estimated revenue', longest, 'Engaged views'],
              says: [`${longest}, 2 of 3`],
            },
          ]) {
            await press(name)
            const said = await evaluate('window.orderSaid')
            if (JSON.stringify(said) !== JSON.stringify(says)) {
              say(`"${name}" was said as ${JSON.stringify(said)}, not ${JSON.stringify(says)}`)
            }
            const now = (await evaluate(state)) as OrderState
            if (now.names.join() !== names.join()) {
              say(`"${name}" left the order ${now.names.join(', ')}, not ${names.join(', ')}`)
            }
            if (!now.drawn) say(`after "${name}" the picture is not in the list's order`)
            if (now.boxes.join() !== opened.boxes.join()) {
              say(
                `"${name}" moved the checkboxes from ${opened.boxes.join()} to ${now.boxes.join()}`,
              )
            }
            if (now.sideways > 0)
              say(`after "${name}" something scrolls ${now.sideways}px sideways`)
            if (now.tight.length > 0) say(`after "${name}" ${now.tight.join(', ')} has no room`)
            const least = by === 'finger' ? 44 : 32
            if (now.buttons.some((each) => each < least)) {
              say(`the buttons are ${now.buttons.join(', ')}px, not ${least}px or more`)
            }
          }
        }
      } finally {
        await send('Emulation.setTouchEmulationEnabled', { enabled: false })
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    }),
  )

  // stillstats#688: at 1280px on a screen of two pixels a point, with the app's fonts held back, the
  // Share image panel shows no picture until they come. Then in each size a real press on "Copy image"
  // puts a PNG on the clipboard whose pixels are the preview's, 1650 by 1050 or 1080 by 1920, and a
  // real press on "Save image" downloads the preview's own bytes under the year's name. The Story has
  // its metrics in another order by then (stillstats#695). The preview's
  // description gives each picked card's total as the page does. From the opening on, the page asks for
  // nothing but the app's own files, stores nothing and keeps its address.
  await walk(
    'state: the copied and the saved Year image are the one on view (stillstats#688)',
    () =>
      withFlags({ release_phone_controls: true }, async () => {
        const downloads = await mkdtemp(join(tmpdir(), 'browser-walk-downloads-'))
        const asked: string[] = []
        const heldFonts: string[] = []
        let listening = true
        listen(({ method, params }) => {
          if (!listening) return
          if (method === 'Network.requestWillBeSent') {
            const { request } = params as { request: { url: string; method: string } }
            asked.push(`${request.method} ${request.url}`)
          }
          if (method === 'Fetch.requestPaused') heldFonts.push(String(params.requestId))
        })
        const kept = `JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.cookie])`
        const pressOn = async (name: string) => {
          const { x, y } = await centreOf(await control('button', name))
          await pressAt(x, y)
        }
        try {
          await send('Emulation.setDeviceMetricsOverride', {
            width: 1280,
            height: 844,
            deviceScaleFactor: 2,
            mobile: false,
          })
          await browser.send('Browser.setDownloadBehavior', {
            behavior: 'allow',
            downloadPath: downloads,
          })
          await send('Fetch.enable', { patterns: [{ urlPattern: '*.woff2*' }] })
          await send('Page.navigate', { url: `${stub.origin}/app/year-report` })
          await waitFor(`!!document.querySelector('.year-cards > .card')`, 'No Year report landed')
          const before = await evaluate(kept)
          await send('Network.enable')
          // Chrome answers no accessibility query while a page still loads, as this one does.
          await evaluate(`document.querySelector('.year-actions button').click()`)
          await waitFor(
            `!!document.querySelector('.year-image-frame')`,
            'No Share image panel opened',
          )
          await delay(1000)
          if (heldFonts.length === 0) throw new Error('No font was held back')
          if (await evaluate(`!!${yearPicture}`)) {
            throw new Error('The picture was drawn before the fonts came')
          }
          await send('Fetch.disable')
          for (const { size, width, height, file } of [
            { size: 'Chat', width: 1650, height: 1050, file: 'stillstats-2026.png' },
            { size: 'Story', width: 1080, height: 1920, file: 'stillstats-2026-story.png' },
          ]) {
            if (size === 'Story') {
              const { x, y } = await centreOf(await control('radio', size))
              await pressAt(x, y)
              await pressOn('Move Estimated revenue up')
              await waitFor(
                `/Estimated revenue .*Engaged views /.test(${yearPicture}.alt)`,
                'Estimated revenue never came first in the picture',
              )
            }
            await yearPictureShows(width, height)
            await pressOn('Copy image')
            await waitFor(
              `document.querySelector('.year-image [role="status"]').textContent.startsWith('Image copied.')`,
              `No word that the ${size} image was copied`,
            )
            // Only the read needs a grant, which refuses every other permission while it lasts.
            await browser.send('Browser.grantPermissions', {
              origin: stub.origin,
              permissions: ['clipboardReadWrite'],
            })
            const copied = await evaluate(`(async () => {
            const pixelsOf = (picture, width, height) => {
              const canvas = document.createElement('canvas')
              canvas.width = width
              canvas.height = height
              const context = canvas.getContext('2d')
              context.drawImage(picture, 0, 0)
              return context.getImageData(0, 0, width, height).data
            }
            const [item] = await navigator.clipboard.read()
            const bitmap = await createImageBitmap(await item.getType('image/png'))
            const { width, height } = bitmap
            const copied = pixelsOf(bitmap, width, height)
            const shown = pixelsOf(${yearPicture}, width, height)
            const inks = new Set()
            let differ = 0
            for (let at = 0; at < copied.length; at += 4) {
              inks.add(copied[at] + ',' + copied[at + 1] + ',' + copied[at + 2])
              if ([0, 1, 2, 3].some((channel) => copied[at + channel] !== shown[at + channel])) differ++
            }
            return { width, height, differ, blank: inks.size < 10 }
          })()`)
            await browser.send('Browser.resetPermissions')
            const expected = { width, height, differ: 0, blank: false }
            if (JSON.stringify(copied) !== JSON.stringify(expected)) {
              throw new Error(`The copied ${size} image is ${JSON.stringify(copied)}`)
            }
            await pressOn('Save image')
            let saved: Buffer | null = null
            for (let attempt = 0; attempt < 50 && !saved; attempt++) {
              await delay(100)
              saved = await readFile(join(downloads, file)).catch(() => null)
            }
            if (!saved) {
              throw new Error(`No ${file} was saved: ${(await readdir(downloads)).join(', ')}`)
            }
            const shown = await evaluate(`${yearPicture}.src`)
            if (`data:image/png;base64,${saved.toString('base64')}` !== shown) {
              throw new Error(`The saved ${file} is not the picture on view`)
            }
            // Each ticked metric's total, read off the selected year's row on its card.
            const unsaid = await evaluate(`[...document.querySelectorAll('.year-image label')]
            .filter((label) => label.querySelector('input').checked)
            .map((label) => {
              const card = [...document.querySelectorAll('.year-cards > .card')]
                .find((each) => each.querySelector('dt').textContent === label.textContent)
              return label.textContent + ' ' + card?.querySelector('.year-selected .year-value').textContent
            })
            .filter((figure) => !${yearPicture}.alt.includes(figure + '.'))`)
            if (JSON.stringify(unsaid) !== '[]') {
              throw new Error(
                `The ${size} image's description leaves out ${JSON.stringify(unsaid)}`,
              )
            }
          }
          const others = asked.filter(
            (request) =>
              !request.startsWith(`GET ${stub.origin}/app/assets/`) &&
              !/^GET (data|blob):/.test(request),
          )
          if (others.length > 0) throw new Error(`The panel asked for ${others.join(', ')}`)
          const after = await evaluate(kept)
          if (after !== before)
            throw new Error(`The panel left ${String(after)}, not ${String(before)}`)
        } finally {
          listening = false
          await send('Network.disable')
          await browser.send('Browser.resetPermissions')
          await browser.send('Browser.setDownloadBehavior', { behavior: 'default' })
          await rm(downloads, { recursive: true, force: true })
        }
      }),
  )

  // stillstats#680: at 1280px and on a phone, a real press on "Save as PDF", then Enter and Space on it
  // with focus, each open the print dialog once. Headless Chrome shows no dialog, so the step counts
  // the page's calls to `window.print`.
  await walk(
    'state: Save as PDF opens the print dialog by mouse and keyboard (stillstats#680)',
    () =>
      withFlags({ release_phone_controls: true }, async () => {
        for (const width of [1280, 390]) {
          await send('Emulation.setDeviceMetricsOverride', {
            width,
            height: 844,
            deviceScaleFactor: 1,
            mobile: false,
          })
          await goTo({ path: '/app/year-report', page: false })
          await evaluate('window.prints = 0; window.print = () => { window.prints += 1 }')
          const printed = async (times: number, how: string) => {
            const prints = await evaluate('window.prints')
            if (prints !== times) {
              throw new Error(`At ${width}px ${how} left ${String(prints)} prints, not ${times}`)
            }
          }
          const button = await control('button', 'Save as PDF')
          const { x, y } = await centreOf(button)
          await pressAt(x, y)
          await printed(1, 'a press')
          await on(button, 'function () { this.focus() }')
          await pressKey('Enter', 13, { text: '\r' })
          await printed(2, 'Enter')
          await pressKey(' ', 32, { code: 'Space', text: ' ' })
          await printed(3, 'Space')
        }
      }),
  )

  // stillstats#680: the page of a channel that takes the most room, with five years, a long name and a
  // long currency, printed with 1, 3, 5, 6, 9, 11 and 12 metrics: from the light theme beside the open sidebar
  // with the checklist open, and from the dark one beside the collapsed sidebar and on a phone. Each is
  // scrolled to its end. Each prints on one sheet of A4 and of Letter, with the same ink whether or not
  // the browser prints backgrounds, so the bars never need them. At the width of A4 less its margins,
  // the cards keep the rules of the screen: full rows, and each bar its year's share.
  await walk('state: the Year report prints on one sheet (stillstats#680)', () =>
    withFlags({ release_phone_controls: true }, async () => {
      const problems: string[] = []
      try {
        stub.setFullYearReport(true)
        for (const { from, scheme, width } of [
          { from: 'the open sidebar', scheme: 'light', width: 1280 },
          { from: 'the collapsed sidebar', scheme: 'dark', width: 1280 },
          { from: 'a phone', scheme: 'dark', width: 390 },
        ]) {
          const features = [{ name: 'prefers-color-scheme', value: scheme }]
          for (const cards of [1, 3, 5, 6, 9, 11, 12]) {
            stub.setYearReportChoice(yearReportMetrics.slice(0, cards))
            await send('Emulation.setEmulatedMedia', { media: '', features })
            await send('Emulation.setDeviceMetricsOverride', {
              width,
              height: 844,
              deviceScaleFactor: 1,
              mobile: false,
            })
            await goTo({ path: '/app/year-report', page: false })
            if (from === 'the collapsed sidebar' && cards === 1) {
              await click(await control('button', 'Collapse sidebar'))
            }
            if (from === 'the open sidebar') {
              await click(await control('button', `Metrics, ${cards} of 12`))
              await waitFor(`!!document.querySelector('[role="dialog"]')`, 'No checklist opened')
            }
            await evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
            const where = `From ${from} in ${scheme} mode with ${cards} metrics`
            for (const [paper, size] of Object.entries(papers)) {
              const plain = await printed(size, false)
              const withBackgrounds = await printed(size, true)
              if (plain.sheets !== 1) {
                problems.push(`${where}, ${paper} takes ${plain.sheets} sheets`)
              }
              if (plain.ink !== withBackgrounds.ink) {
                problems.push(`${where}, ${paper} needs the browser to print backgrounds`)
              }
            }
            await send('Emulation.setEmulatedMedia', { media: 'print', features })
            await send('Emulation.setDeviceMetricsOverride', {
              width: 680,
              height: 1009,
              deviceScaleFactor: 1,
              mobile: false,
            })
            await delay(100)
            await yearReportChecked({ selected: '2026', years: 5, cards }, where, problems)
            await yearSheetChecked(where, problems)
          }
        }
      } finally {
        stub.setFullYearReport(false)
        stub.setYearReportChoice(null)
        await send('Emulation.setEmulatedMedia', { media: '' })
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        const expand = await control('button', 'Expand sidebar').catch(() => null)
        if (expand) await click(expand)
      }
      if (problems.length > 0) throw new Error(problems.join('; '))
    }),
  )
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: walkModes[0].colorScheme }],
  })

  /**
   * The page printed on `paper`: how many sheets it takes, and its `ink`, every stream of the PDF,
   * which holds no date and no ID. The margins are the stylesheet's own.
   */
  async function printed(
    paper: { paperWidth: number; paperHeight: number },
    printBackground: boolean,
  ): Promise<{ sheets: number; ink: string }> {
    const { data } = await send('Page.printToPDF', { ...paper, printBackground })
    const pdf = Buffer.from(String(data), 'base64').toString('latin1')
    return {
      sheets: pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0,
      ink: (pdf.match(/stream\r?\n[\s\S]*?endstream/g) ?? []).join(''),
    }
  }

  /**
   * Adds to `problems` what is wrong with the Year report under the print stylesheet: a line of the
   * page missing, the channel's name cut, a control on the sheet, a colour of the dark theme, or a
   * selected year whose bar is not far darker than the others' once printed in grey.
   */
  async function yearSheetChecked(where: string, problems: string[]): Promise<void> {
    const read = (await evaluate(`(() => {
      const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      // A colour's grey as a printer with no colours mixes it, 0 for black and 255 for white.
      const greyOf = (colour) => {
        for (const fill of ['white', colour]) {
          canvas.fillStyle = fill
          canvas.fillRect(0, 0, 1, 1)
        }
        const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data
        return 0.299 * red + 0.587 * green + 0.114 * blue
      }
      const fillsOf = (selector) =>
        [...document.querySelectorAll(selector)].map((element) => greyOf(getComputedStyle(element).backgroundColor))
      return {
        text: document.body.innerText,
        lastDay: new Date('${lastProcessedDay}').toLocaleDateString(undefined, { dateStyle: 'long', timeZone: 'UTC' }),
        controls: [...document.querySelectorAll('button, select, input, a, nav, header, [role="dialog"]')]
          .filter((control) => control.checkVisibility())
          .map((control) => control.getAttribute('aria-label') ?? control.textContent),
        cut: [...document.querySelectorAll('.year-head > .year-print-only')]
          .filter((line) => line.scrollWidth > line.clientWidth)
          .map((line) => line.textContent),
        sheet: Math.min(...fillsOf('html, body, .app, .year-report, .year-cards > .card')),
        ink: greyOf(getComputedStyle(document.querySelector('.year-head h1')).color),
        selected: Math.max(...fillsOf('.year-selected .year-bar')),
        others: Math.min(...fillsOf('tr:not(.year-selected) .year-bar')),
      }
    })()`)) as {
      text: string
      lastDay: string
      controls: string[]
      cut: string[]
      sheet: number
      ink: number
      selected: number
      others: number
    }
    for (const line of [
      'Fennmoor Kitchen and Its Many Friends',
      '2026 through',
      'Compared to 2025 through',
      `Data through ${read.lastDay}`,
      'Metrics from YouTube, through Stillstats.',
    ]) {
      if (!read.text.includes(line)) problems.push(`${where}, the sheet does not say "${line}"`)
    }
    if (read.controls.length > 0) {
      problems.push(`${where}, the sheet holds ${read.controls.join(', ')}`)
    }
    if (read.cut.length > 0) problems.push(`${where}, the sheet cuts ${read.cut.join(', ')}`)
    if (read.sheet < 240) problems.push(`${where}, the sheet is not white, ${read.sheet}`)
    if (read.ink > 80) problems.push(`${where}, the year prints in a light grey, ${read.ink}`)
    if (read.others - read.selected < 100) {
      problems.push(
        `${where}, in grey the selected year's bar is ${read.selected} beside ${read.others}`,
      )
    }
  }

  /**
   * Adds to `problems` what is wrong with the Year report on view, which should show `cards` cards,
   * each with a row for `years` years. With `halfRow` its one card takes half the grid, where every
   * other row fills it.
   */
  async function yearReportChecked(
    {
      selected,
      years,
      cards,
      halfRow = false,
    }: { selected: string; years: number; cards: number; halfRow?: boolean },
    where: string,
    problems: string[],
  ): Promise<void> {
    const read = (await evaluate(`(() => {
      const grid = document.querySelector('.year-cards').getBoundingClientRect()
      const cards = [...document.querySelectorAll('.year-cards > .card')]
      // A duration, "3:42", in seconds, and any other figure without its unit and separators.
      const numberOf = (text) =>
        text.includes(':')
          ? text.split(':').reduce((all, part) => all * 60 + Number(part), 0)
          : Number(text.replace('−', '-').replace(/[^0-9.-]/g, ''))
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        grid: {
          left: grid.left,
          right: grid.right,
          gap: Number.parseFloat(getComputedStyle(document.querySelector('.year-cards')).columnGap),
        },
        cards: cards.map((card) => {
          const box = card.getBoundingClientRect()
          return {
            label: card.querySelector('dt').textContent,
            left: box.left,
            right: box.right,
            top: box.top,
            overflow: card.scrollWidth - card.clientWidth,
            rows: [...card.querySelectorAll('tbody tr')].map((row) => {
              const plot = row.querySelector('.year-plot').getBoundingClientRect()
              const bar = row.querySelector('.year-bar')
              const drawn = bar?.getBoundingClientRect()
              const zero = row.querySelector('.year-zero')?.getBoundingClientRect()
              const year = row.querySelector('th')
              return {
                year: year.firstChild.textContent,
                value: numberOf(row.lastChild.textContent),
                plot: plot.width,
                start: drawn ? drawn.left - plot.left : null,
                width: drawn ? drawn.width : null,
                zero: zero ? zero.left - plot.left : null,
                filled: bar ? getComputedStyle(bar).backgroundColor === getComputedStyle(bar).borderTopColor : null,
                weight: Number(getComputedStyle(year).fontWeight),
              }
            }),
          }
        }),
      }
    })()`)) as {
      overflow: number
      grid: { left: number; right: number; gap: number }
      cards: {
        label: string
        left: number
        right: number
        top: number
        overflow: number
        rows: {
          year: string
          value: number
          plot: number
          start: number | null
          width: number | null
          zero: number | null
          filled: boolean | null
          weight: number
        }[]
      }[]
    }
    const say = (problem: string) => problems.push(`${where} on ${selected}, ${problem}`)
    if (read.overflow > 0) say(`the page runs ${read.overflow}px past the window`)
    if (read.cards.length !== cards) say(`the page shows ${read.cards.length} cards`)
    const half = (read.grid.right - read.grid.left - read.grid.gap) / 2
    const rowEnd = halfRow ? read.grid.left + half : read.grid.right
    for (const top of new Set(read.cards.map((card) => card.top))) {
      const row = read.cards.filter((card) => card.top === top)
      const left = Math.min(...row.map((card) => card.left))
      const right = Math.max(...row.map((card) => card.right))
      if (Math.abs(left - read.grid.left) > 0.5 || Math.abs(right - rowEnd) > 0.5) {
        const place = halfRow ? 'take half the grid' : 'fill the grid'
        say(`the row of ${row.map(({ label }) => label).join(' and ')} does not ${place}`)
      }
    }
    for (const { label, overflow, rows } of read.cards) {
      if (overflow > 0) say(`${label} runs ${overflow}px past its card`)
      if (rows.length !== years) say(`${label} has ${rows.length} years, not ${years}`)
      // A card's bars share one scale from zero, or from its lowest year when one fell below zero,
      // as the sample channel's first year of net subscribers did.
      const lowest = Math.min(0, ...rows.map(({ value }) => value))
      const scale = Math.max(...rows.map(({ value }) => value), 0) - lowest
      for (const { year, value, plot, start, width, zero, filled, weight } of rows) {
        if (start === null || width === null) {
          say(`${label} draws no bar for ${year}`)
          continue
        }
        const from = ((Math.min(value, 0) - lowest) / scale) * plot
        // A bar is never thinner than 2px, so a small year still shows.
        const share = Math.max(2, (Math.abs(value) / scale) * plot)
        if (Math.abs(start - from) > 0.5 || Math.abs(width - share) > 1) {
          say(`${label}'s ${year} bar runs ${width}px from ${start}px, not ${share}px from ${from}`)
        }
        const zeroAt = lowest < 0 ? (-lowest / scale) * plot : null
        if ((zero === null) !== (zeroAt === null) || Math.abs((zero ?? 0) - (zeroAt ?? 0)) > 0.5) {
          say(`${label}'s ${year} marks zero at ${zero}px, not ${zeroAt}px`)
        }
        if (filled !== (year === selected) || weight > 400 !== (year === selected)) {
          say(
            `${label}'s ${year} is not marked as ${year === selected ? 'selected' : 'the others are'}`,
          )
        }
      }
    }
  }

  // stillstats#249: in Everything in light mode at 1440px, Last 28 days under Week on the sample
  // channel runs from Wednesday 16 September to Tuesday 13 October, so its first week holds 5 of its
  // 7 days and its last 2. On the engaged views chart, Chrome draws the engaged views line's segment
  // into the last week dashed, ending at the plot's right edge, and the segment before it solid.
  await walk(
    'state: under Week on Last 28 days, the segment into a partial last week is dashed',
    () =>
      withFlags({}, async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
        await goTo({ path: '/app/?window=last28&group=week', page: false })
        const plot = `document.querySelector('.metric-chart .cursor-plot-chart svg')`
        await waitFor(
          `(${plot}?.querySelectorAll('path, polyline').length ?? 0) > 0`,
          'The engaged views chart drew no line under Week',
        )
        const segments = (await evaluate(`(() => {
        const svg = ${plot}
        const box = svg.getBoundingClientRect()
        const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
        const probe = document.createElement('span')
        probe.style.color = accent
        document.body.append(probe)
        const accentColour = getComputedStyle(probe).color
        probe.remove()
        return [...svg.querySelectorAll('path, polyline')]
          .filter((line) => getComputedStyle(line).stroke === accentColour)
          .map((line) => {
            const shape = line.getBoundingClientRect()
            return {
              dash: getComputedStyle(line).strokeDasharray,
              left: shape.left - box.left,
              right: shape.right - box.left,
              width: box.width,
            }
          })
      })()`)) as { dash: string; left: number; right: number; width: number }[]
        const into = segments.filter(({ right, width }) => Math.abs(right - width) < 2)
        const dashedIntoLast = into.some(({ dash }) => dash !== 'none' && dash !== '')
        const solidIntoLast = into.some(({ dash }) => dash === 'none' || dash === '')
        if (!dashedIntoLast || solidIntoLast) {
          throw new Error(
            `The engaged views line's pieces under Week: ${JSON.stringify(segments)}, none dashed into the last week alone`,
          )
        }
        if (
          !segments.some(
            ({ dash, right, width }) => (dash === 'none' || dash === '') && right < width - 2,
          )
        ) {
          throw new Error(
            `The engaged views line has no solid piece under Week: ${JSON.stringify(segments)}`,
          )
        }
      }),
  )

  // stillstats#499: the date range picker opened by a real press on the date range field, in light
  // and dark mode at 1440x900, 375x812 and 375x667, and in light mode at 720x450 (1440x900 at 200%
  // zoom). The sample channel runs from 19 August 2024 to 13 October 2026, so the year of months
  // opens on 2026 with ten months to press. At 720x450 the picker opens its sheet (stillstats#608),
  // laid out inside as the panel is from 40rem wide. Each fails when the year of months does not
  // sit beside Recent from 40rem wide or below it on a phone, when its four columns run past the
  // choices' box or cut a month's text, when the heading, Close or the two action rows are off the
  // screen with the page at its top, or when a real Tab from the last Recent row does not go through
  // the year's arrows, each month the channel has days in, and the three year buttons, in that
  // order, to Custom range. Each also fails, as the direction C prototype lays them out
  // (stillstats#526), when the year on view's dates do not sit on its name's row, right of the
  // name and inside its button, or when Custom range and After publish do not sit side by side,
  // each with its name and chevron, and from 40rem wide its icon, inside its own button and
  // its name not cut, or when the Recent rows from 40rem wide do not fill the column beside
  // the year, or when the 375x812 sheet needs a scroll to show every choice. Then at
  // 1440x900 a real press on "Previous year" and on November puts
  // November 2025 in the address and the field. Then stillstats#498's three steps happy-dom cannot
  // hold: a second real press on the field closes the panel, a real Tab past its last control
  // closes it and moves focus on to the bar, and the phone sheet keeps focus inside it through
  // forty real Tabs.
  const pickerPanel = `document.querySelector('[data-slot="date-range-panel"], [data-slot="date-range-sheet"]')`
  const pickerField = `document.querySelector('[data-slot="date-range-trigger"]')`

  /**
   * Opens the picker with a real press on its field, and waits for `shown`, by default its year of
   * months.
   */
  async function openPickerByPress(
    where: string,
    shown = { slot: 'picker-year', name: 'year of months' },
  ): Promise<void> {
    await waitFor(`${pickerField} !== null`, `In ${where} no date range field`)
    const field = (await evaluate(`(() => {
      const box = ${pickerField}.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    })()`)) as { x: number; y: number }
    await pressAt(field.x, field.y)
    await waitFor(
      `${pickerPanel}?.querySelector('[data-slot="${shown.slot}"]') != null`,
      `In ${where} a press on the date range field opened no ${shown.name}`,
    )
    await waitFor(
      `${pickerPanel}?.contains(document.activeElement) === true`,
      `In ${where} the picker opened without taking focus`,
    )
  }

  /**
   * Runs `act` with the page's locale en-GB, so the spoken dates are the approved examples'
   * (stillstats#493, Decisions, item 3).
   */
  const withPicker = (act: () => Promise<void>) =>
    withFlags({}, async () => {
      await send('Emulation.setLocaleOverride', { locale: 'en-GB' })
      try {
        await act()
      } finally {
        await send('Emulation.setLocaleOverride', {})
      }
    })

  const pickerSizes = [
    { name: '1440x900', size: wideAt(1440), mobile: false, schemes: ['light', 'dark'] },
    {
      name: '375x812',
      size: { width: 375, height: 812, deviceScaleFactor: 2 },
      mobile: true,
      schemes: ['light', 'dark'],
    },
    {
      name: '375x667',
      size: { width: 375, height: 667, deviceScaleFactor: 2 },
      mobile: true,
      schemes: ['light', 'dark'],
    },
    {
      name: '720x450',
      size: { width: 720, height: 450, deviceScaleFactor: 2 },
      mobile: false,
      schemes: ['light'],
    },
  ] as const
  const expectedTabOrder = [
    'button Previous year',
    'button Next year',
    ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September'].map(
      (month) => `button ${month} 2026`,
    ),
    'button 1 to 13 October 2026',
    'button 2026 to date, 1 January to 13 October 2026',
    'button All of 2025',
    'button 19 August to 31 December 2024',
    'button Custom range',
  ]
  for (const { name, size, mobile, schemes } of pickerSizes) {
    for (const scheme of schemes) {
      await walk(`state: the year of months at ${name} in ${scheme} mode`, () =>
        withPicker(async () => {
          const where = `${scheme} mode at ${name}`
          await send('Emulation.setDeviceMetricsOverride', { ...size, mobile })
          await send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-color-scheme', value: scheme }],
          })
          try {
            await goTo({ path: '/app/?window=last28', page: false })
            await openPickerByPress(where)
            const read = (await evaluate(`(() => {
              const panel = ${pickerPanel}
              const box = (element) => {
                const rect = element.getBoundingClientRect()
                return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
              }
              const recent = panel.querySelector('[data-slot="picker-recent"]')
              const year = panel.querySelector('[data-slot="picker-year"]')
              const scroll = panel.querySelector('[data-slot="picker-scroll"]')
              const months = [...panel.querySelectorAll('[data-slot="picker-months"] button')]
              const cut = [...panel.querySelectorAll('[data-slot="picker-months"] button span, [data-slot="picker-year-buttons"] button span')]
                .filter((span) => !span.querySelector('span') && span.scrollWidth > span.clientWidth + 0.5)
                .map((span) => span.textContent)
              const onScreen = (element) => {
                const rect = element.getBoundingClientRect()
                return rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth
              }
              const actions = [...panel.querySelectorAll('[data-slot="picker-actions"] button')]
              return {
                recent: box(recent),
                year: box(year),
                scroll: { ...box(scroll), clientWidth: scroll.clientWidth, scrollWidth: scroll.scrollWidth, clientHeight: scroll.clientHeight, scrollHeight: scroll.scrollHeight },
                lastRecentRow: (() => {
                  const rows = recent.querySelectorAll('button')
                  return box(rows[rows.length - 1])
                })(),
                rowTops: [0, 4, 8].map((first) => months.slice(first, first + 4).map((cell) => Math.round(cell.getBoundingClientRect().top))),
                lastCellRight: Math.max(...months.map((cell) => cell.getBoundingClientRect().right)),
                cut,
                headingOnScreen: onScreen(panel.querySelector('h2')),
                closeOnScreen: onScreen(panel.querySelector('button[aria-label="Close date range"]')),
                actions: actions.length,
                actionsOnScreen: actions.every(onScreen),
                panel: box(panel),
                yearOnScreen: onScreen(year.querySelector('[data-slot="picker-year-heading"]')),
                shownYear: (() => {
                  const button = panel.querySelector('[data-slot="picker-year-buttons"] > button')
                  const label = button?.querySelector('[data-slot="picker-year-label"]')
                  const dates = button?.querySelector('[data-slot="picker-year-dates"]')
                  if (!label || !dates) return null
                  return { button: box(button), label: box(label), dates: box(dates) }
                })(),
                actionParts: actions.map((action) => ({
                  button: box(action),
                  parts: [...action.querySelectorAll('svg, [data-slot="picker-row-label"]')]
                    .map(box)
                    .filter((part) => part.right > part.left),
                  labelCut: (() => {
                    const label = action.querySelector('[data-slot="picker-row-label"]')
                    return !label || label.scrollWidth > label.clientWidth + 0.5
                  })(),
                })),
              }
            })()`)) as {
              recent: { left: number; top: number; right: number; bottom: number }
              year: { left: number; top: number; right: number; bottom: number }
              scroll: {
                left: number
                right: number
                top: number
                bottom: number
                clientWidth: number
                scrollWidth: number
                clientHeight: number
                scrollHeight: number
              }
              lastRecentRow: { left: number; top: number; right: number; bottom: number }
              rowTops: number[][]
              lastCellRight: number
              cut: string[]
              headingOnScreen: boolean
              closeOnScreen: boolean
              actions: number
              actionsOnScreen: boolean
              panel: { left: number; top: number; right: number; bottom: number }
              yearOnScreen: boolean
              shownYear: {
                button: { left: number; top: number; right: number; bottom: number }
                label: { left: number; top: number; right: number; bottom: number }
                dates: { left: number; top: number; right: number; bottom: number }
              } | null
              actionParts: {
                button: { left: number; top: number; right: number; bottom: number }
                parts: { left: number; top: number; right: number; bottom: number }[]
                labelCut: boolean
              }[]
            }
            const beside =
              read.year.left >= read.recent.right && Math.abs(read.year.top - read.recent.top) < 2
            const below = read.year.top >= read.recent.bottom
            if (mobile ? !below : !beside) {
              throw new Error(
                `In ${where} the year of months is not ${mobile ? 'below' : 'beside'} Recent: ${JSON.stringify({ recent: read.recent, year: read.year })}`,
              )
            }
            const fourColumns = read.rowTops.every(
              (row) => row.length === 4 && row.every((top) => top === row[0]),
            )
            if (
              !fourColumns ||
              read.lastCellRight > read.scroll.right ||
              read.scroll.scrollWidth > read.scroll.clientWidth ||
              read.cut.length > 0
            ) {
              throw new Error(
                `In ${where} the four columns do not fit: ${JSON.stringify({ rowTops: read.rowTops, lastCellRight: read.lastCellRight, scroll: read.scroll, cut: read.cut })}`,
              )
            }
            if (
              !read.headingOnScreen ||
              !read.closeOnScreen ||
              read.actions !== 2 ||
              !read.actionsOnScreen
            ) {
              throw new Error(
                `In ${where} the heading, Close or the two actions are off the screen: ${JSON.stringify(read)}`,
              )
            }
            const inside = (
              part: { left: number; top: number; right: number; bottom: number },
              outer: { left: number; top: number; right: number; bottom: number },
            ) =>
              part.left >= outer.left - 0.5 &&
              part.right <= outer.right + 0.5 &&
              part.top >= outer.top - 0.5 &&
              part.bottom <= outer.bottom + 0.5
            // On the desktop panel the Recent rows share the year's height, so the last one ends where
            // the column does. At 375x812 the sheet holds every choice with nothing to scroll.
            if (!mobile && Math.abs(read.lastRecentRow.bottom - read.recent.bottom) > 1) {
              throw new Error(
                `In ${where} the Recent rows do not fill the column beside the year: ${JSON.stringify({ recent: read.recent, lastRow: read.lastRecentRow })}`,
              )
            }
            if (name === '375x812' && read.scroll.scrollHeight > read.scroll.clientHeight) {
              throw new Error(
                `In ${where} the sheet does not fit the screen: its choices need ${read.scroll.scrollHeight}px in ${read.scroll.clientHeight}px`,
              )
            }
            const [custom, afterPublish] = read.actionParts
            const sideBySide =
              custom !== undefined &&
              afterPublish !== undefined &&
              Math.abs(custom.button.top - afterPublish.button.top) < 1 &&
              afterPublish.button.left >= custom.button.right
            // The icon before each name shows on the desktop panel and not in the phone sheet.
            const actionsWhole = read.actionParts.every(
              ({ button, parts, labelCut }) =>
                parts.length === (mobile ? 2 : 3) &&
                !labelCut &&
                parts.every((part) => inside(part, button)),
            )
            if (!sideBySide || !actionsWhole) {
              throw new Error(
                `In ${where} Custom range and After publish are not side by side, each whole with ${mobile ? 'no icon' : 'its icon'}: ${JSON.stringify(read.actionParts)}`,
              )
            }
            const datesRight =
              read.shownYear !== null &&
              read.shownYear.dates.left >= read.shownYear.label.right &&
              read.shownYear.dates.top < read.shownYear.label.bottom &&
              read.shownYear.dates.bottom > read.shownYear.label.top &&
              inside(read.shownYear.dates, read.shownYear.button)
            if (!datesRight) {
              throw new Error(
                `In ${where} the year on view's dates are not on its name's row, right of it: ${JSON.stringify(read.shownYear)}`,
              )
            }
            console.log(
              `stillstats#499 ${where}: panel ${Math.round(read.panel.right - read.panel.left)}x${Math.round(read.panel.bottom - read.panel.top)} at top ${Math.round(read.panel.top)}, choices' scroll box ${read.scroll.clientHeight}px tall, year heading ${read.yearOnScreen ? 'on' : 'off'} screen before scrolling`,
            )

            await evaluate(`(() => {
              const rows = ${pickerPanel}.querySelectorAll('[data-slot="picker-recent"] button')
              rows[rows.length - 1].focus()
            })()`)
            const order: string[] = []
            for (let tab = 0; tab < expectedTabOrder.length; tab++) {
              await pressKey('Tab', 9)
              order.push(await focusedRoleAndName())
            }
            if (JSON.stringify(order) !== JSON.stringify(expectedTabOrder)) {
              throw new Error(
                `In ${where} Tab from the last Recent row goes ${JSON.stringify(order)}`,
              )
            }
          } finally {
            await send('Emulation.setEmulatedMedia', {
              features: [{ name: 'prefers-color-scheme', value: walkModes[0].colorScheme }],
            })
          }
        }),
      )
    }
  }

  // stillstats#608: in light mode, the picker opened by a real press on the date range field opens
  // its phone sheet on a phone held sideways (667x375, 812x375, 844x390) and on a 1440x900 window
  // at 200% zoom (720x450), and its desktop panel at 1440x900, 1280x720 and 1024x768. Each fails
  // when the other one opens. In the sheet each fails when the sheet does not rest on the screen's
  // bottom inside the screen, when the choices' box does not reach from the heading's row down to
  // the actions, when the choices scroll in a sheet shorter than four fifths of the screen, or when
  // the heading and Close, and in Custom range the heading, Back and Close, are not whole on the
  // screen and on top under their centres, or when a real press on Back does not go back and a real
  // press on Close does not close the sheet. On the panel each fails when its choices need a scroll.
  const shortScreenSizes = [
    {
      name: '667x375',
      size: { width: 667, height: 375, deviceScaleFactor: 2 },
      mobile: true,
      sheet: true,
    },
    {
      name: '812x375',
      size: { width: 812, height: 375, deviceScaleFactor: 3 },
      mobile: true,
      sheet: true,
    },
    {
      name: '844x390',
      size: { width: 844, height: 390, deviceScaleFactor: 3 },
      mobile: true,
      sheet: true,
    },
    {
      name: '720x450',
      size: { width: 720, height: 450, deviceScaleFactor: 2 },
      mobile: false,
      sheet: true,
    },
    { name: '1440x900', size: wideAt(1440), mobile: false, sheet: false },
    {
      name: '1280x720',
      size: { width: 1280, height: 720, deviceScaleFactor: 1 },
      mobile: false,
      sheet: false,
    },
    {
      name: '1024x768',
      size: { width: 1024, height: 768, deviceScaleFactor: 1 },
      mobile: false,
      sheet: false,
    },
  ] as const
  /** Each named control's box, and whether it is whole on the screen and on top under its centre. */
  const reachableIn = (names: string[]) =>
    evaluate(`(() => {
      const popup = ${pickerPanel}
      const named = {
        heading: popup.querySelector('h2'),
        back: popup.querySelector('button[aria-label="Back to date ranges"]'),
        close: popup.querySelector('button[aria-label="Close date range"]'),
      }
      return Object.fromEntries(${JSON.stringify(names)}.map((name) => {
        const element = named[name]
        if (!element) return [name, null]
        const r = element.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return [name, {
          whole: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.height > 0,
          onTop: hit !== null && element.contains(hit),
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        }]
      }))
    })()`) as Promise<
      Record<string, { whole: boolean; onTop: boolean; x: number; y: number } | null>
    >
  const unreachable = (read: Record<string, { whole: boolean; onTop: boolean } | null>) =>
    Object.entries(read)
      .filter(([, control]) => control === null || !control.whole || !control.onTop)
      .map(([name]) => name)
  for (const { name, size, mobile, sheet } of shortScreenSizes) {
    await walk(
      `state: the picker opens as the ${sheet ? 'sheet' : 'panel'} at ${name} (stillstats#608)`,
      () =>
        withPicker(async () => {
          const where = `light mode at ${name}`
          await send('Emulation.setDeviceMetricsOverride', { ...size, mobile })
          await goTo({ path: '/app/?window=last28', page: false })
          await openPickerByPress(where)
          const read = (await evaluate(`(() => {
          const popup = ${pickerPanel}
          const box = (element) => {
            const r = element.getBoundingClientRect()
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
          }
          const scroll = popup.querySelector('[data-slot="picker-scroll"]')
          return {
            slot: popup.getAttribute('data-slot'),
            popup: box(popup),
            header: box(popup.querySelector('.date-picker-header')),
            scroll: { ...box(scroll), clientHeight: scroll.clientHeight, scrollHeight: scroll.scrollHeight },
            actions: box(popup.querySelector('[data-slot="picker-actions"]')),
            screen: { width: innerWidth, height: innerHeight },
          }
        })()`)) as {
            slot: string
            popup: Edges
            header: Edges
            scroll: Edges & { clientHeight: number; scrollHeight: number }
            actions: Edges
            screen: { width: number; height: number }
          }
          const expected = sheet ? 'date-range-sheet' : 'date-range-panel'
          console.log(
            `stillstats#608 ${where}: ${read.slot === 'date-range-sheet' ? 'sheet' : 'panel'} ${Math.round(read.popup.right - read.popup.left)}x${Math.round(read.popup.bottom - read.popup.top)} at top ${Math.round(read.popup.top)}, choices' box ${read.scroll.clientHeight}px tall holding ${read.scroll.scrollHeight}px`,
          )
          if (read.slot !== expected) {
            throw new Error(
              `In ${where} the picker opened as ${read.slot}, not ${expected}, with its choices in ${read.scroll.clientHeight}px`,
            )
          }
          const scrolls = read.scroll.scrollHeight > read.scroll.clientHeight + 1
          if (!sheet) {
            if (scrolls) {
              throw new Error(
                `In ${where} the panel's choices need ${read.scroll.scrollHeight}px in ${read.scroll.clientHeight}px`,
              )
            }
            return
          }
          const insideScreen =
            read.popup.left >= -0.5 &&
            read.popup.right <= read.screen.width + 0.5 &&
            read.popup.top >= -0.5 &&
            Math.abs(read.popup.bottom - read.screen.height) <= 1
          if (!insideScreen) {
            throw new Error(
              `In ${where} the sheet does not rest on the screen's bottom: ${JSON.stringify(read)}`,
            )
          }
          const fills =
            Math.abs(read.scroll.top - read.header.bottom) <= 1 &&
            Math.abs(read.scroll.bottom - read.actions.top) <= 1
          const tall = read.popup.bottom - read.popup.top >= (read.screen.height * 4) / 5
          if (!fills || (scrolls && !tall)) {
            throw new Error(
              `In ${where} the sheet's choices do not use its height: ${JSON.stringify(read)}`,
            )
          }
          const main = await reachableIn(['heading', 'close'])
          if (unreachable(main).length > 0) {
            throw new Error(
              `In ${where} the sheet's ${unreachable(main).join(' and ')} cannot be reached: ${JSON.stringify(main)}`,
            )
          }
          const custom = await centreOf(await control('button', 'Custom range'))
          await pressAt(custom.x, custom.y)
          await waitFor(
            `${pickerPanel}?.querySelector('button[aria-label="Back to date ranges"]') != null`,
            `In ${where} a press on Custom range showed no Back`,
          )
          const inCustom = await reachableIn(['heading', 'back', 'close'])
          if (unreachable(inCustom).length > 0) {
            throw new Error(
              `In ${where} Custom range's ${unreachable(inCustom).join(' and ')} cannot be reached: ${JSON.stringify(inCustom)}`,
            )
          }
          const back = inCustom.back as { x: number; y: number }
          await pressAt(back.x, back.y)
          await waitFor(
            `${pickerPanel}?.querySelector('[data-slot="picker-year"]') != null && ${pickerPanel}?.querySelector('button[aria-label="Back to date ranges"]') == null`,
            `In ${where} a press on Back did not go back to the choices`,
          )
          const close = (await reachableIn(['close'])).close as { x: number; y: number }
          await pressAt(close.x, close.y)
          await waitFor(
            `${pickerPanel} === null`,
            `In ${where} a press on Close left the sheet open`,
          )
        }),
    )
  }

  // stillstats#529: in light mode at 1440x900 and 375x812, with every API answer that carries the
  // channel's bounds rewritten to a creation day of 8 March 2021, so the channel has six years, the
  // picker opened by a real press and browsed back by real presses on "Previous year" to 2021, its
  // first year. Each fails when the year buttons are not Part of 2021 as a full-width row over 2026
  // to date as a full-width row over the pair of 2025 and 2024, when a full-width row's dates do
  // not sit on its name's row, right of the name and inside its button, when the pair is not side
  // by side under them, when a button's or a month's text is cut or the four columns run past the
  // choices' box, when the heading, Close or the two actions are off the screen, when on the
  // desktop panel the year of months is not beside Recent or Recent's rows do not fill its column,
  // when the last year button cannot scroll whole into the choices' box, or when a real Tab from
  // the last Recent row does not go through the arrows, 2021's months from March, the four year
  // buttons and on to Custom range, in that order. The sheet at 375x812 may scroll in this state.
  type Edges = { left: number; top: number; right: number; bottom: number }
  const olderCreationDay = '2021-03-08'
  let rewriteBounds = false
  listen(({ method, params }) => {
    if (!rewriteBounds || method !== 'Fetch.requestPaused') return
    const { requestId, responseStatusCode, responseHeaders } = params as {
      requestId: string
      responseStatusCode?: number
      responseHeaders?: { name: string; value: string }[]
    }
    if (responseStatusCode === undefined) return
    void (async () => {
      const { body, base64Encoded } = (await send('Fetch.getResponseBody', { requestId })) as {
        body: string
        base64Encoded: boolean
      }
      const text = base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body
      let answer: unknown
      try {
        answer = JSON.parse(text)
      } catch {
        answer = null
      }
      if (answer === null || typeof answer !== 'object' || !('creationDay' in answer)) {
        await send('Fetch.continueResponse', { requestId })
        return
      }
      await send('Fetch.fulfillRequest', {
        requestId,
        responseCode: responseStatusCode,
        responseHeaders: (responseHeaders ?? []).filter(
          ({ name }) => !['content-length', 'content-encoding'].includes(name.toLowerCase()),
        ),
        body: Buffer.from(JSON.stringify({ ...answer, creationDay: olderCreationDay })).toString(
          'base64',
        ),
      })
    })()
  })
  const expectedFirstYearTabOrder = [
    'button Previous year',
    'button Next year',
    'button 8 to 31 March 2021',
    ...[
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ].map((month) => `button ${month} 2021`),
    'button Part of 2021, 8 March to 31 December 2021',
    'button 2026 to date, 1 January to 13 October 2026',
    'button All of 2025',
    'button All of 2024',
    'button Custom range',
  ]
  for (const { name, size, mobile } of pickerSizes.filter(({ name }) =>
    ['1440x900', '375x812'].includes(name),
  )) {
    await walk(`state: browsed back to a six-year channel's first year at ${name}`, () =>
      withPicker(async () => {
        const where = `light mode at ${name} browsed back to 2021`
        await send('Emulation.setDeviceMetricsOverride', { ...size, mobile })
        rewriteBounds = true
        await send('Fetch.enable', {
          patterns: [{ urlPattern: '*/api/channels/*', requestStage: 'Response' }],
        })
        try {
          await goTo({ path: '/app/?window=last28', page: false })
          await openPickerByPress(where)
          for (const year of [2025, 2024, 2023, 2022, 2021]) {
            const previous = await centreOf(await control('button', 'Previous year'))
            await pressAt(previous.x, previous.y)
            await waitFor(
              `${pickerPanel}?.querySelector('[data-slot="picker-year-heading"]')?.textContent === '${year}'`,
              `In ${where} Previous year did not show ${year}`,
            )
          }
          const read = (await evaluate(`(() => {
            const panel = ${pickerPanel}
            const box = (element) => {
              const rect = element.getBoundingClientRect()
              return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
            }
            const onScreen = (element) => {
              const rect = element.getBoundingClientRect()
              return rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth
            }
            const recent = panel.querySelector('[data-slot="picker-recent"]')
            const rows = recent.querySelectorAll('button')
            const scroll = panel.querySelector('[data-slot="picker-scroll"]')
            const buttons = panel.querySelector('[data-slot="picker-year-buttons"]')
            const months = [...panel.querySelectorAll('[data-slot="picker-months"] button')]
            const wide = [...buttons.querySelectorAll(':scope > button')].map((button) => {
              const label = button.querySelector('[data-slot="picker-year-label"]')
              const dates = button.querySelector('[data-slot="picker-year-dates"]')
              return { label: label?.textContent ?? null, button: box(button), name: label && box(label), dates: dates && box(dates) }
            })
            const pair = [...buttons.querySelectorAll('.date-picker-years-pair > button')].map((button) => ({
              label: button.querySelector('[data-slot="picker-year-label"]')?.textContent ?? null,
              button: box(button),
            }))
            const cut = [...panel.querySelectorAll('[data-slot="picker-months"] button span, [data-slot="picker-year-buttons"] button span')]
              .filter((span) => !span.querySelector('span') && span.scrollWidth > span.clientWidth + 0.5)
              .map((span) => span.textContent)
            const actions = [...panel.querySelectorAll('[data-slot="picker-actions"] button')]
            const last = buttons.querySelectorAll('button')
            last[last.length - 1].scrollIntoView({ block: 'nearest' })
            const port = scroll.getBoundingClientRect()
            const lastBox = last[last.length - 1].getBoundingClientRect()
            const read = {
              recent: box(recent),
              lastRecentRow: box(rows[rows.length - 1]),
              year: box(panel.querySelector('[data-slot="picker-year"]')),
              buttons: box(buttons),
              wide,
              pair,
              cut,
              rowTops: [0, 4, 8].map((first) => months.slice(first, first + 4).map((cell) => Math.round(cell.getBoundingClientRect().top))),
              lastCellRight: Math.max(...months.map((cell) => cell.getBoundingClientRect().right)),
              scroll: { right: port.right, clientWidth: scroll.clientWidth, scrollWidth: scroll.scrollWidth, scrollHeight: scroll.scrollHeight, clientHeight: scroll.clientHeight },
              lastWhole: lastBox.top >= port.top - 0.5 && lastBox.bottom <= port.top + scroll.clientTop + scroll.clientHeight + 0.5,
              headingOnScreen: onScreen(panel.querySelector('h2')),
              closeOnScreen: onScreen(panel.querySelector('button[aria-label="Close date range"]')),
              actions: actions.length,
              actionsOnScreen: actions.every(onScreen),
            }
            scroll.scrollTop = 0
            return read
          })()`)) as {
            recent: Edges
            lastRecentRow: Edges
            year: Edges
            buttons: Edges
            wide: { label: string | null; button: Edges; name: Edges | null; dates: Edges | null }[]
            pair: { label: string | null; button: Edges }[]
            cut: string[]
            rowTops: number[][]
            lastCellRight: number
            scroll: {
              right: number
              clientWidth: number
              scrollWidth: number
              scrollHeight: number
              clientHeight: number
            }
            lastWhole: boolean
            headingOnScreen: boolean
            closeOnScreen: boolean
            actions: number
            actionsOnScreen: boolean
          }
          const [extra, latest] = read.wide
          const [first, second] = read.pair
          const fullWidth = (part: Edges) =>
            Math.abs(part.left - read.buttons.left) < 1 &&
            Math.abs(part.right - read.buttons.right) < 1
          const datesRight = ({ button, name, dates }: (typeof read.wide)[number]) =>
            name !== null &&
            dates !== null &&
            dates.left >= name.right &&
            dates.top < name.bottom &&
            dates.bottom > name.top &&
            dates.left >= button.left - 0.5 &&
            dates.right <= button.right + 0.5
          const stacked =
            read.wide.length === 2 &&
            read.pair.length === 2 &&
            extra?.label === 'Part of 2021' &&
            latest?.label === '2026 to date' &&
            first?.label === '2025' &&
            second?.label === '2024' &&
            read.wide.every(({ button }) => fullWidth(button)) &&
            read.wide.every(datesRight) &&
            latest.button.top >= extra.button.bottom &&
            first.button.top >= latest.button.bottom &&
            Math.abs(first.button.top - second.button.top) < 1 &&
            second.button.left >= first.button.right
          if (!stacked) {
            throw new Error(
              `In ${where} the year buttons are not Part of 2021 over 2026 to date over 2025 and 2024: ${JSON.stringify({ wide: read.wide, pair: read.pair, buttons: read.buttons })}`,
            )
          }
          const fourColumns = read.rowTops.every(
            (row) => row.length === 4 && row.every((top) => top === row[0]),
          )
          if (
            !fourColumns ||
            read.lastCellRight > read.scroll.right ||
            read.scroll.scrollWidth > read.scroll.clientWidth ||
            read.cut.length > 0
          ) {
            throw new Error(
              `In ${where} the four columns or the year buttons do not fit: ${JSON.stringify({ rowTops: read.rowTops, lastCellRight: read.lastCellRight, scroll: read.scroll, cut: read.cut })}`,
            )
          }
          if (
            !read.headingOnScreen ||
            !read.closeOnScreen ||
            read.actions !== 2 ||
            !read.actionsOnScreen ||
            !read.lastWhole
          ) {
            throw new Error(
              `In ${where} the heading, Close, the two actions or the last year button are out of reach: ${JSON.stringify(read)}`,
            )
          }
          if (
            !mobile &&
            (read.year.left < read.recent.right ||
              Math.abs(read.year.top - read.recent.top) >= 2 ||
              Math.abs(read.lastRecentRow.bottom - read.recent.bottom) > 1)
          ) {
            throw new Error(
              `In ${where} the year of months is not beside Recent, or Recent's rows do not fill its column: ${JSON.stringify({ recent: read.recent, lastRow: read.lastRecentRow, year: read.year })}`,
            )
          }
          console.log(
            `stillstats#529 ${where}: choices' scroll box ${read.scroll.clientHeight}px tall holding ${read.scroll.scrollHeight}px`,
          )

          await evaluate(`(() => {
            const rows = ${pickerPanel}.querySelectorAll('[data-slot="picker-recent"] button')
            rows[rows.length - 1].focus()
          })()`)
          const order: string[] = []
          for (let tab = 0; tab < expectedFirstYearTabOrder.length; tab++) {
            await pressKey('Tab', 9)
            order.push(await focusedRoleAndName())
          }
          if (JSON.stringify(order) !== JSON.stringify(expectedFirstYearTabOrder)) {
            throw new Error(
              `In ${where} Tab from the last Recent row goes ${JSON.stringify(order)}`,
            )
          }
        } finally {
          rewriteBounds = false
        }
      }),
    )
  }

  type Ring = { name: string; ring: number; past: number }

  /**
   * The focused control's name, its focus ring's reach past its border box, and how far that ring
   * runs past the choices' scroll box on its furthest side; null when focus is outside that box.
   */
  const focusedRing = async () =>
    (await evaluate(`(() => {
      const scroll = ${pickerPanel}.querySelector('[data-slot="picker-scroll"]')
      const focused = document.activeElement
      if (!scroll.contains(focused)) return null
      const style = getComputedStyle(focused)
      const ring =
        style.outlineStyle === 'none'
          ? 0
          : parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset))
      const box = focused.getBoundingClientRect()
      const port = scroll.getBoundingClientRect()
      const top = port.top + scroll.clientTop
      const left = port.left + scroll.clientLeft
      return {
        name: focused.getAttribute('aria-label') ?? focused.textContent.trim(),
        ring,
        past: Math.max(
          top - (box.top - ring),
          box.bottom + ring - (top + scroll.clientHeight),
          left - (box.left - ring),
          box.right + ring - (left + scroll.clientWidth),
        ),
      }
    })()`)) as Ring | null

  // stillstats#529: in light mode in the phone sheet at 375x812, 375x667 and 720x450 (its sheet
  // since stillstats#608), with the channel's creation day rewritten to 8 March 2021 as above, the picker
  // opened by a real press and browsed back by real presses on "Previous year" to 2021, so its extra
  // year button makes the choices' box scroll. Each fails when that box does not scroll, when real
  // Tabs from the first Recent row down to the actions and real Shift+Tabs back up out of the box
  // scroll a control there so its focus ring runs past that box on any side, or when none shows a
  // ring.
  for (const { name, size, mobile } of [
    { name: '375x812', size: { width: 375, height: 812, deviceScaleFactor: 2 }, mobile: true },
    { name: '375x667', size: { width: 375, height: 667, deviceScaleFactor: 2 }, mobile: true },
    { name: '720x450', size: { width: 720, height: 450, deviceScaleFactor: 1 }, mobile: false },
  ]) {
    await walk(
      `state: browsed back to 2021, Tab and Shift+Tab show whole focus rings at ${name}`,
      () =>
        withPicker(async () => {
          const where = `light mode at ${name} browsed back to 2021`
          await send('Emulation.setDeviceMetricsOverride', { ...size, mobile })
          rewriteBounds = true
          await send('Fetch.enable', {
            patterns: [{ urlPattern: '*/api/channels/*', requestStage: 'Response' }],
          })
          try {
            await goTo({ path: '/app/?window=last28', page: false })
            await openPickerByPress(where)
            for (const year of [2025, 2024, 2023, 2022, 2021]) {
              const button = await control('button', 'Previous year')
              await on(button, "function () { this.scrollIntoView({ block: 'center' }) }")
              const previous = await centreOf(button)
              await pressAt(previous.x, previous.y)
              await waitFor(
                `${pickerPanel}?.querySelector('[data-slot="picker-year-heading"]')?.textContent === '${year}'`,
                `In ${where} Previous year did not show ${year}`,
              )
            }
            const scroll = (await evaluate(`(() => {
            const scroll = ${pickerPanel}.querySelector('[data-slot="picker-scroll"]')
            scroll.scrollTop = 0
            ${pickerPanel}.querySelector('[data-slot="picker-recent"] button').focus()
            return { scrollHeight: scroll.scrollHeight, clientHeight: scroll.clientHeight }
          })()`)) as { scrollHeight: number; clientHeight: number }
            if (scroll.scrollHeight <= scroll.clientHeight) {
              throw new Error(
                `In ${where} the choices' box does not scroll: ${JSON.stringify(scroll)}`,
              )
            }
            const rings: (Ring & { key: string })[] = []
            for (const key of ['Tab', 'Shift+Tab']) {
              for (let press = 0; press < 40; press++) {
                await pressKey('Tab', 9, { modifiers: key === 'Tab' ? 0 : 8 })
                const ring = await focusedRing()
                if (!ring) break
                rings.push({ key, ...ring })
              }
            }
            const cut = rings.filter(({ past }) => past > 0.5)
            if (!rings.some(({ ring }) => ring > 0) || cut.length > 0) {
              throw new Error(
                `In ${where} a focus ring runs past the choices' box, or none shows: ${JSON.stringify(cut.length > 0 ? cut : rings)}`,
              )
            }
          } finally {
            rewriteBounds = false
          }
        }),
    )
  }

  // stillstats#526: in the phone sheet at 375x812 and 375x667, in light mode, After publish's list,
  // which the picker opens on for First 7 days, and Custom range's calendar, opened by a real press
  // on Custom range, start at the top of the choices' scroll box. Each fails when a control there
  // that real Tabs reach shows its focus ring past that box on any side, or when none shows a ring.
  for (const height of [812, 667]) {
    await walk(
      `state: After publish and Custom range show whole focus rings at 375x${height}`,
      () =>
        withPicker(async () => {
          await send('Emulation.setDeviceMetricsOverride', {
            width: 375,
            height,
            deviceScaleFactor: 2,
            mobile: true,
          })
          for (const view of ['After publish', 'Custom range']) {
            const where = `${view} in light mode at 375x${height}`
            if (view === 'After publish') {
              await goTo({ path: '/app/?window=first7', page: false })
              await openPickerByPress(where, { slot: 'picker-list', name: 'After publish list' })
            } else {
              await goTo({ path: '/app/?window=last28', page: false })
              await openPickerByPress(where)
              const custom = await centreOf(await control('button', 'Custom range'))
              await pressAt(custom.x, custom.y)
              await waitFor(
                `${pickerPanel}?.querySelector('.date-picker-custom button') != null`,
                `In ${where} a press on Custom range showed no calendar`,
              )
            }
            const rings: Ring[] = []
            for (let tab = 0; tab < 16; tab++) {
              await pressKey('Tab', 9)
              const ring = await focusedRing()
              if (ring) rings.push(ring)
            }
            const cut = rings.filter(({ past }) => past > 0.5)
            if (!rings.some(({ ring }) => ring > 0) || cut.length > 0) {
              throw new Error(
                `In ${where} a focus ring runs past the choices' box, or none shows: ${JSON.stringify(cut.length > 0 ? cut : rings)}`,
              )
            }
          }
        }),
    )
  }

  // stillstats#526: on the desktop panel at 1440x900, in light mode, with the channel's summary
  // and video list held, so the picker has no bounds and shows Recent with no year of months
  // beside it, as a channel with no processed day does. Fails when Recent's last row does not
  // reach the right edge of the choices' columns.
  const heldBoundsReads: { requestId: string; url: string }[] = []
  listen(({ method, params }) => {
    if (method === 'Fetch.requestPaused') {
      const { url } = params.request as { url: string }
      heldBoundsReads.push({ requestId: String(params.requestId), url })
    }
  })
  await walk('state: Recent alone fills the desktop panel', () =>
    withPicker(async () => {
      const where = 'light mode at 1440x900 with the summary and video list held'
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      heldBoundsReads.length = 0
      await send('Fetch.enable', {
        patterns: [
          { urlPattern: '*/api/channels/*/summary*' },
          { urlPattern: '*/api/channels/*/videos*' },
        ],
      })
      const held = (read: string) => heldBoundsReads.some(({ url }) => url.includes(read))
      try {
        await send('Page.navigate', { url: `${stub.origin}/app/?window=last28` })
        for (let attempt = 0; attempt < 100 && !(held('/summary') && held('/videos')); attempt++) {
          await delay(50)
        }
        if (!(held('/summary') && held('/videos'))) {
          throw new Error(`In ${where} the reads held were ${JSON.stringify(heldBoundsReads)}`)
        }
        await openPickerByPress(where, { slot: 'picker-recent', name: 'Recent' })
        const read = (await evaluate(`(() => {
          const panel = ${pickerPanel}
          const rows = panel.querySelectorAll('[data-slot="picker-recent"] button')
          return {
            year: panel.querySelector('[data-slot="picker-year"]') !== null,
            columnsRight: panel.querySelector('[data-slot="picker-columns"]').getBoundingClientRect().right,
            rowRight: rows[rows.length - 1].getBoundingClientRect().right,
          }
        })()`)) as { year: boolean; columnsRight: number; rowRight: number }
        if (read.year || Math.abs(read.columnsRight - read.rowRight) > 1) {
          throw new Error(
            `In ${where} Recent does not fill the choices' columns: ${JSON.stringify(read)}`,
          )
        }
      } finally {
        for (const { requestId } of heldBoundsReads.splice(0)) {
          await send('Fetch.continueRequest', { requestId })
        }
        await send('Fetch.disable')
      }
    }),
  )

  // stillstats#526: in the phone sheet at 320x568, in light mode, with Custom range selected for 1
  // to 10 October 2026, and with After publish selected for First 7 days and Back pressed. Fails
  // when Custom range and After publish are not side by side, or when either's name is cut or its
  // text runs past its button or onto its chevron.
  await walk('state: a selected action keeps its name clear of its chevron at 320x568', () =>
    withPicker(async () => {
      await send('Emulation.setDeviceMetricsOverride', {
        width: 320,
        height: 568,
        deviceScaleFactor: 2,
        mobile: true,
      })
      for (const selected of ['Custom range', 'After publish']) {
        const where = `light mode at 320x568 with ${selected} selected`
        if (selected === 'Custom range') {
          await goTo({ path: '/app/?window=custom&from=2026-10-01&to=2026-10-10', page: false })
          await openPickerByPress(where)
        } else {
          await goTo({ path: '/app/?window=first7', page: false })
          await openPickerByPress(where, { slot: 'picker-list', name: 'After publish list' })
          const back = await centreOf(await control('button', 'Back to date ranges'))
          await pressAt(back.x, back.y)
          await waitFor(
            `${pickerPanel}?.querySelector('[data-slot="picker-actions"]') != null`,
            `In ${where} Back showed no actions`,
          )
        }
        const actions = (await evaluate(`(() =>
          [...${pickerPanel}.querySelectorAll('[data-slot="picker-actions"] button')].map((action) => {
            const label = action.querySelector('[data-slot="picker-row-label"]')
            const text = document.createRange()
            text.selectNodeContents(label)
            const words = text.getBoundingClientRect()
            const button = action.getBoundingClientRect()
            return {
              pressed: action.getAttribute('aria-pressed'),
              top: button.top,
              left: button.left,
              right: button.right,
              cut: label.scrollWidth > label.clientWidth + 0.5,
              clear:
                words.right <= action.querySelector('.date-picker-action-chevron').getBoundingClientRect().left + 0.5 &&
                words.left >= button.left - 0.5,
            }
          })
        )()`)) as {
          pressed: string | null
          top: number
          left: number
          right: number
          cut: boolean
          clear: boolean
        }[]
        const [custom, afterPublish] = actions
        const sideBySide =
          custom !== undefined &&
          afterPublish !== undefined &&
          Math.abs(custom.top - afterPublish.top) < 1 &&
          afterPublish.left >= custom.right
        if (
          !sideBySide ||
          !actions.some(({ pressed }) => pressed === 'true') ||
          actions.some(({ cut, clear }) => cut || !clear)
        ) {
          throw new Error(
            `In ${where} an action's name is cut or runs onto its chevron: ${JSON.stringify(actions)}`,
          )
        }
      }
    }),
  )

  await walk('state: Previous year and November put November 2025 in the address', () =>
    withPicker(async () => {
      const where = 'light mode at 1440x900'
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      await goTo({ path: '/app/?window=last28', page: false })
      await openPickerByPress(where)
      const previous = await centreOf(await control('button', 'Previous year'))
      await pressAt(previous.x, previous.y)
      await waitFor(
        `${pickerPanel}?.querySelector('[data-slot="picker-year-heading"]')?.textContent === '2025'`,
        `In ${where} Previous year did not show 2025`,
      )
      const november = await centreOf(await controlOnceShown('button', 'November 2025'))
      await pressAt(november.x, november.y)
      try {
        await waitFor(
          `location.search === '?window=custom&from=2025-11-01&to=2025-11-30' && ${pickerPanel} === null`,
          'not November 2025',
        )
      } catch {
        const search = await evaluate('location.search')
        throw new Error(`In ${where} Previous year and November left ${String(search)}`)
      }
      const text = await evaluate(`${pickerField}.textContent.trim()`)
      if (text !== 'November 2025') throw new Error(`In ${where} the field reads ${String(text)}`)
    }),
  )

  // stillstats#602: Custom range's heading has no line under it, so it sits centred on Back and
  // Close, on the desktop panel and in the phone sheet, in light mode.
  for (const { name, size, mobile } of pickerSizes.filter(({ name }) =>
    ['1440x900', '375x812'].includes(name),
  )) {
    await walk(`state: Custom range's heading is centred on Back and Close at ${name}`, () =>
      withPicker(async () => {
        const where = `light mode at ${name}`
        await send('Emulation.setDeviceMetricsOverride', { ...size, mobile })
        await goTo({ path: '/app/?window=last28', page: false })
        await openPickerByPress(where)
        const custom = await centreOf(await control('button', 'Custom range'))
        await pressAt(custom.x, custom.y)
        await waitFor(
          `${pickerPanel}?.querySelector('button[aria-label="Back to date ranges"]') != null`,
          `In ${where} a press on Custom range showed no Back`,
        )
        const centres = (await evaluate(`(() => {
          const centre = (selector) => {
            const box = ${pickerPanel}.querySelector(selector).getBoundingClientRect()
            return box.top + box.height / 2
          }
          return {
            heading: centre('h2'),
            back: centre('button[aria-label="Back to date ranges"]'),
            close: centre('button[aria-label="Close date range"]'),
          }
        })()`)) as { heading: number; back: number; close: number }
        if (
          Math.abs(centres.heading - centres.back) > 1 ||
          Math.abs(centres.heading - centres.close) > 1
        ) {
          throw new Error(`In ${where} the centres sit at ${JSON.stringify(centres)}`)
        }
      }),
    )
  }

  // stillstats#602: the panel opens from exactly 40rem, so at 640x900 it holds its own layout: the
  // year of months beside Recent, the two actions with their icons, and no sideways scroll.
  await walk('state: the picker panel at 640x900 keeps the desktop layout', () =>
    withPicker(async () => {
      const where = 'light mode at 640x900'
      await send('Emulation.setDeviceMetricsOverride', {
        width: 640,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      })
      await goTo({ path: '/app/?window=last28', page: false })
      await openPickerByPress(where)
      const read = (await evaluate(`(() => {
        const panel = ${pickerPanel}
        const box = (slot) => panel.querySelector('[data-slot="' + slot + '"]').getBoundingClientRect()
        const scroll = panel.querySelector('[data-slot="picker-scroll"]')
        return {
          slot: panel.getAttribute('data-slot'),
          beside: box('picker-year').left >= box('picker-recent').right - 0.5,
          icons: [...panel.querySelectorAll('.date-picker-action-icon')].filter(
            (icon) => icon.getBoundingClientRect().width > 0,
          ).length,
          sideways: scroll.scrollWidth - scroll.clientWidth,
        }
      })()`)) as { slot: string; beside: boolean; icons: number; sideways: number }
      if (
        read.slot !== 'date-range-panel' ||
        !read.beside ||
        read.icons !== 2 ||
        read.sideways > 0
      ) {
        throw new Error(`In ${where} the picker shows ${JSON.stringify(read)}`)
      }
    }),
  )

  // stillstats#598: the field and its label are one control, so a real press on the label of the
  // open panel closes it, as one on the field does, from Custom range too.
  await walk('state: a press on the date range label closes the panel', () =>
    withPicker(async () => {
      const where = 'light mode at 1440x900'
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      await goTo({ path: '/app/?window=last28', page: false })
      await openPickerByPress(where)
      const custom = await centreOf(await control('button', 'Custom range'))
      await pressAt(custom.x, custom.y)
      await waitFor(
        `${pickerPanel}?.querySelector('button[aria-label="Back to date ranges"]') != null`,
        `In ${where} a press on Custom range showed no Back`,
      )
      const label = (await evaluate(`(() => {
        const box = ${pickerField}.labels[0].getBoundingClientRect()
        return { x: box.left + 20, y: box.top + box.height / 2 }
      })()`)) as { x: number; y: number }
      await pressAt(label.x, label.y)
      await delay(300)
      if (await evaluate(`${pickerPanel} !== null`)) {
        throw new Error(`In ${where} a press on the label left the panel open`)
      }
      await pressAt(label.x, label.y)
      await waitFor(
        `${pickerPanel} !== null`,
        `In ${where} a press on the label of the closed panel did not open it`,
      )
    }),
  )

  // stillstats#598: the picker closes at once, so the second press of a double press on a choice or
  // on Close lands on the page under it. Each case presses twice at one point, by mouse at 1440x900
  // and by touch at 375x812 with the video list under the sheet. Fails when the address is not the
  // one a single press leaves, or when the page takes the second press. The presses the page takes
  // are counted by listeners of the walk's own on the page's root, so a press that lands on plain
  // text counts too, its mousedown and its click apart, as a select opens on the first alone. A
  // press half a second later reaches the page again.
  for (const { name, size, mobile } of pickerSizes.filter(({ name }) =>
    ['1440x900', '375x812'].includes(name),
  )) {
    await walk(`state: a double press in the picker is one press at ${name}`, () =>
      withPicker(async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...size, mobile })
        for (const [choice, search] of [
          ['Last 90 days', '?window=last90'],
          ['September 2026', '?window=custom&from=2026-09-01&to=2026-09-30'],
          ['Close date range', ''],
        ] as const) {
          const where = `light mode at ${name}, a double press on ${choice}`
          await goTo({ path: '/app/', page: false })
          if (mobile) {
            await evaluate(`document.querySelector('.video-list')?.scrollIntoView()`)
          }
          await openPickerByPress(where)
          const named = await evaluate(`(() => {
            const button = [...${pickerPanel}.querySelectorAll('button')].find((each) =>
              (each.getAttribute('aria-label') ?? each.textContent).startsWith(${JSON.stringify(choice)}))
            button?.scrollIntoView({ block: 'nearest' })
            const box = button?.getBoundingClientRect()
            window.pagePresses = 0
            for (const type of ['mousedown', 'click']) {
              document.getElementById('root').addEventListener(type, () => window.pagePresses++)
            }
            return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null
          })()`)
          if (!named) throw new Error(`In ${where} the picker has no such button`)
          const point = named as { x: number; y: number }
          await pressAt(point.x, point.y)
          await pressAt(point.x, point.y)
          await delay(600)
          const after = (await evaluate(
            `({ address: location.pathname + location.search, open: ${pickerPanel} !== null, presses: window.pagePresses })`,
          )) as { address: string; open: boolean; presses: number }
          if (after.address !== `/app/${search}` || after.open || after.presses > 0) {
            throw new Error(`In ${where} the page is left at ${JSON.stringify(after)}`)
          }
          await pressAt(5, 5)
          if ((await evaluate('window.pagePresses')) !== 2) {
            throw new Error(`In ${where} the page does not take a later press`)
          }
        }
      }),
    )
  }

  await walk('state: a second press on the date range field closes the panel', () =>
    withPicker(async () => {
      const where = 'light mode at 1440x900'
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      await goTo({ path: '/app/?window=last28', page: false })
      await openPickerByPress(where)
      const { x, y } = (await evaluate(`(() => {
        const box = ${pickerField}.getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      })()`)) as { x: number; y: number }
      await pressAt(x, y)
      await delay(300)
      const after = (await evaluate(
        `({ open: ${pickerPanel} !== null, expanded: ${pickerField}.getAttribute('aria-expanded') })`,
      )) as { open: boolean; expanded: string }
      if (after.open || after.expanded !== 'false') {
        throw new Error(`In ${where} a second press left the panel ${JSON.stringify(after)}`)
      }
    }),
  )

  await walk('state: Tab past the last control closes the panel and moves on', () =>
    withPicker(async () => {
      const where = 'light mode at 1440x900'
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      await goTo({ path: '/app/?window=last28', page: false })
      await openPickerByPress(where)
      await evaluate(`(() => {
        const actions = ${pickerPanel}.querySelectorAll('[data-slot="picker-actions"] button')
        actions[actions.length - 1].focus()
      })()`)
      await pressKey('Tab', 9)
      await delay(300)
      const after = (await evaluate(`({
        open: ${pickerPanel} !== null,
        onBody: document.activeElement === document.body || document.activeElement === null,
      })`)) as { open: boolean; onBody: boolean }
      const focused = await focusedRoleAndName()
      if (after.open || after.onBody) {
        throw new Error(
          `In ${where} Tab past After publish left ${JSON.stringify(after)} with focus on ${focused}`,
        )
      }
      console.log(`stillstats#499 ${where}: Tab past After publish moved focus to ${focused}`)
    }),
  )

  await walk('state: the phone sheet keeps focus inside it', () =>
    withPicker(async () => {
      const where = 'light mode at 375x812'
      await send('Emulation.setDeviceMetricsOverride', {
        width: 375,
        height: 812,
        deviceScaleFactor: 2,
        mobile: true,
      })
      await goTo({ path: '/app/?window=last28', page: false })
      await openPickerByPress(where)
      for (let tab = 0; tab < 40; tab++) {
        await pressKey('Tab', 9)
        // Base UI's focus guards move focus on the next animation frame, so a Tab past the last
        // control rests on a guard for one frame before it reaches the first.
        try {
          await waitFor(
            `${pickerPanel}?.contains(document.activeElement) === true`,
            'focus outside the sheet',
            10,
          )
        } catch {
          throw new Error(
            `In ${where} Tab ${tab + 1} left the sheet for ${await focusedRoleAndName()}`,
          )
        }
      }
    }),
  )

  // stillstats#576: with `release_phone_retention` on, which the stub serves for these steps alone.
  // At 375 by 812 and 320 by 568, Retention with two picks draws the curve, then the count and the
  // picks, each with its title, its read date and its Remove button at least 44 pixels tall inside
  // the window, and only then the candidate list's heading, with no sideways scroll. At 375 a real
  // tap on the first pick's Remove takes it out of the address and the picks, draws one curve fewer,
  // says "1 of 5 picked" and leaves the candidate list's heading where it was. On a video's page at
  // 375 a real tap on the audience retention plot moves the fake player, and the point's value and
  // its "Go to" button, at least 44 pixels tall, sit between that plot and the relative retention
  // plot; a real tap on "Go to" moves the player back there after it moved elsewhere. At 1440 by
  // 900 and 720 by 450 (1440 by 900 at 200% zoom) neither screen shows a Remove button or the
  // point's row.
  const phoneRetentionFlags = { release_phone_retention: true }
  const twoPicksPath = `/app/retention?window=lifetime&curves=${[newestLongVideo, newestShort]
    .map(({ id }) => encodeURIComponent(id))
    .join(',')}`
  /** A real tap at the centre of the element of `objectId`, scrolled into the window first. */
  async function tapOn(objectId: string): Promise<void> {
    await on(objectId, `function () { this.scrollIntoView({ block: 'center' }) }`)
    await delay(100)
    const { x, y } = (await on(
      objectId,
      `function () {
        const { left, top, width, height } = this.getBoundingClientRect()
        return { x: left + width / 2, y: top + height / 2 }
      }`,
    )) as { x: number; y: number }
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  }
  /** The Retention screen's chart, picks and candidate heading, measured on the page. */
  const retentionPhoneLayout = `(() => {
    const top = (element) => element.getBoundingClientRect().top + scrollY
    const bottom = (element) => element.getBoundingClientRect().bottom + scrollY
    const chart = document.querySelector('.comparison-chart')
    const picks = document.querySelector('.comparison-picks')
    const count = document.querySelector('.comparison-picked')
    const heading = document.getElementById('comparison-picker-heading')
    if (!chart || !picks || !count || !heading) return null
    const width = document.documentElement.clientWidth
    return {
      chartBottom: bottom(chart),
      countTop: top(count),
      picksTop: top(picks),
      picksBottom: bottom(picks),
      headingTop: top(heading),
      sideways: document.documentElement.scrollWidth > width,
      lines: chart.querySelectorAll('svg path').length,
      count: count.textContent,
      rows: [...picks.querySelectorAll('li')].map((row) => {
        const box = (selector) => row.querySelector(selector)?.getBoundingClientRect()
        const title = box('.comparison-legend-title')
        const date = box('.comparison-legend-detail')
        const remove = box('.comparison-pick-remove')
        return {
          title: Boolean(title && title.width > 0 && title.right <= width + 0.5),
          date: Boolean(date && date.width > 0 && date.right <= width + 0.5),
          removeHeight: remove ? remove.height : 0,
          removeInside: Boolean(remove && remove.left >= -0.5 && remove.right <= width + 0.5),
        }
      }),
    }
  })()`
  type RetentionPhoneLayout = {
    chartBottom: number
    countTop: number
    picksTop: number
    picksBottom: number
    headingTop: number
    sideways: boolean
    lines: number
    count: string
    rows: { title: boolean; date: boolean; removeHeight: number; removeInside: boolean }[]
  }
  const retentionPicksShown = (picks: number) =>
    waitFor(
      `document.querySelectorAll('.comparison-picks li').length === ${picks} && !!document.querySelector('.comparison-chart svg')`,
      `Retention did not show ${picks} picks on a phone`,
    )

  for (const [size, metrics] of [
    ['375 by 812', narrow],
    ['320 by 568', { width: 320, height: 568, deviceScaleFactor: 2 }],
  ] as const) {
    await walk(
      `state: with release_phone_retention on at ${size}, Retention shows the curve and the picks with their read dates before the candidates`,
      () =>
        withFlags(phoneRetentionFlags, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: twoPicksPath, page: false })
          await retentionPicksShown(2)
          const layout = (await evaluate(retentionPhoneLayout)) as RetentionPhoneLayout | null
          if (!layout) throw new Error('No chart, count, picks or candidate heading on Retention')
          const inOrder =
            layout.chartBottom <= layout.countTop + 0.5 &&
            layout.countTop < layout.picksTop &&
            layout.picksBottom <= layout.headingTop + 0.5
          const rowsHold = layout.rows.every(
            (row) => row.title && row.date && row.removeHeight >= 44 && row.removeInside,
          )
          if (!inOrder || !rowsHold || layout.sideways || layout.count !== '2 of 5 picked') {
            throw new Error(`Retention on a phone: ${JSON.stringify(layout)}`)
          }
          if (metrics !== narrow) return
          const before = layout
          const remove = await control('button', `Remove ${newestLongVideo.title}`)
          await tapOn(remove)
          await retentionPicksShown(1)
          await waitFor(
            `document.querySelectorAll('.comparison-chart svg path').length < ${before.lines}`,
            `A tap on Remove did not draw one curve fewer than ${before.lines} paths`,
          )
          const after = (await evaluate(retentionPhoneLayout)) as RetentionPhoneLayout | null
          const curves = (await evaluate(`new URLSearchParams(location.search).get('curves')`)) as
            | string
            | null
          if (
            !after ||
            curves !== newestShort.id ||
            after.count !== '1 of 5 picked' ||
            Math.abs(after.headingTop - before.headingTop) > 0.5
          ) {
            throw new Error(
              `A tap on Remove left ${String(curves)} picked: ${JSON.stringify({ before, after })}`,
            )
          }
        }),
    )
  }

  // stillstats#716: every curve titled with 100 characters, the most YouTube takes, at 375 by 812
  // with `release_phone_retention` on and off, whose legends differ, and at 1280 by 800. From no
  // pick to five, made one by one in the candidate list, the list's heading keeps its place, each
  // pick's read date shows inside the window, the page never scrolls sideways, and the legend's
  // five entries still read their whole title on the accessibility tree.
  const longTitle =
    'Every Dish I Cooked in One Small Kitchen This Winter, Ranked From Worst to Best, With '.padEnd(
      100,
      'All the Recipes',
    )
  for (const [where, metrics, flags] of [
    ['375 by 812 with release_phone_retention on', narrow, phoneRetentionFlags],
    ['375 by 812 with release_phone_retention off', narrow, {}],
    ['1280 by 800', viewport, {}],
  ] as const) {
    await walk(
      `state: at ${where}, five picks with long titles leave Retention's candidate list in its place`,
      () =>
        withFlags(flags, async () => {
          stub.setCurveTitle(longTitle)
          try {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            await goTo({ path: '/app/retention?window=lifetime', page: false })
            const measure = async () =>
              (await evaluate(`(() => {
                const width = document.documentElement.clientWidth
                const heading = document.getElementById('comparison-picker-heading')
                return {
                  top: heading.getBoundingClientRect().top + scrollY,
                  sideways: document.documentElement.scrollWidth > width,
                  datesShown: [...document.querySelectorAll('.comparison-legend-detail')].filter(
                    (each) => each.getBoundingClientRect().right <= width + 0.5,
                  ).length,
                }
              })()`)) as { top: number; sideways: boolean; datesShown: number }
            const places: ({ picks: number } & Awaited<ReturnType<typeof measure>>)[] = []
            for (let picks = 0; picks <= 5; picks += 1) {
              if (picks > 0) {
                await evaluate(
                  `document.querySelector('.comparison-videos [role="checkbox"][aria-checked="false"]').click()`,
                )
              }
              await waitFor(
                `document.querySelectorAll('.comparison-legend li').length === ${picks} && ${picks === 0 ? "!!document.querySelector('.comparison-chart-empty')?.textContent" : "!!document.querySelector('.comparison-chart svg')"}`,
                `Retention did not land ${picks} picks`,
              )
              places.push({ picks, ...(await measure()) })
            }
            const wrong = places.filter(
              ({ picks, top, sideways, datesShown }) =>
                Math.abs(top - (places[0]?.top ?? 0)) > 0.5 || sideways || datesShown !== picks,
            )
            if (wrong.length > 0) throw new Error(`Retention moved: ${JSON.stringify(places)}`)
            for (let pick = 0; pick < 5; pick += 1) {
              const { result: title } = (await send('Runtime.evaluate', {
                expression: `document.querySelectorAll('.comparison-legend-title')[${pick}]`,
              })) as { result: { objectId?: string } }
              const { nodes } = (await send('Accessibility.queryAXTree', {
                objectId: title.objectId,
                role: 'StaticText',
                accessibleName: longTitle,
              })) as { nodes: { ignored?: boolean }[] }
              if (!nodes.some((node) => !node.ignored)) {
                throw new Error(`Pick ${pick + 1} does not read its whole title`)
              }
            }
          } finally {
            stub.setCurveTitle(null)
          }
        }),
    )
  }

  await walk(
    "state: with release_phone_retention on at 375 by 812, a video's retention point sits with its Go to action, which moves the player",
    () =>
      withFlags(phoneRetentionFlags, async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: false })
        await goTo({
          path: `/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
          page: false,
        })
        const frameTitle = `Video player: ${newestLongVideo.title}`
        await loadedFrame(frameTitle, `At 375 the screen loaded no player named "${frameTitle}"`)
        const points = (
          (await (
            await fetch(
              `${stub.origin}/api/channels/${sampleChannel.id}/videos/${encodeURIComponent(newestLongVideo.id)}`,
            )
          ).json()) as VideoDetailAnswer
        ).audienceRetention
        const [watching, relative] = await retentionSliders()
        if (!watching || !relative) throw new Error('No retention pair beside the player')
        await tapOn(watching)
        await waitFor(
          `!!document.querySelector('.retention-point button')`,
          'A tap on the audience retention plot showed no Go to beside its point',
        )
        const picked =
          Number(await on(watching, `function () { return this.getAttribute('aria-valuenow') }`)) -
          1
        const expected = String(playerSecondsAt(points, picked, newestLongVideo.durationSeconds))
        const frameTime = `document.querySelector('iframe[title^="Video player: "]')?.dataset.time`
        await waitFor(
          `${frameTime} === ${JSON.stringify(expected)}`,
          `The tap did not move the fake player to ${expected} seconds`,
          50,
        )
        const place = (await evaluate(`(() => {
          const row = document.querySelector('.retention-point')
          const go = row.querySelector('button')
          const watching = document.querySelectorAll('.retention-pair [role="slider"]')[0]
          const relative = document.querySelectorAll('.retention-pair [role="slider"]')[1]
          return {
            rowTop: row.getBoundingClientRect().top,
            rowBottom: row.getBoundingClientRect().bottom,
            watchingBottom: watching.getBoundingClientRect().bottom,
            relativeTop: relative.getBoundingClientRect().top,
            goHeight: go.getBoundingClientRect().height,
            value: row.querySelector('.retention-point-value')?.textContent ?? '',
            go: go.textContent,
          }
        })()`)) as {
          rowTop: number
          rowBottom: number
          watchingBottom: number
          relativeTop: number
          goHeight: number
          value: string
          go: string
        }
        if (
          place.rowTop < place.watchingBottom ||
          place.rowBottom > place.relativeTop ||
          place.goHeight < 44 ||
          place.value === '' ||
          !place.go.startsWith('Go to ')
        ) {
          throw new Error(`The retention point's row on a phone: ${JSON.stringify(place)}`)
        }
        await evaluate(
          `document.querySelector('iframe[title^="Video player: "]').stillstatsFakePlayer.seekTo(1)`,
        )
        await tapOn(await control('button', place.go))
        await waitFor(
          `${frameTime} === ${JSON.stringify(expected)}`,
          `A tap on "${place.go}" did not move the fake player back to ${expected} seconds`,
          50,
        )
      }),
  )

  // The point row holds its whole place before a point is picked, so a finger that lands near the
  // top of the relative retention plot, under the row, finds the plot still there when it lifts:
  // the press picks the point and grows nothing above it, and the tap's click moves the player.
  // Chrome's standard font at 20px, as a reader who sets larger text has it, wraps the point's
  // values to more lines, and the row holds those too (stillstats#576, attack 2).
  for (const [size, metrics, standardFont] of [
    ['375 by 812', narrow, 16],
    ['320 by 568', { width: 320, height: 568, deviceScaleFactor: 2 }, 16],
    ['639 by 812', { width: 639, height: 812, deviceScaleFactor: 2 }, 16],
    ['375 by 812 with 20px text', narrow, 20],
    ['320 by 568 with 20px text', { width: 320, height: 568, deviceScaleFactor: 2 }, 20],
  ] as const) {
    await walk(
      `state: with release_phone_retention on at ${size}, a tap near the top of the relative retention plot moves nothing above it and moves the player`,
      () =>
        withFlags(phoneRetentionFlags, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await send('Page.setFontSizes', { fontSizes: { standard: standardFont } })
          try {
            await tapNearTopOfRelativePlot(size)
          } finally {
            await send('Page.setFontSizes', { fontSizes: { standard: 16 } })
          }
        }),
    )
  }

  /**
   * On a video's page, with no point picked, a real finger press 12px inside the top of the relative
   * retention plot, then its lift: fails when the press moved the plot, or the tap moved neither the
   * fake player nor focus onto a plot.
   */
  async function tapNearTopOfRelativePlot(size: string): Promise<void> {
    if (!newestLongVideo) throw new Error('The sample channel holds no long video')
    await goTo({
      path: `/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
      page: false,
    })
    const frameTitle = `Video player: ${newestLongVideo.title}`
    await loadedFrame(frameTitle, `At ${size} the screen loaded no player named "${frameTitle}"`)
    const [, relative] = await retentionSliders()
    if (!relative) throw new Error(`At ${size} no relative retention plot`)
    await on(relative, `function () { this.scrollIntoView({ block: 'center' }) }`)
    await delay(100)
    const before = (await on(
      relative,
      `function () {
              const { left, top, width } = this.getBoundingClientRect()
              return { x: left + width / 2, y: top + 12, top }
            }`,
    )) as { x: number; y: number; top: number }
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    let pressedTop: number
    try {
      await send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: before.x, y: before.y }],
      })
      await delay(100)
      pressedTop = (await on(
        relative,
        'function () { return this.getBoundingClientRect().top }',
      )) as number
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } finally {
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
    const frameTime = `document.querySelector('iframe[title^="Video player: "]')?.dataset.time`
    await waitFor(
      `(${frameTime} ?? '0') !== '0' && document.activeElement?.getAttribute('role') === 'slider'`,
      `At ${size} a tap near the top of the relative retention plot moved neither the player nor focus, the plot ${pressedTop - before.top}px from where the finger landed`,
      30,
    )
    if (Math.abs(pressedTop - before.top) > 0.5) {
      throw new Error(
        `At ${size} the press moved the relative retention plot from ${before.top}px to ${pressedTop}px`,
      )
    }
  }

  for (const [size, metrics] of [
    ['1440 by 900', wideAt(1440)],
    ['720 by 450', { width: 720, height: 450, deviceScaleFactor: 2 }],
  ] as const) {
    await walk(
      `state: with release_phone_retention on at ${size}, Retention and a video's retention are as before`,
      () =>
        withFlags(phoneRetentionFlags, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: twoPicksPath, page: false })
          await waitFor(
            `document.querySelectorAll('.comparison-legend li').length === 2`,
            `At ${size} Retention drew no legend`,
          )
          const retention = (await evaluate(
            `document.querySelectorAll('.comparison-pick-remove, .comparison-picked').length`,
          )) as number
          await goTo({
            path: `/app/videos/${encodeURIComponent(newestLongVideo.id)}`,
            page: false,
          })
          const [watching] = await retentionSliders()
          if (!watching) throw new Error(`At ${size} no audience retention plot`)
          await on(watching, `function () { this.focus() }`)
          await send('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'End',
            code: 'End',
            windowsVirtualKeyCode: 35,
          })
          await send('Input.dispatchKeyEvent', {
            type: 'keyUp',
            key: 'End',
            code: 'End',
            windowsVirtualKeyCode: 35,
          })
          const point = (await evaluate(
            `document.querySelectorAll('.retention-point').length`,
          )) as number
          if (retention !== 0 || point !== 0) {
            throw new Error(
              `At ${size} Retention shows ${retention} Remove or count, and the video ${point} point rows`,
            )
          }
        }),
    )
  }

  // stillstats#533: the Change switch drawn as a sliding toggle on the sample
  // channel's 2025. The Change preference is saved off or on, and the page loads again with it.
  const changeToggle = `document.querySelector('.controls-bar input[role="switch"]')`
  const changeTogglePath = '/app/?window=custom&from=2025-01-01&to=2025-12-31'

  /**
   * Loads the Change toggle's page with its preference `checked`, waits for the toggle in that state
   * with its dates, and gives the toggle's element. The caller puts the saved preferences back.
   */
  async function changeToggleShown(where: string, checked: boolean): Promise<string> {
    await goTo({ path: changeTogglePath, page: false })
    await preferencesCall('PUT', { compareToEarlierRange: checked })
    await goTo({ path: changeTogglePath, page: false })
    await waitFor(
      `${changeToggle}?.checked === ${checked} && document.getElementById(${changeToggle}.getAttribute('aria-describedby') ?? '') !== null`,
      `In ${where} the Change toggle did not show ${checked ? 'on' : 'off'} with its dates`,
    )
    await delay(300)
    const { result } = (await send('Runtime.evaluate', { expression: changeToggle })) as {
      result: { objectId?: string }
    }
    if (!result.objectId) throw new Error(`In ${where} no Change toggle`)
    return result.objectId
  }

  // stillstats#533: in light and dark mode at 1440x900, with the toggle off and on, the screen as
  // Chrome paints it, read back through a canvas. Fails when the strongest pixel across the track's
  // top edge is under 3:1 against the bar just above it, or the strongest pixel across the track's
  // middle row, the thumb's edge and fill, is under 3:1 against the track's own fill beside the
  // thumb (WCAG 2.1 SC 1.4.11).
  await walk('state: the Change toggle keeps 3:1 against the bar and its track, off and on', () =>
    withFlags({}, async () => {
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      const saved = (await preferencesCall('GET')) as object
      const problems: string[] = []
      try {
        for (const scheme of ['light', 'dark'] as const) {
          await send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-color-scheme', value: scheme }],
          })
          for (const checked of [false, true]) {
            const where = `${scheme} mode at 1440x900 with the toggle ${checked ? 'on' : 'off'}`
            const toggle = await changeToggleShown(where, checked)
            // Headless Chrome never answers a screenshot at a device scale of 2, so the toggle's
            // place is taken at a clip's scale of 2, which keeps each edge's 1px whole in 2 pixels.
            const clip = (await on(
              toggle,
              `function () {
                const box = this.closest('label').querySelector('[aria-hidden="true"]').getBoundingClientRect()
                return {
                  x: Math.floor(box.left + scrollX) - 8,
                  y: Math.floor(box.top + scrollY) - 8,
                  width: Math.ceil(box.width) + 16,
                  height: Math.ceil(box.height) + 16,
                  scale: 2,
                }
              }`,
            )) as { x: number; y: number; width: number; height: number; scale: number }
            const { data } = (await send('Page.captureScreenshot', { format: 'png', clip })) as {
              data: string
            }
            const read = (await on(
              toggle,
              `async function (png, clip) {
                const image = new Image()
                image.src = 'data:image/png;base64,' + png
                await image.decode()
                const canvas = document.createElement('canvas')
                canvas.width = image.naturalWidth
                canvas.height = image.naturalHeight
                const paint = canvas.getContext('2d')
                paint.drawImage(image, 0, 0)
                const pixel = (x, y) =>
                  [...paint.getImageData(
                    Math.floor((x + scrollX - clip.x) * clip.scale),
                    Math.floor((y + scrollY - clip.y) * clip.scale),
                    1,
                    1,
                  ).data].slice(0, 3)
                const luminance = (rgb) => {
                  const [r, g, b] = rgb.map((value) => {
                    const share = value / 255
                    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
                  })
                  return 0.2126 * r + 0.7152 * g + 0.0722 * b
                }
                const ratio = (a, b) => {
                  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
                  return (high + 0.05) / (low + 0.05)
                }
                const across = (from, to) =>
                  Array.from(
                    { length: Math.floor((to - from) * clip.scale) + 1 },
                    (_, i) => from + i / clip.scale,
                  )
                const box = this.closest('label').querySelector('[aria-hidden="true"]').getBoundingClientRect()
                const middle = box.left + box.width / 2
                const centre = box.top + box.height / 2
                const bar = pixel(middle, box.top - 3)
                const fill = pixel(this.checked ? box.left + 6 : box.right - 6, centre)
                const strongest = (points, against) =>
                  Math.round(Math.max(...points.map(([x, y]) => ratio(pixel(x, y), against))) * 100) / 100
                return {
                  track: strongest(across(box.top - 1, box.top + 2).map((y) => [middle, y]), bar),
                  thumb: strongest(across(box.left + 2.5, box.right - 2.5).map((x) => [x, centre]), fill),
                }
              }`,
              data,
              clip,
            )) as { track: number; thumb: number }
            console.log(
              `stillstats#533 ${where}: track ${read.track}:1 against the bar, thumb ${read.thumb}:1 against the track`,
            )
            if (read.track < 3) {
              problems.push(`${where} the track is ${read.track}:1 against the bar`)
            }
            if (read.thumb < 3) {
              problems.push(`${where} the thumb is ${read.thumb}:1 against the track`)
            }
          }
        }
      } finally {
        await preferencesCall('DELETE')
        if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: walkModes[0].colorScheme }],
        })
      }
      if (problems.length > 0) throw new Error(`Under 3:1: ${problems.join('; ')}`)
    }),
  )

  // stillstats#533: in light mode at 1440x900 and 375x812, with the toggle on. Fails when the
  // switch's box is under 44px by 44px, when any point every 2px across the toggle's place, from
  // the wrapper's start to the label's, 22px above and below the track's centre, is not the
  // switch's label, or when a real press 4px above the track, or 6px past its end toward the
  // name, does not turn the switch over.
  for (const [width, metrics, mobile] of [
    ['1440x900', wideAt(1440), false],
    ['375x812', narrow, true],
  ] as const) {
    await walk(
      `state: the Change toggle takes a press anywhere in its 44px place at ${width}`,
      () =>
        withFlags({}, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile })
          const where = `light mode at ${width}`
          const saved = (await preferencesCall('GET')) as object
          const problems: string[] = []
          try {
            const toggle = await changeToggleShown(where, true)
            const reach = (await on(
              toggle,
              `function () {
                const label = this.closest('label')
                const track = label.querySelector('[aria-hidden="true"]').getBoundingClientRect()
                const input = this.getBoundingClientRect()
                const start = label.parentElement.getBoundingClientRect().left
                const end = label.getBoundingClientRect().left
                const centre = track.top + track.height / 2
                const missed = []
                for (let x = start + 0.5; x < end; x += 2) {
                  for (let y = centre - 21.5; y <= centre + 21.5; y += 2) {
                    if (document.elementFromPoint(x, y)?.closest('label') !== label) {
                      missed.push([Math.round(x - start), Math.round(y - centre)])
                    }
                  }
                }
                return {
                  width: input.width,
                  height: input.height,
                  missed,
                  above: { x: track.left + track.width / 2, y: track.top - 4 },
                  beyond: { x: track.right + 6, y: centre },
                }
              }`,
            )) as {
              width: number
              height: number
              missed: [number, number][]
              above: { x: number; y: number }
              beyond: { x: number; y: number }
            }
            console.log(
              `stillstats#533 ${where}: the switch's box is ${reach.width}x${reach.height}px, ${reach.missed.length} points of its place miss its label`,
            )
            if (reach.width < 44 || reach.height < 44) {
              problems.push(`the switch's box is ${reach.width}x${reach.height}px`)
            }
            if (reach.missed.length > 0) {
              problems.push(
                `${reach.missed.length} points miss the label, first at ${JSON.stringify(reach.missed[0])} from the wrapper's start and the track's centre`,
              )
            }
            for (const [name, point] of [
              ['4px above the track', reach.above],
              ['6px past the track', reach.beyond],
            ] as const) {
              const before = (await evaluate(`${changeToggle}.checked`)) as boolean
              await pressAt(point.x, point.y)
              try {
                await waitFor(
                  `${changeToggle}.checked === ${!before}`,
                  'the switch did not turn',
                  20,
                )
              } catch {
                problems.push(`a press ${name} left the switch ${before ? 'on' : 'off'}`)
              }
            }
          } finally {
            await preferencesCall('DELETE')
            if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
          }
          if (problems.length > 0) throw new Error(`In ${where} ${problems.join('; ')}`)
        }),
    )
  }

  // stillstats#534: November 2025 against all of October. 31 October, which November has no day
  // for, is a point of its own at the end of the
  // earlier line. A real Tab reaches the first chart's plot, and a real End and Left Arrow walk it.
  await walk('state: the keyboard reaches 31 October, a point only the earlier line has', () =>
    withFlags({}, async () => {
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      const saved = (await preferencesCall('GET')) as object
      try {
        await preferencesCall('PUT', { compareToEarlierRange: true })
        await goTo({ path: '/app/?window=custom&from=2025-11-01&to=2025-11-30', page: false })
        const plot = `document.querySelector('.metric-chart .chart-plot')`
        await waitFor(
          `${plot}?.getAttribute('aria-valuemax') === '31'`,
          'The first chart did not land with 31 points, 30 November days and 31 October',
        )
        // A real Tab from the control just before the plot, so the plot is a Tab stop of its own.
        await evaluate(`(() => {
          const stops = [...document.querySelectorAll('button, input, select, a[href], [tabindex="0"]')]
          const before = stops[stops.indexOf(${plot}) - 1]
          before.focus()
        })()`)
        await pressKey('Tab', 9)
        await waitFor(`document.activeElement === ${plot}`, 'A real Tab did not reach the plot')
        const read = async () =>
          (await evaluate(`(() => {
            const chart = ${plot}.closest('.metric-chart')
            return {
              now: ${plot}.getAttribute('aria-valuenow'),
              text: ${plot}.getAttribute('aria-valuetext'),
              said: chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent ?? '',
            }
          })()`)) as { now: string | null; text: string | null; said: string }
        await pressKey('End', 35)
        await delay(100)
        const end = await read()
        await pressKey('ArrowLeft', 37)
        await delay(100)
        const back = await read()
        console.log(
          `stillstats#534 at 1440x900: End reads ${JSON.stringify(end)}, Left Arrow ${JSON.stringify(back)}`,
        )
        const problems: string[] = []
        if (end.now !== '31' || !/31/.test(end.text ?? '') || !/Oct/.test(end.text ?? '')) {
          problems.push(`End put the cursor on ${JSON.stringify(end)}, not 31 October`)
        }
        if (!end.said.includes('No matching day in November')) {
          problems.push(`at 31 October the live region said ${JSON.stringify(end.said)}`)
        }
        if (back.now !== '30' || !/30/.test(back.text ?? '') || !/Nov/.test(back.text ?? '')) {
          problems.push(`Left Arrow put the cursor on ${JSON.stringify(back)}, not 30 November`)
        }
        if (problems.length > 0) throw new Error(problems.join('; '))
      } finally {
        await preferencesCall('DELETE')
        if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
      }
    }),
  )

  // stillstats#570: below 40rem with `release_phone_controls` on, Date range and a labelled Format
  // select share one row when they fit (375 and 360 wide with Last 28 days and 2025) and Format
  // wraps below a long date, the Change switch takes its own row, Data through takes its own line
  // visibly when due, the bar scrolls away with the page, no popup or sheet opens under where the
  // bar was, Format keeps its value and focus across a resize at 40rem, and from 40rem up (1440x900
  // and 720x450) and with the flag off at every width the bar is unchanged.
  {
    const phoneBarFlags = { release_phone_controls: true }
    const phoneBarOffFlags = { release_phone_controls: false }
    const phone360 = { width: 360, height: 640, deviceScaleFactor: 1.5 }
    const zoomed720 = { width: 720, height: 450, deviceScaleFactor: 1.5 }
    const formatSelectExpr = `[...document.querySelectorAll('.controls-bar select')].find((s) => s.labels?.[0]?.textContent?.trim().startsWith('Format')) ?? null`

    await walk(
      'state: the phone controls bar shares Date range and Format, gives Change its row, and scrolls away (stillstats#570)',
      () =>
        withFlags(phoneBarFlags, async () => {
          type Box = { top: number; bottom: number; left: number; right: number }
          type PhoneBarRead = {
            overflow: boolean
            bar: Box
            date: Box | null
            format: Box | null
            change: Box | null
            processed: (Box & { textVisible: boolean }) | null
          }
          const readBar = () =>
            evaluate(`(() => {
              const boxOf = (el) => {
                if (!el) return null
                const r = el.getBoundingClientRect()
                return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
              }
              const bar = document.querySelector('.controls-bar')
              if (!bar) return null
              const dateEl = bar.querySelector('[data-slot="date-range-trigger"]')
              const formatSelect = ${formatSelectExpr}
              const changeEl = bar.querySelector('.hinted-switch, .list-switch')
              const processedEl = bar.querySelector('.processed-line')
              const processedText = processedEl?.querySelector('.processed-line-text')
              const textRect = processedText?.getBoundingClientRect()
              return {
                overflow: document.documentElement.scrollWidth > innerWidth + 1,
                bar: boxOf(bar),
                date: boxOf(dateEl),
                format: boxOf(formatSelect),
                change: boxOf(changeEl),
                processed: processedEl
                  ? {
                      ...boxOf(processedEl),
                      textVisible: Boolean(textRect && textRect.width > 10 && textRect.height > 10),
                    }
                  : null,
              }
            })()`) as Promise<PhoneBarRead | null>

          const inside = (inner: Box, outer: Box) =>
            inner.left >= outer.left - 0.5 &&
            inner.right <= outer.right + 0.5 &&
            inner.top >= outer.top - 0.5 &&
            inner.bottom <= outer.bottom + 0.5

          const shareRow = (left: Box, right: Box) =>
            Math.abs(left.bottom - right.bottom) <= 1.5 && right.left >= left.right - 0.5

          const barBottomAfterScroll = async () => {
            const bottom = (await evaluate(`(() => {
              window.scrollTo(0, 400)
              return document.querySelector('.controls-bar')?.getBoundingClientRect().bottom ?? 999
            })()`)) as number
            await evaluate(`window.scrollTo(0, 0)`)
            return bottom
          }

          const problems: string[] = []
          const saved = (await preferencesCall('GET')) as object
          try {
            await preferencesCall('PUT', { compareToEarlierRange: true })

            for (const [label, metrics] of [
              ['375x812', narrow],
              ['360x640', phone360],
              ['320x568', { width: 320, height: 568, deviceScaleFactor: 2 }],
            ] as const) {
              await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
              for (const [rangeName, path, expectProcessed] of [
                ['Last 28 days', '/app/?window=last28', true],
                ['2025', '/app/?window=custom&from=2025-01-01&to=2025-12-31', false],
              ] as const) {
                const where = `Channel ${rangeName} at ${label}:`
                await goTo({ path, page: false })
                await waitFor(
                  `(${formatSelectExpr}) !== null`,
                  `${where} phone bar with Format select did not render`,
                )
                const read = await readBar()
                if (!read || !read.date || !read.format || !read.change) {
                  problems.push(`${where} missing bar controls: ${JSON.stringify(read)}`)
                  continue
                }
                if (read.overflow) problems.push(`${where} horizontal overflow`)
                if (!inside(read.date, read.bar) || !inside(read.format, read.bar)) {
                  problems.push(`${where} Date range or Format runs out of bar`)
                }
                if (!shareRow(read.date, read.format)) {
                  problems.push(
                    `${where} Date range and Format do not share a row: date=${JSON.stringify(read.date)} format=${JSON.stringify(read.format)}`,
                  )
                }
                if (read.change.top < Math.max(read.date.bottom, read.format.bottom) - 0.5) {
                  problems.push(
                    `${where} Change switch does not sit on its own row below Date range and Format`,
                  )
                }
                if (expectProcessed) {
                  if (!read.processed || !read.processed.textVisible) {
                    problems.push(
                      `${where} Data through missing or hidden: ${JSON.stringify(read.processed)}`,
                    )
                  } else if (
                    read.processed.top < read.change.bottom - 0.5 ||
                    !inside(read.processed, read.bar)
                  ) {
                    problems.push(`${where} Data through not on its own line inside bar`)
                  }
                } else if (read.processed !== null) {
                  problems.push(`${where} unexpected Data through on 2025`)
                }
                const scrolledBottom = await barBottomAfterScroll()
                if (scrolledBottom > 0) {
                  problems.push(
                    `${where} bar did not scroll away: bottom=${scrolledBottom}px after 400px scroll`,
                  )
                }
              }

              for (const [rangeName, path] of [
                ['Last 28 days', '/app/audience?window=last28'],
                ['2025', '/app/audience?window=custom&from=2025-01-01&to=2025-12-31'],
              ] as const) {
                const where = `Audience ${rangeName} at ${label}:`
                await goTo({ path, page: false })
                await waitFor(
                  `(${formatSelectExpr}) !== null`,
                  `${where} phone bar with Format select did not render`,
                )
                const read = await readBar()
                if (!read || !read.date || !read.format) {
                  problems.push(`${where} missing Date range or Format`)
                  continue
                }
                if (read.overflow) problems.push(`${where} horizontal overflow`)
                if (!shareRow(read.date, read.format)) {
                  problems.push(`${where} Date range and Format do not share a row`)
                }
                const scrolledBottom = await barBottomAfterScroll()
                if (scrolledBottom > 0) {
                  problems.push(`${where} bar did not scroll away: bottom=${scrolledBottom}px`)
                }
              }
            }

            await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
            await goTo({ path: '/app/?window=custom&from=2025-12-28&to=2026-01-04', page: false })
            await waitFor(`(${formatSelectExpr}) !== null`, 'Long date phone bar did not render')
            const longRead = await readBar()
            if (!longRead?.date || !longRead.format) {
              problems.push('Long date at 375x812: missing Date range or Format')
            } else {
              if (longRead.overflow) problems.push('Long date at 375x812: horizontal overflow')
              if (longRead.format.top < longRead.date.bottom - 0.5) {
                problems.push(
                  `Long date at 375x812: Format did not wrap under Date range: date=${JSON.stringify(longRead.date)} format=${JSON.stringify(longRead.format)}`,
                )
              }
            }

            await goTo({ path: '/app/?window=last28', page: false })
            await waitFor(
              `document.querySelector('.controls-bar.controls-bar-phone .toggle-switch-name') !== null`,
              'Channel phone bar switch name did not render',
            )
            const nameCentre = (await evaluate(`(() => {
              const name = document.querySelector('.controls-bar.controls-bar-phone .toggle-switch-name')
              const r = name.getBoundingClientRect()
              return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
            })()`)) as { x: number; y: number }
            const switchBefore = (await evaluate(
              `document.querySelector('.controls-bar input[role="switch"]').checked`,
            )) as boolean
            await pressAt(nameCentre.x, nameCentre.y)
            await waitFor(
              `document.querySelector('.controls-bar input[role="switch"]')?.checked === ${!switchBefore}`,
              'Tapping Change switch name on the phone bar did not toggle it',
              20,
            )
            await pressAt(nameCentre.x, nameCentre.y)
            await waitFor(
              `document.querySelector('.controls-bar input[role="switch"]')?.checked === ${switchBefore}`,
              'Second tap on Change switch name did not restore it',
              20,
            )

            const trigger = await controlOnceShown('button', 'Date range, Last 28 days')
            const triggerCentre = await centreOf(trigger)
            await pressAt(triggerCentre.x, triggerCentre.y)
            await waitFor(
              `document.querySelector('[data-slot="date-range-sheet"]') !== null`,
              'Date picker did not open as its sheet on phone',
            )
            const sheetTopmost = (await evaluate(`(() => {
              const sheet = document.querySelector('[data-slot="date-range-sheet"]')
              const r = sheet.getBoundingClientRect()
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
              return sheet.contains(hit)
            })()`)) as boolean
            if (!sheetTopmost) problems.push('Date picker sheet is covered at its centre')
            await pressKey('Escape', 27)
            await waitFor(
              `document.querySelector('[data-slot="date-range-sheet"]') === null`,
              'Escape did not close the date picker sheet',
            )

            // Open the card toggletip both while the scrolled-away bar is off-screen and while it
            // still sits near the viewport top, so the non-sticky z-index and popup padding hold.
            const infoButton = await controlOnceShown('button', cardNoteNames.revenue)
            const infoDialog = `document.querySelector('[role="dialog"][aria-label="${cardNoteNames.revenue}"]')`
            for (const [label, offset] of [
              ['bar scrolled away', 160],
              ['bar near top', 360],
            ] as const) {
              await on(
                infoButton,
                `function (px) {
                  const top = this.getBoundingClientRect().top + scrollY
                  window.scrollTo(0, Math.max(0, top - px))
                }`,
                offset,
              )
              await delay(100)
              const infoCentre = await centreOf(infoButton)
              await pressAt(infoCentre.x, infoCentre.y)
              await waitFor(`${infoDialog} !== null`, `Card toggletip did not open (${label})`)
              const popupCheck = (await evaluate(`(() => {
                const dialog = ${infoDialog}
                const r = dialog.getBoundingClientRect()
                const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
                return {
                  inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
                  topmost: dialog.contains(hit),
                }
              })()`)) as { inside: boolean; topmost: boolean }
              if (!popupCheck.inside || !popupCheck.topmost) {
                problems.push(`Card toggletip (${label}) failed: ${JSON.stringify(popupCheck)}`)
              }
              await pressKey('Escape', 27)
              await waitFor(
                `${infoDialog} === null`,
                `Escape did not close card toggletip (${label})`,
              )
            }

            await goTo({
              path: `/app/videos/${encodeURIComponent(newestVideo.id)}?window=last28`,
              page: false,
            })
            await waitFor(
              `document.querySelector('.controls-bar.controls-bar-phone .processed-line') !== null`,
              'One video phone bar did not render',
            )
            const videoRead = await readBar()
            if (
              !videoRead?.date ||
              !videoRead.processed ||
              !videoRead.processed.textVisible ||
              videoRead.format !== null
            ) {
              problems.push(
                `One video at 375x812: unexpected bar read ${JSON.stringify(videoRead)}`,
              )
            } else if (videoRead.processed.top < videoRead.date.bottom - 0.5) {
              problems.push(
                'One video at 375x812: Data through not on its own line below Date range',
              )
            }
            const videoScrolledBottom = await barBottomAfterScroll()
            if (videoScrolledBottom > 0) {
              problems.push(
                `One video at 375x812: bar did not scroll away: bottom=${videoScrolledBottom}px`,
              )
            }
          } finally {
            await preferencesCall('DELETE')
            if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
            await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        }),
    )

    await walk(
      'state: Format keeps its value and focus across a resize at 40rem (stillstats#570)',
      () =>
        withFlags(phoneBarFlags, async () => {
          try {
            await send('Emulation.setDeviceMetricsOverride', { ...zoomed720, mobile: false })
            await goTo({ path: '/app/?window=last28&format=short', page: false })
            await waitFor(
              `document.querySelector('.controls-bar [role="radiogroup"] [role="radio"][aria-checked="true"]') !== null`,
              'Desktop Format radio group did not render',
            )
            await evaluate(
              `document.querySelector('.controls-bar [role="radiogroup"] [role="radio"][aria-checked="true"]').focus()`,
            )
            await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
            await waitFor(
              `(${formatSelectExpr}) !== null`,
              'Format did not become a select below 40rem',
            )
            const onPhone = (await evaluate(`(() => {
              const select = ${formatSelectExpr}
              return {
                value: select?.value ?? null,
                focused: select !== null && document.activeElement === select,
              }
            })()`)) as { value: string | null; focused: boolean }
            if (onPhone.value !== 'short' || !onPhone.focused) {
              throw new Error(`After narrowing below 40rem: ${JSON.stringify(onPhone)}`)
            }

            await send('Emulation.setDeviceMetricsOverride', { ...zoomed720, mobile: false })
            await waitFor(
              `document.querySelector('.controls-bar [role="radiogroup"]') !== null`,
              'Format did not return to segments at 40rem up',
            )
            const backWide = (await evaluate(`(() => {
              const active = document.activeElement
              return {
                role: active?.getAttribute('role') ?? null,
                checked: active?.getAttribute('aria-checked') ?? null,
                text: active?.textContent?.trim() ?? null,
              }
            })()`)) as { role: string | null; checked: string | null; text: string | null }
            if (
              backWide.role !== 'radio' ||
              backWide.checked !== 'true' ||
              backWide.text !== 'Shorts'
            ) {
              throw new Error(`After widening back to 720x450: ${JSON.stringify(backWide)}`)
            }
          } finally {
            await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
          }
        }),
    )

    await walk(
      'state: release_phone_controls changes the bar only below 40rem and leaves 40rem up and flag-off unchanged (stillstats#570)',
      async () => {
        type Snapshot = {
          hasSelect: boolean
          hasRadios: boolean
          width: number
          height: number
          stuckTop: number
          scrolledBottom: number
        }
        const measure = async (
          flags: Record<string, boolean>,
          path: string,
          waitSelector: string,
          metrics: { width: number; height: number; deviceScaleFactor: number },
          mobile: boolean,
        ): Promise<Snapshot> => {
          let snapshot: Snapshot | null = null
          await withFlags(flags, async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile })
            await goTo({ path, page: false })
            await waitFor(
              `document.querySelector('${waitSelector}') !== null`,
              `Controls bar did not render on ${path}`,
            )
            snapshot = (await evaluate(`(() => {
              const bar = document.querySelector('.controls-bar')
              const r = bar.getBoundingClientRect()
              window.scrollTo(0, 400)
              const after = bar.getBoundingClientRect()
              window.scrollTo(0, 0)
              return {
                hasSelect: (${formatSelectExpr}) !== null,
                hasRadios: bar.querySelector('[role="radiogroup"]') !== null,
                width: r.width,
                height: r.height,
                stuckTop: after.top,
                scrolledBottom: after.bottom,
              }
            })()`)) as Snapshot
          })
          if (!snapshot) throw new Error('Controls bar snapshot did not run')
          return snapshot
        }

        const screens = [
          ['Channel', '/app/?window=last28', true],
          ['Audience', '/app/audience?window=last28', true],
          ['One video', `/app/videos/${encodeURIComponent(newestVideo.id)}?window=last28`, false],
        ] as const

        const problems: string[] = []
        try {
          // Positive gate proof: below 40rem with flag on, the bar swaps to a Format select and scrolls away.
          const phoneOn = await measure(
            phoneBarFlags,
            '/app/?window=last28',
            '.controls-bar [data-slot="date-range-trigger"]',
            narrow,
            true,
          )
          if (!phoneOn.hasSelect || phoneOn.hasRadios || phoneOn.scrolledBottom > 0) {
            problems.push(
              `At 375x812 with flag on, phone bar did not activate: ${JSON.stringify(phoneOn)}`,
            )
          }

          for (const [screenName, path, expectRadios] of screens) {
            const waitSelector = expectRadios
              ? '.controls-bar [role="radiogroup"]'
              : '.controls-bar [data-slot="date-range-trigger"]'
            for (const [label, metrics] of [
              ['1440x900', wideAt(1440)],
              ['720x450', zoomed720],
            ] as const) {
              const off = await measure(phoneBarOffFlags, path, waitSelector, metrics, false)
              const on = await measure(phoneBarFlags, path, waitSelector, metrics, false)
              if (
                on.hasSelect ||
                on.hasRadios !== expectRadios ||
                on.stuckTop > 0.5 ||
                Math.abs(on.width - off.width) > 0.5 ||
                Math.abs(on.height - off.height) > 0.5
              ) {
                problems.push(
                  `${screenName} at ${label}, bar changed: off=${JSON.stringify(off)} on=${JSON.stringify(on)}`,
                )
              }
            }
            for (const [label, metrics] of [
              ['375x812', narrow],
              ['360x640', phone360],
            ] as const) {
              const phoneOff = await measure(phoneBarOffFlags, path, waitSelector, metrics, true)
              if (
                phoneOff.hasSelect ||
                phoneOff.hasRadios !== expectRadios ||
                phoneOff.stuckTop > 0.5
              ) {
                problems.push(
                  `${screenName} at ${label} with flag off, bar changed: ${JSON.stringify(phoneOff)}`,
                )
              }
            }
          }
        } finally {
          await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        }
        if (problems.length > 0) throw new Error(problems.join('; '))
      },
    )
  }

  // stillstats#573: below 40rem with `release_phone_controls` on, the video list reads as rows
  // under a "Sort by" control (at 375x812 and 320x568, light and dark), with each row showing its
  // title and sorted figure beside it, publish date and impressions under the title, a stretched
  // link covering the collapsed summary, and a disclosure named by the video's title expanding the
  // remaining figures; sort, page and filters survive a resize across 40rem; from 40rem up
  // (1440x900 and 720x450) and with the flag off at every width the table is unchanged.
  {
    const phoneListFlags = { release_phone_controls: true }
    const phoneListOffFlags = { release_phone_controls: false }
    const phone320 = { width: 320, height: 568, deviceScaleFactor: 2 }
    const zoomed720 = { width: 720, height: 450, deviceScaleFactor: 1.5 }
    const sortByExpr = `[...document.querySelectorAll('.video-list select')].find((s) => s.labels?.[0]?.textContent?.trim().startsWith('Sort by')) ?? null`

    await walk(
      'state: Filters and Columns sit by Videos, open at the bottom, trap Tab and restore focus at 375 and 320 (stillstats#574)',
      () =>
        withFlags(phoneListFlags, async () => {
          async function pressButton(name: string) {
            const button = await control('button', name)
            await on(button, "function () { this.scrollIntoView({block:'center'}) }")
            await delay(settleMs)
            const { x, y } = await centreOf(button)
            await pressAt(x, y)
          }
          for (const metrics of [narrow, phone320]) {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
            await goTo({
              path: '/app/?window=last28&trafficSource=YT_SEARCH&minImpressions=500',
              page: false,
            })
            await waitFor(
              `document.querySelector('.video-filter-summary')?.textContent.includes('500') === true`,
              'Applied filters missing',
            )
            const beside = await evaluate(`(() => {
            const row=document.querySelector('.video-list-heading')
            const heading=row.querySelector('h2').getBoundingClientRect()
            const summary=document.querySelector('.video-filter-summary').getBoundingClientRect()
            return [...row.querySelectorAll('button')].every(button=>{
              const r=button.getBoundingClientRect()
              return r.left>=heading.right && r.right<=innerWidth && r.top<heading.bottom && r.bottom>heading.top && r.height>=44 && r.bottom<=summary.top
            })
          })()`)
            if (!beside)
              throw new Error(`Sheet buttons do not fit beside Videos at ${metrics.width}`)
            for (const name of ['Filters', 'Columns']) {
              for (const close of ['Done', 'Escape', `Close ${name.toLowerCase()}`]) {
                const where = `${name} at ${metrics.width} with ${close}`
                await pressButton(name)
                await waitFor(
                  `document.querySelector('.options-sheet-body')?.contains(document.activeElement) === true`,
                  `${where}: focus missed the choices`,
                )
                if (close === 'Done') {
                  const fits = await evaluate(`(() => {
                  const sheet=document.querySelector('.options-sheet')
                  const box=sheet.getBoundingClientRect()
                  const body=sheet.querySelector('.options-sheet-body')
                  return box.top>=0 && Math.abs(box.bottom-innerHeight)<1 && body.scrollWidth<=body.clientWidth &&
                    [...sheet.querySelectorAll('.options-sheet-close,.options-sheet-title,.options-sheet-done')].every(el=>{
                      const r=el.getBoundingClientRect()
                      return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
                    })
                })()`)
                  if (!fits) throw new Error(`${where}: sheet does not fit the viewport`)
                  for (let i = 0; i < 12; i++) {
                    await pressKey('Tab', 9)
                    await waitFor(
                      `document.querySelector('.options-sheet')?.contains(document.activeElement) === true`,
                      `${where}: Tab escaped`,
                      10,
                    )
                  }
                }
                // The first press must land even with an invalid draft. A blur that expands
                // the sheet between pointer down and up moves the target out of reach.
                if (name === 'Filters' && close !== 'Done') {
                  await evaluate(`(() => {
                    const field = document.querySelector('.video-filters input[inputmode="numeric"]')
                    field.focus()
                    field.select()
                  })()`)
                  await send('Input.insertText', { text: '0' })
                  if (close === 'Escape') {
                    await pressButton('Apply')
                    await waitFor(
                      `document.activeElement.matches('.video-filters input[aria-invalid="true"]')`,
                      `${where}: Apply missed the invalid field`,
                      10,
                    )
                  }
                }
                if (close === 'Escape') await pressKey('Escape', 27)
                else await pressButton(close)
                await waitFor(
                  `document.querySelector('.options-sheet') === null && document.activeElement.closest('.video-list-heading') !== null`,
                  `${where}: focus did not return`,
                  30,
                )
                if ((await focusedRoleAndName()) !== `button ${name}`)
                  throw new Error(`${where}: wrong opener focused`)
              }
            }
          }
        }),
    )

    await walk(
      'state: the phone video list reads as rows with Sort by, stretched links and expandable figures at 375 and 320 (stillstats#573)',
      () =>
        withFlags(phoneListFlags, async () => {
          type Box = {
            top: number
            bottom: number
            left: number
            right: number
            width: number
            height: number
          }
          type RowRead = {
            row: Box
            title: Box | null
            titleText: string
            figure: Box | null
            figureText: string
            figureTextRight: number | null
            metaText: string
            disclosure: (Box & { label: string; expanded: string | null }) | null
          }
          type ListRead = {
            overflow: boolean
            hasTable: boolean
            sortValue: string | null
            sortLabel: string | null
            sortBox: Box | null
            listBox: Box | null
            rows: RowRead[]
          }
          const readPhoneList = () =>
            evaluate(`(() => {
              const boxOf = (el) => {
                if (!el) return null
                const r = el.getBoundingClientRect()
                return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }
              }
              const list = document.querySelector('.video-list')
              if (!list) return null
              const sort = ${sortByExpr}
              const ul = list.querySelector('.video-list-phone-rows')
              const rows = [...list.querySelectorAll('.video-list-phone-row')].map((row) => {
                const title = row.querySelector('.video-list-phone-title')
                const figure = row.querySelector('.video-list-phone-sort-figure')
                const figureTextEl = figure?.querySelector('span:nth-child(2)') ?? figure
                let figureTextRight = null
                if (figureTextEl) {
                  const range = document.createRange()
                  range.selectNodeContents(figureTextEl)
                  figureTextRight = range.getBoundingClientRect().right
                }
                const meta = row.querySelector('.video-list-phone-meta')
                const button = row.querySelector('button.video-list-phone-disclosure')
                const btnBox = boxOf(button)
                return {
                  row: boxOf(row),
                  title: boxOf(title),
                  titleText: title?.textContent?.trim() ?? '',
                  figure: boxOf(figure),
                  figureText: figure?.textContent?.trim() ?? '',
                  figureTextRight,
                  metaText: meta?.textContent?.trim() ?? '',
                  disclosure: button && btnBox
                    ? {
                        ...btnBox,
                        label: button.getAttribute('aria-label') ?? '',
                        expanded: button.getAttribute('aria-expanded'),
                      }
                    : null,
                }
              })
              return {
                overflow: document.documentElement.scrollWidth > innerWidth + 1,
                hasTable: list.querySelector('table') !== null,
                sortValue: sort?.value ?? null,
                sortLabel: sort?.selectedOptions?.[0]?.text ?? null,
                sortBox: boxOf(sort),
                listBox: boxOf(ul),
                rows,
              }
            })()`) as Promise<ListRead | null>

          const savedPrefs = (await preferencesCall('GET')) as object
          const problems: string[] = []
          try {
            for (const theme of ['light', 'dark'] as const) {
              await preferencesCall('PUT', { ...savedPrefs, theme })
              for (const [label, metrics] of [
                ['375x812', narrow],
                ['320x568', phone320],
              ] as const) {
                const where = `${theme} at ${label}:`
                await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
                await goTo({ path: '/app/?window=last28', page: false })
                await waitFor(
                  `document.querySelectorAll('.video-list-phone-row a.video-list-phone-title').length > 0 && (${sortByExpr}) !== null`,
                  `${where} phone video rows and Sort by did not render`,
                )

                const initial = await readPhoneList()
                if (!initial || initial.hasTable || initial.rows.length === 0) {
                  problems.push(
                    `${where} expected phone rows without table: ${JSON.stringify(initial)}`,
                  )
                  continue
                }
                if (initial.overflow)
                  problems.push(`${where} horizontal overflow on initial render`)
                if (initial.sortValue !== '-publishedAt') {
                  problems.push(
                    `${where} expected default sort -publishedAt, got ${initial.sortValue}`,
                  )
                }
                if (
                  initial.sortBox &&
                  initial.listBox &&
                  initial.sortBox.bottom > initial.listBox.top + 1
                ) {
                  problems.push(`${where} Sort by does not sit above the rows`)
                }
                const first = initial.rows[0]
                if (!first?.title || !first.figure || !first.disclosure) {
                  problems.push(
                    `${where} first row missing title, figure or disclosure: ${JSON.stringify(first)}`,
                  )
                  continue
                }
                if (first.figure.left < first.title.right - 1) {
                  problems.push(
                    `${where} sorted figure overlaps title: title=${JSON.stringify(first.title)} figure=${JSON.stringify(first.figure)}`,
                  )
                }
                if (
                  first.figure.right > first.row.right + 1 ||
                  (first.figureTextRight !== null && first.figureTextRight > first.row.right + 1) ||
                  first.disclosure.right > first.row.right + 1
                ) {
                  problems.push(`${where} row content runs past row right edge`)
                }
                if (first.disclosure.width < 43.5 || first.disclosure.height < 43.5) {
                  problems.push(
                    `${where} disclosure touch target below 44px: ${JSON.stringify(first.disclosure)}`,
                  )
                }
                if (!first.disclosure.label.includes(first.titleText)) {
                  problems.push(
                    `${where} disclosure label "${first.disclosure.label}" missing title "${first.titleText}"`,
                  )
                }

                // Verify stretched link hits on the sort figure and disclosure sits above it.
                const hitCheck = (await evaluate(`(() => {
                  const row = document.querySelector('.video-list-phone-row')
                  if (!row) return null
                  row.scrollIntoView({ block: 'center' })
                  const title = row.querySelector('a.video-list-phone-title')
                  const figure = row.querySelector('.video-list-phone-sort-figure')
                  const button = row.querySelector('button.video-list-phone-disclosure')
                  const fRect = figure?.getBoundingClientRect()
                  const bRect = button?.getBoundingClientRect()
                  const figHit = fRect ? document.elementFromPoint(fRect.left + fRect.width / 2, fRect.top + fRect.height / 2) : null
                  const btnHit = bRect ? document.elementFromPoint(bRect.left + bRect.width / 2, bRect.top + bRect.height / 2) : null
                  const rowRect = row.getBoundingClientRect()
                  const edgeHits = [rowRect.top + 4, rowRect.bottom - 4].map(
                    (y) => document.elementFromPoint(rowRect.left + rowRect.width / 2, y)?.closest('a') === title,
                  )
                  return {
                    edgesHitTitleLink: edgeHits.every(Boolean),
                    figureHitsTitleLink: figHit === title || Boolean(figHit?.closest('a') === title),
                    disclosureHitsButton: btnHit === button || Boolean(btnHit?.closest('button') === button),
                  }
                })()`)) as {
                  edgesHitTitleLink: boolean
                  figureHitsTitleLink: boolean
                  disclosureHitsButton: boolean
                } | null
                if (
                  !hitCheck?.edgesHitTitleLink ||
                  !hitCheck.figureHitsTitleLink ||
                  !hitCheck.disclosureHitsButton
                ) {
                  problems.push(
                    `${where} stretched-link hit test failed: ${JSON.stringify(hitCheck)}`,
                  )
                }

                // Every choice of the closed Sort by control fits whole, with no ellipsis.
                const cutChoices = (await evaluate(`(() => {
                  const select = ${sortByExpr}
                  const style = getComputedStyle(select)
                  const room = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
                  const context = document.createElement('canvas').getContext('2d')
                  context.font = style.font
                  context.letterSpacing = style.letterSpacing
                  return [...select.options]
                    .map(({ text }) => ({ text, width: context.measureText(text).width, room }))
                    .filter(({ width }) => width > room)
                })()`)) as unknown[]
                if (cutChoices.length > 0) {
                  problems.push(`${where} Sort by cuts choices: ${JSON.stringify(cutChoices)}`)
                }

                await evaluate(`(() => {
                  const select = ${sortByExpr}
                  select.value = '-engagedViews'
                  select.dispatchEvent(new Event('change', { bubbles: true }))
                })()`)
                await waitFor(
                  `location.search.includes('sort=-engagedViews') && document.querySelectorAll('.video-list-phone-row a.video-list-phone-title').length > 0`,
                  `${where} changing Sort by to -engagedViews did not update list`,
                )
                const byEngaged = await readPhoneList()
                const engagedFirst = byEngaged?.rows[0]
                if (
                  !byEngaged ||
                  byEngaged.overflow ||
                  byEngaged.sortValue !== '-engagedViews' ||
                  !engagedFirst?.title ||
                  !engagedFirst.figure ||
                  engagedFirst.figure.left < engagedFirst.title.right - 1 ||
                  engagedFirst.figureText === first.figureText
                ) {
                  problems.push(
                    `${where} after -engagedViews sort: ${JSON.stringify(byEngaged?.rows[0])}`,
                  )
                }

                await evaluate(
                  `document.querySelector('.video-list-phone-row button.video-list-phone-disclosure')?.click()`,
                )
                await waitFor(
                  `document.querySelector('.video-list-phone-row button.video-list-phone-disclosure')?.getAttribute('aria-expanded') === 'true' && document.querySelector('.video-list-phone-details') !== null`,
                  `${where} disclosure did not expand remaining figures`,
                )
                const expandedCheck = (await evaluate(`(() => {
                  const details = document.querySelector('.video-list-phone-details')
                  const row = document.querySelector('.video-list-phone-row')
                  const dRect = details?.getBoundingClientRect()
                  const rRect = row?.getBoundingClientRect()
                  return {
                    overflow: document.documentElement.scrollWidth > innerWidth + 1,
                    figureCount: details?.querySelectorAll('.video-list-phone-figure').length ?? 0,
                    insideRow: Boolean(dRect && rRect && dRect.right <= rRect.right + 1),
                  }
                })()`)) as { overflow: boolean; figureCount: number; insideRow: boolean }
                if (
                  expandedCheck.overflow ||
                  expandedCheck.figureCount === 0 ||
                  !expandedCheck.insideRow
                ) {
                  problems.push(
                    `${where} expanded row layout problem: ${JSON.stringify(expandedCheck)}`,
                  )
                }
                await evaluate(
                  `document.querySelector('.video-list-phone-row button.video-list-phone-disclosure')?.click()`,
                )
                await waitFor(
                  `document.querySelector('.video-list-phone-row button.video-list-phone-disclosure')?.getAttribute('aria-expanded') === 'false' && document.querySelector('.video-list-phone-details') === null`,
                  `${where} disclosure did not collapse`,
                )
              }
            }

            await send('Emulation.setFocusEmulationEnabled', { enabled: true })
            await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
            await goTo({
              path: '/app/?window=last28&sort=-engagedViews&page=2&pageSize=10&format=video',
              page: false,
            })
            await waitFor(
              `(${sortByExpr})?.value === '-engagedViews' && document.querySelector('.video-list table') === null`,
              'Phone video list did not render before resize across 40rem',
            )
            await evaluate(`(${sortByExpr})?.focus()`)
            await send('Emulation.setDeviceMetricsOverride', { ...zoomed720, mobile: false })
            await waitFor(
              `document.querySelector('.video-list table') !== null && (${sortByExpr}) === null`,
              'Video list did not swap to table at 720x450',
            )
            const wideAfterResize = (await evaluate(`({
              search: location.search,
              focusedActiveHeading:
                document.activeElement ===
                document.querySelector('.video-list th[aria-sort="descending"] button.sortable-heading'),
            })`)) as { search: string; focusedActiveHeading: boolean }
            if (
              !wideAfterResize.search.includes('sort=-engagedViews') ||
              !wideAfterResize.search.includes('page=2') ||
              !wideAfterResize.search.includes('pageSize=10') ||
              !wideAfterResize.search.includes('format=video')
            ) {
              problems.push(`Resize to 720x450 lost route parameters: ${wideAfterResize.search}`)
            }
            if (!wideAfterResize.focusedActiveHeading) {
              problems.push('Resize to 720x450 lost focus from Sort by to active sort heading')
            }
            await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
            await waitFor(
              `document.querySelector('.video-list table') === null && (${sortByExpr})?.value === '-engagedViews'`,
              'Video list did not swap back to phone rows at 375x812',
            )
            const narrowAfterResize = (await evaluate(`({
              search: location.search,
              focusedSortBy: document.activeElement === (${sortByExpr}),
            })`)) as { search: string; focusedSortBy: boolean }
            if (
              !narrowAfterResize.search.includes('sort=-engagedViews') ||
              !narrowAfterResize.search.includes('page=2') ||
              !narrowAfterResize.search.includes('pageSize=10') ||
              !narrowAfterResize.search.includes('format=video')
            ) {
              problems.push(
                `Resize back to 375x812 lost route parameters: ${narrowAfterResize.search}`,
              )
            }
            if (!narrowAfterResize.focusedSortBy) {
              problems.push('Resize back to 375x812 lost focus from active sort heading to Sort by')
            }

            await send('Emulation.setLocaleOverride', { locale: 'pt-BR' })
            for (const [label, metrics] of [
              ['375x812', narrow],
              ['320x568', phone320],
            ] as const) {
              await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
              await goTo({ path: '/app/?window=last28', page: false })
              await waitFor(
                `document.querySelectorAll('.video-list-phone-row a.video-list-phone-title').length > 0`,
                `pt-BR at ${label}: phone video rows did not render`,
              )
              const localized = await readPhoneList()
              const firstLocalized = localized?.rows[0]
              if (
                !localized ||
                localized.overflow ||
                !firstLocalized?.row ||
                firstLocalized.figureTextRight === null ||
                firstLocalized.figureTextRight > firstLocalized.row.right + 1
              ) {
                problems.push(
                  `pt-BR at ${label}: localized sort figure overflowed (${JSON.stringify({ overflow: localized?.overflow, figureText: firstLocalized?.figureText, figureTextRight: firstLocalized?.figureTextRight, rowRight: firstLocalized?.row?.right })})`,
                )
              }
            }
          } finally {
            await send('Emulation.setLocaleOverride', { locale: '' })
            await send('Emulation.setFocusEmulationEnabled', { enabled: false })
            await preferencesCall('PUT', savedPrefs)
            await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        }),
    )

    await walk(
      'state: from 40rem up and with release_phone_controls off, the video list table is unchanged (stillstats#573)',
      async () => {
        type TableState = {
          hasTable: boolean
          hasSortBy: boolean
          hasPhoneRows: boolean
          width: number
          height: number
          headings: string[]
          noteButtons: (string | null)[]
        }
        const readTableState = async (
          flags: Record<string, boolean>,
          metrics: { width: number; height: number; deviceScaleFactor: number },
          mobile: boolean,
        ): Promise<TableState> => {
          let result: TableState | null = null
          await withFlags(flags, async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile })
            await goTo({ path: '/app/?window=last28', page: false })
            await waitFor(
              `document.querySelector('.video-list table tbody tr') !== null`,
              `Table did not render at ${metrics.width}x${metrics.height}`,
            )
            result = (await evaluate(`(() => {
              const list = document.querySelector('.video-list')
              const table = list?.querySelector('table')
              const r = table?.getBoundingClientRect()
              return {
                hasTable: table !== null,
                hasSortBy: (${sortByExpr}) !== null,
                hasPhoneRows: list?.querySelector('.video-list-phone-rows') !== null,
                width: r?.width ?? 0,
                height: r?.height ?? 0,
                headings: [...(table?.querySelectorAll('thead th') ?? [])].map((th) => th.textContent?.trim()),
                noteButtons: [...(table?.querySelectorAll('thead button[aria-haspopup]') ?? [])].map((b) => b.getAttribute('aria-label')),
              }
            })()`)) as TableState
          })
          if (!result) throw new Error(`No table state read at ${metrics.width}x${metrics.height}`)
          return result
        }

        const problems: string[] = []
        try {
          for (const [label, metrics] of [
            ['1440x900', wideAt(1440)],
            ['720x450', zoomed720],
          ] as const) {
            const off = await readTableState(phoneListOffFlags, metrics, false)
            const on = await readTableState(phoneListFlags, metrics, false)
            if (
              !on.hasTable ||
              on.hasSortBy ||
              on.hasPhoneRows ||
              Math.abs(on.width - off.width) > 0.5 ||
              Math.abs(on.height - off.height) > 0.5 ||
              JSON.stringify(on.headings) !== JSON.stringify(off.headings) ||
              JSON.stringify(on.noteButtons) !== JSON.stringify(off.noteButtons) ||
              on.noteButtons.includes(sectionNoteName)
            ) {
              problems.push(
                `At ${label} table changed: off=${JSON.stringify(off)} on=${JSON.stringify(on)}`,
              )
            }
          }
          for (const [label, metrics] of [
            ['375x812', narrow],
            ['320x568', phone320],
          ] as const) {
            const off = await readTableState(phoneListOffFlags, metrics, true)
            if (
              !off.hasTable ||
              off.hasSortBy ||
              off.hasPhoneRows ||
              off.noteButtons.includes(sectionNoteName) ||
              off.noteButtons.length === 0
            ) {
              problems.push(`At ${label} with flag off table changed: ${JSON.stringify(off)}`)
            }
          }
        } finally {
          await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        }
        if (problems.length > 0) throw new Error(problems.join('; '))
      },
    )
  }

  // stillstats#280: in Everything in light mode at 1440px, Last 28 days under Week on the sample
  // channel. The walk reads the summary from the stub over HTTP, as the app does, to know which week holds each
  // upload. Each plot draws its points across its chart's full width (the plots draw no margin), so
  // a week's point sits at its index over the last index of that width. On every plot, each marker
  // in both rows sits at the point of a week that holds an upload, one marker for each such week in
  // order, and the plot's upload lines sit at the same points.
  await walk('state: under Week on Last 28 days, each upload marker sits on its week', async () => {
    const summary = (await (
      await fetch(`${stub.origin}/api/channels/${sampleChannel.id}/summary?window=last28`)
    ).json()) as ChannelSummaryAnswer
    const days = summary.daily.map(({ day }) => day)
    const mondayOf = (day: string) => {
      const date = new Date(`${day}T00:00:00Z`)
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7))
      return date.toISOString().slice(0, 10)
    }
    const weeks = [...new Set(days.map(mondayOf))]
    const held = [
      ...new Set(
        summary.uploads
          .filter(({ publishDay }) => days.includes(publishDay))
          .map(({ publishDay }) => weeks.indexOf(mondayOf(publishDay))),
      ),
    ].toSorted((a, b) => a - b)
    if (weeks.length < 2 || held.length < 2) {
      throw new Error(
        `Last 28 days holds ${weeks.length} weeks and uploads in ${held.length}, too few to place`,
      )
    }
    try {
      await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
      await goTo({ path: '/app/?window=last28&group=week', page: false })
      await waitFor(
        `document.querySelectorAll('fieldset.upload-markers .upload-marker').length > 0`,
        'No upload marker under Week',
      )
      const drawn = (await evaluate(`(() => {
        const section = document.querySelector('section.metric-charts')
        const centreOf = (element) => {
          const box = element.getBoundingClientRect()
          return box.left + box.width / 2
        }
        const xsOf = (elements) => [...elements].map(centreOf).sort((a, b) => a - b)
        return {
          plots: [...section.querySelectorAll('.metric-chart .chart-plot')].map((plot) => {
            const { left, width } = plot.querySelector('.cursor-plot-chart svg').getBoundingClientRect()
            const axis = plot.closest('.metric-chart').nextElementSibling
            return {
              left, width, lines: xsOf(plot.querySelectorAll('.upload-day-line')),
              ticks: xsOf(axis.querySelectorAll('.chart-tick')),
              dots: xsOf(plot.querySelectorAll('svg circle')),
            }
          }),
          rows: [...section.querySelectorAll('.upload-markers')].map((row) =>
            xsOf(row.querySelectorAll('.upload-marker')),
          ),
        }
      })()`)) as {
        plots: { left: number; width: number; lines: number[]; ticks: number[]; dots: number[] }[]
        rows: number[][]
      }
      const misplaced: string[] = []
      drawn.plots.forEach((plot, at) => {
        const allWeeks = weeks.map((_, i) => plot.left + (plot.width * i) / (weeks.length - 1))
        if (
          plot.ticks.length !== weeks.length ||
          allWeeks.some((x, i) => Math.abs(x - (plot.ticks[i] ?? 0)) >= 1)
        ) {
          misplaced.push(`plot ${at + 1}'s ticks at ${plot.ticks}, its weeks at ${allWeeks}`)
        }
        if (at === 0 && allWeeks.some((x) => !plot.dots.some((dot) => Math.abs(x - dot) < 1))) {
          misplaced.push(`engaged views dots at ${plot.dots}, its weeks at ${allWeeks}`)
        }
        const points = held.map((week) => plot.left + (plot.width * week) / (weeks.length - 1))
        const off = (xs: number[]) =>
          xs.length !== points.length || xs.some((x, k) => Math.abs(x - (points[k] ?? 0)) >= 1)
        if (off(plot.lines)) {
          misplaced.push(`plot ${at + 1}'s lines at ${plot.lines}, its points at ${points}`)
        }
        drawn.rows.forEach((row, index) => {
          if (off(row)) {
            misplaced.push(`row ${index + 1} at ${row}, plot ${at + 1}'s points at ${points}`)
          }
        })
      })
      if (drawn.plots.length === 0 || drawn.rows.length === 0 || misplaced.length > 0) {
        throw new Error(
          `Under Week the upload markers are off their weeks' points: ${drawn.plots.length} plots, ${drawn.rows.length} rows; ${misplaced.join('; ')}`,
        )
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await goTo({ path: '/app/', page: false })
    }
  })

  // stillstats#257, which settles stillstats#135 and stillstats#247 and widens stillstats#255's
  // step on the charts' top (stillstats#167). In Everything in light mode, with the summary's read
  // held by the DevTools Fetch domain, each grid child of the summary's placeholder that carries a
  // card type is where the landed grid's is once the read lands: its card's left edge, top on the
  // page and height, and the charts' and the numbers table's tops alone, as their heights are their
  // content's (the table's top since stillstats#310). On the paid sample channel, whose currency,
  // no-format and history notes show, at 1440px and 375px, the placeholder holds every card of the
  // layout since stillstats#133 (stillstats#135), and on the Live summary, at zero engaged views,
  // too (creator-analytics#242); at 1440x900 a label-and-number card, views, is
  // shorter than the engaged views card, the cards of each row share one height, and the charts
  // start within the window's first 900px; and at 375px the watch hours card is as tall as its
  // content (stillstats#247). On the free sample channel, the same held read at 1440px and 375px,
  // and at 1440px the impressions and CTR cards, which say no history is stored, are as tall as
  // their row's other cards and no taller than the paid channel's impressions card.
  {
    type SummaryBox = { type: string; left: number; top: number; height: number }
    // The charts and the numbers table, whose height is their content's: their tops alone count.
    const sectionCards = ['charts', 'numbersTable']
    // The metric cards and the Subscribers card, each as tall as its type's lines.
    const rowSharers = everythingCards.filter(
      (type) => type !== 'getMoreViews' && !sectionCards.includes(type),
    )
    const widths = [
      ['1440px', wideAt(1440)],
      ['375px', narrow],
    ] as const
    const at = (value: number) => `${value.toFixed(1)}px`
    /** The landed summary grid, as an expression. */
    const landedGrid = `[...document.querySelectorAll('.summary-grid')].find((each) => each.closest('.placeholders') === null)`
    /**
     * Each grid child of the summary's placeholder, or of its landed grid, that carries a card type,
     * in order: its card's left edge, top on the page and height, or the child's own for the charts
     * and the numbers table. Null with no such grid on view.
     */
    const summaryBoxesOf = (placeholder: boolean) =>
      evaluate(`(() => {
        const grid = [...document.querySelectorAll('.summary-grid')].find((each) => (each.closest('.placeholders') !== null) === ${placeholder})
        if (!grid) return null
        return [...grid.children].filter((child) => child.dataset.cardType).map((child) => {
          const type = child.dataset.cardType
          const card = ${JSON.stringify(sectionCards)}.includes(type)
            ? child
            : child.querySelector('.card, .short-card, .placeholder-card, .placeholder-short-card') ?? child
          const box = card.getBoundingClientRect()
          return { type, left: box.left, top: box.top + scrollY, height: box.height }
        })
      })()`) as Promise<SummaryBox[] | null>
    /**
     * How the landed grid's boxes differ from the placeholder's, one line each; the charts' and the
     * numbers table's tops only with `charts`, and the table's only with `table` too.
     */
    const landingProblems = (
      place: SummaryBox[],
      landed: SummaryBox[] | null,
      charts: boolean,
      table: boolean,
    ): string[] => {
      if (!landed) return ['no landed summary grid shows']
      const typesOf = (boxes: SummaryBox[]) => boxes.map(({ type }) => type).join(', ')
      if (typesOf(place) !== typesOf(landed)) {
        return [`the placeholder holds ${typesOf(place)} where ${typesOf(landed)} land`]
      }
      return place.flatMap((held, index) => {
        const card = landed[index] as SummaryBox
        const section = sectionCards.includes(held.type)
        if (section && !charts) return []
        if (held.type === 'numbersTable' && !table) return []
        const keys = section ? (['top'] as const) : (['left', 'top', 'height'] as const)
        return keys
          .filter((key) => Math.abs(held[key] - card[key]) > 0.5)
          .map(
            (key) => `${held.type}'s ${key} is ${at(held[key])} held and ${at(card[key])} landed`,
          )
      })
    }
    /**
     * Loads the channel summary at `path`, /app/ by default, with its read held, reads the
     * placeholder's boxes, lets the read go and reads the landed grid's until they are the
     * placeholder's or 10 seconds pass, as the charts' chunk can land after the numbers. Returns the
     * landed boxes and how they differ from the placeholder's, the charts' and the numbers
     * table's tops counted only with `charts`, and the table's only with `table` too.
     */
    async function summaryLanding(
      where: string,
      {
        charts = true,
        table = true,
        path = '/app/',
      }: { charts?: boolean; table?: boolean; path?: string } = {},
    ): Promise<{ landed: SummaryBox[]; problems: string[] }> {
      heldSummaryReads.length = 0
      await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/summary*' }] })
      try {
        await send('Page.navigate', { url: `${stub.origin}${path}` })
        await waitFor(
          `document.querySelector('.placeholders .summary-grid > [data-card-type]') !== null`,
          `${where} the summary placeholder held no card's place`,
        )
        await awaitHeldSummaryRead(`${where} the summary read was never held`)
        const place = await summaryBoxesOf(true)
        if (!place) throw new Error(`${where} no summary placeholder shows`)
        await send('Fetch.disable')
        let landed = await summaryBoxesOf(false)
        let problems = landingProblems(place, landed, charts, table)
        for (let attempt = 0; attempt < 100 && problems.length > 0; attempt++) {
          await delay(100)
          landed = await summaryBoxesOf(false)
          problems = landingProblems(place, landed, charts, table)
        }
        if (!landed) throw new Error(`${where} the summary never landed`)
        return {
          landed,
          problems: problems.map((problem) => `the summary moved as it landed: ${problem}`),
        }
      } finally {
        await send('Fetch.disable')
      }
    }
    /** The landed box of the card of `type`, failing when there is none. */
    const boxOf = (landed: SummaryBox[], type: string, where: string): SummaryBox => {
      const box = landed.find((each) => each.type === type)
      if (!box) throw new Error(`${where} no ${type} card landed`)
      return box
    }
    for (const [width, metrics] of widths) {
      await walk(`state: the summary's cards are as tall as their type's lines at ${width}`, () =>
        withFlags({}, async () => {
          const where = `At ${width}`
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          const { landed, problems } = await summaryLanding(where)
          // The sample channel has no live video, so its Live summary answers zero engaged views,
          // and the engaged views card, with no ratio line, lands in its place too. The window holds
          // no live upload, so the numbers table moves up by the upload marker row, the cost
          // creator-analytics#509 accepted, and its top is not compared.
          const live = await summaryLanding(`${where} on Live`, {
            path: '/app/?format=live',
            table: false,
          })
          problems.push(...live.problems.map((problem) => `on Live ${problem}`))
          if (width === '1440px') {
            const views = boxOf(landed, 'views', where)
            const engaged = boxOf(landed, 'engagedViews', where)
            if (views.height >= engaged.height - 0.5) {
              problems.push(
                `the views card is ${at(views.height)}, not shorter than the engaged views card's ${at(engaged.height)}`,
              )
            }
            // The cards of one grid row share a top at this width.
            for (const card of landed.filter(({ type }) => !sectionCards.includes(type))) {
              const first = landed.find((other) => Math.abs(other.top - card.top) < 0.5)
              if (first && first !== card && Math.abs(first.height - card.height) > 0.5) {
                problems.push(
                  `${card.type} is ${at(card.height)} in a row with ${first.type} at ${at(first.height)}`,
                )
              }
            }
            const charts = boxOf(landed, 'charts', where)
            if (charts.top > 900)
              problems.push(`the charts start at ${at(charts.top)}, below 900px`)
          } else {
            const watch = (await evaluate(`(() => {
                const card = ${landedGrid}?.querySelector(':scope > [data-card-type="watchTime"] .card')
                if (!card) return null
                const style = getComputedStyle(card)
                const edges = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
                  .reduce((sum, key) => sum + Number.parseFloat(style[key]), 0)
                const top = card.querySelector('dt').getBoundingClientRect().top
                const bottom = Math.max(...[...card.querySelectorAll('dd')].map((dd) => dd.getBoundingClientRect().bottom))
                return { height: card.getBoundingClientRect().height, content: edges + bottom - top }
              })()`)) as { height: number; content: number } | null
            if (!watch) throw new Error(`${where} no watch hours card landed`)
            if (Math.abs(watch.height - watch.content) > 0.5) {
              problems.push(
                `the watch hours card is ${at(watch.height)}, its content ${at(watch.content)}`,
              )
            }
          }
          if (problems.length > 0) throw new Error(`${where}: ${problems.join('; ')}`)
        }),
      )
    }

    await walk("state: the free sample channel's cards are as tall as their type's lines", () =>
      withFlags({}, async () => {
        try {
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
          const paid = await summaryLanding('On the paid sample channel at 1440px')
          const ceiling = boxOf(paid.landed, 'impressions', 'On the paid sample channel').height
          const problems: string[] = []
          stub.setTier('free')
          for (const [width, metrics] of widths) {
            const where = `On the free sample channel at ${width}`
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const landing = await summaryLanding(where)
            const { landed } = landing
            problems.push(...landing.problems.map((problem) => `at ${width} ${problem}`))
            for (const type of ['impressions', 'ctr']) {
              const message = await evaluate(
                `${landedGrid}?.querySelector(':scope > [data-card-type="${type}"] .card-message')?.textContent ?? null`,
              )
              if (message === null) throw new Error(`${where} the ${type} card shows a number`)
              if (width !== '1440px') continue
              const card = boxOf(landed, type, where)
              const mates = landed.filter(
                (other) => rowSharers.includes(other.type) && Math.abs(other.top - card.top) < 0.5,
              )
              const off = mates.filter(({ height }) => Math.abs(height - card.height) > 0.5)
              if (off.length > 0 || card.height > ceiling + 0.5) {
                problems.push(
                  `at ${width} the ${type} card is ${at(card.height)}, its row ${off.map((each) => `${each.type} ${at(each.height)}`).join(', ') || 'as tall'}, the paid channel's impressions card ${at(ceiling)}`,
                )
              }
            }
          }
          if (problems.length > 0) {
            throw new Error(`On the free sample channel: ${problems.join('; ')}`)
          }
        } finally {
          stub.setTier('paid')
        }
      }),
    )

    // stillstats#309: where the revenue card lands with a sentence in place of its number, nothing on
    // the summary moves as it lands, in Everything and Revenue only at 1280px, 1024px, 768px and
    // 375px. Without revenue consent from the first load, with no flag on and with the phone flags
    // on as production runs them. On a channel that earns nothing from the second read of a page
    // load, a press on Shorts, as only the first answer tells it earns nothing.
    for (const [width, metrics] of [
      ['1280px', wideAt(1280)],
      ['1024px', wideAt(1024)],
      ['768px', wideAt(768)],
      ['375px', narrow],
    ] as const) {
      await walk(
        `state: the revenue card's sentence lands in its place at ${width} (stillstats#309)`,
        async () => {
          const problems: string[] = []
          const phoneFlags = { release_phone_controls: true, release_phone_retention: true }
          /** Runs `check` in each layout, under `flags`, at this width, which the flags' load resets. */
          const inEachLayout = async (
            state: string,
            flags: Record<string, boolean>,
            check: (where: string) => Promise<string[]>,
          ) => {
            await withFlags(flags, async () => {
              await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
              try {
                for (const [name, layout] of [
                  ['Everything', 'everything'],
                  ['Revenue only', 'revenue_only'],
                ] as const) {
                  const where = `${state} in ${name}`
                  await preferencesCall('PUT', { layout: appliedCopyOf(layout) })
                  problems.push(...(await check(where)).map((problem) => `${where}: ${problem}`))
                }
              } finally {
                await preferencesCall('PUT', { layout: appliedCopyOf('everything') })
              }
            })
          }
          const heldSentence = `document.querySelector('.placeholders [data-card-type="revenue"]')?.textContent ?? ''`
          try {
            stub.setRevenueConsented(false)
            for (const [name, flags] of [
              ['no flag', {}],
              ['the phone flags', phoneFlags],
            ] as const) {
              await inEachLayout(
                `without revenue consent, with ${name} on,`,
                flags,
                async (where) => {
                  const { problems: moved } = await summaryLanding(where)
                  return moved
                },
              )
            }
            stub.setRevenueConsented(true)
            stub.setRevenueReported(false)
            await inEachLayout('with no revenue', {}, async (where) => {
              await goTo({ path: '/app/', page: false })
              await waitFor(
                `${landedGrid}?.querySelector('[data-card-type="revenue"] .card-message') != null`,
                `${where} no sentence landed on the revenue card`,
              )
              heldSummaryReads.length = 0
              await send('Fetch.enable', {
                patterns: [{ urlPattern: '*/api/channels/*/summary*' }],
              })
              try {
                const { x, y } = await centreOf(await control('radio', 'Shorts'))
                await pressAt(x, y)
                await waitFor(
                  `document.querySelector('.placeholders .summary-grid') !== null`,
                  `${where} a press on Shorts showed no placeholder`,
                )
                await awaitHeldSummaryRead(`${where} the summary read was never held`)
                const place = await summaryBoxesOf(true)
                if (!place) throw new Error(`${where} no summary placeholder shows`)
                const sentence = await evaluate(heldSentence)
                await send('Fetch.disable')
                let off = landingProblems(place, await summaryBoxesOf(false), true, true)
                for (let attempt = 0; attempt < 30 && off.length > 0; attempt++) {
                  await delay(100)
                  off = landingProblems(place, await summaryBoxesOf(false), true, true)
                }
                return sentence === '' ? ['the place holds no sentence', ...off] : off
              } finally {
                await send('Fetch.disable')
              }
            })
          } finally {
            stub.setRevenueConsented(true)
            stub.setRevenueReported(true)
          }
          if (problems.length > 0) throw new Error(`At ${width} ${problems.join('; ')}`)
        },
      )
    }

    // stillstats#634: with the phone flags on as production runs them, and Everything applied with
    // the Average viewed card, set through the preferences API as the layout dialog does, the
    // summary lands in its placeholder's places on Last 28 days, where the card holds the change
    // line's place, at 1280px and 375px, in light and dark mode: every card's left edge, top and
    // height, the Average viewed card's among them, and the charts' top. The card lands with its
    // figure as a percent, and at 1280px it is as tall as its row's other cards. With Average
    // viewed as the only chart, the chart's height and the table's top land in place too
    // (stillstats#635).
    for (const [width, metrics] of [
      ['1280px', wideAt(1280)],
      ['375px', narrow],
    ] as const) {
      for (const scheme of ['light', 'dark'] as const) {
        await walk(
          `state: the Average viewed card lands in its placeholder's place at ${width}${scheme === 'dark' ? ' in dark mode' : ''} (stillstats#634)`,
          () =>
            withFlags(
              {
                release_phone_controls: true,
                release_phone_retention: true,
              },
              async () => {
                const where = `With the Average viewed card at ${width}${scheme === 'dark' ? ' in dark mode' : ''}`
                await send('Emulation.setEmulatedMedia', {
                  features: [{ name: 'prefers-color-scheme', value: scheme }],
                })
                await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
                await goTo({ path: '/app/', page: false })
                await preferencesCall('PUT', { layout: appliedCopyOf('everything') })
                try {
                  const { landed, problems } = await summaryLanding(where, {
                    path: '/app/?window=last28',
                  })
                  const card = boxOf(landed, 'averageViewPercentage', where)
                  const figure = await evaluate(
                    `${landedGrid}?.querySelector(':scope > [data-card-type="averageViewPercentage"] .card-number')?.textContent ?? null`,
                  )
                  if (typeof figure !== 'string' || !/^\d[\d,.]*%$/.test(figure)) {
                    problems.push(`the card shows ${JSON.stringify(figure)}, not a percent`)
                  }
                  if (width === '1280px') {
                    const mates = landed.filter(
                      (other) =>
                        rowSharers.includes(other.type) && Math.abs(other.top - card.top) < 0.5,
                    )
                    const off = mates.filter(({ height }) => Math.abs(height - card.height) > 0.5)
                    if (mates.length < 2 || off.length > 0) {
                      problems.push(
                        `the card is ${at(card.height)}, its row ${mates.map((each) => `${each.type} ${at(each.height)}`).join(', ')}`,
                      )
                    }
                  }
                  // Check the chart height and the table below it with Average viewed as the only
                  // chart.
                  await chartsLanding(where, ['Average viewed'], problems, {
                    path: '/app/?window=last28&card=averageViewPercentage',
                  })
                  if (problems.length > 0) throw new Error(`${where}: ${problems.join('; ')}`)
                } finally {
                  await preferencesCall('PUT', { layout: appliedCopyOf('everything') })
                  await send('Emulation.setEmulatedMedia', {
                    features: [{ name: 'prefers-color-scheme', value: 'light' }],
                  })
                }
              },
            ),
        )
      }
    }

    // stillstats#636 and stillstats#591: with the phone flags on as production runs them, and
    // Everything applied with the Average viewed card, the numbers table lands in its
    // placeholder's place, its top and its height, with the charts card's top and
    // height, on Last 28 days at 1280px and 375px: with both average columns shown, in light and
    // dark mode, and in light mode with either alone and with neither. The landed table shows
    // each shown chart's column and no other, at 1280px fits its box with no sideways scroll, and
    // at 375px scrolls sideways inside its box while the page does not; with neither column its
    // cells keep 0.75rem of padding either side. At 1280px, in light and dark mode, the table fits
    // its box by week on Last 28 days, by month on Last 90 days, by quarter on Last 365 days, and
    // by week and by month on Lifetime, whose periods' names carry their year, with both average
    // columns and with either alone, and on Last 7 days with both it does not scroll up and
    // down, and in light mode with the revenue sources shown too. At 1280px no body
    // row is taller than the one-line total row, since the placeholder counts one line a row
    // (stillstats#653).
    for (const [width, metrics] of [
      ['1280px', wideAt(1280)],
      ['375px', narrow],
    ] as const) {
      for (const scheme of ['light', 'dark'] as const) {
        await walk(
          `state: the numbers table's average columns land in its placeholder's place at ${width}${scheme === 'dark' ? ' in dark mode' : ''} (stillstats#636)`,
          () =>
            withFlags(
              {
                release_phone_controls: true,
                release_phone_retention: true,
              },
              async () => {
                const where = `With the average columns at ${width}${scheme === 'dark' ? ' in dark mode' : ''}`
                await send('Emulation.setEmulatedMedia', {
                  features: [{ name: 'prefers-color-scheme', value: scheme }],
                })
                await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
                await goTo({ path: '/app/', page: false })
                await preferencesCall('PUT', { layout: appliedCopyOf('everything') })
                const choices = [
                  [
                    'averageViewDuration,averageViewPercentage',
                    ['Average view duration', 'Average viewed'],
                  ],
                  ...(scheme === 'light'
                    ? ([
                        ['averageViewDuration', ['Average view duration']],
                        ['averageViewPercentage', ['Average viewed']],
                        ['engagedViews', []],
                      ] as const)
                    : []),
                ] as const
                async function tableChecked(
                  shown: string,
                  columns: readonly string[],
                  problems: string[],
                  { upright = false }: { upright?: boolean } = {},
                ): Promise<void> {
                  const table = (await evaluate(`(() => {
                    const box = document.querySelector('section.metric-charts .numbers-table')
                    if (!box) return null
                    const cells = [...box.querySelectorAll('th, td')]
                    return {
                      headings: [...box.querySelectorAll('thead tr:first-child th')].map((th) => th.textContent.replace(/[↑↓]/g, '')),
                      overflow: box.scrollWidth - box.clientWidth,
                      tall: box.scrollHeight - box.clientHeight,
                      tallRows: [...box.querySelectorAll('tbody tr')].filter((tr) => tr.getBoundingClientRect().height > box.querySelector('tfoot tr').getBoundingClientRect().height + 1).length,
                      page: document.documentElement.scrollWidth - innerWidth,
                      paddings: [...new Set(cells.map((cell) => {
                        const style = getComputedStyle(cell)
                        return style.paddingLeft + ' ' + style.paddingRight
                      }))],
                    }
                  })()`)) as {
                    headings: string[]
                    overflow: number
                    tall: number
                    tallRows: number
                    page: number
                    paddings: string[]
                  } | null
                  if (!table) {
                    problems.push(`${shown} no numbers table landed`)
                    return
                  }
                  const averages = table.headings.filter((heading) =>
                    ['Average view duration', 'Average viewed'].includes(heading),
                  )
                  if (averages.join(',') !== columns.join(',')) {
                    problems.push(
                      `${shown} the table's average columns are ${JSON.stringify(averages)}`,
                    )
                  }
                  if (columns.length === 0 && table.paddings.join(',') !== '12px 12px') {
                    problems.push(
                      `${shown} the table's cells are padded ${JSON.stringify(table.paddings)}, not 12px either side`,
                    )
                  }
                  if (width === '1280px' && table.overflow > 0.5) {
                    problems.push(`${shown} the table runs ${at(table.overflow)} past its box`)
                  }
                  if (width === '1280px' && table.tallRows > 0) {
                    problems.push(
                      `${shown} ${table.tallRows} of the table's body rows are taller than its one-line total row`,
                    )
                  }
                  if (upright && table.tall > 0.5) {
                    problems.push(`${shown} the table scrolls ${at(table.tall)} up and down`)
                  }
                  if (width === '375px' && table.overflow <= 0.5) {
                    problems.push(`${shown} the table does not scroll sideways in its box`)
                  }
                  if (table.page > 0.5) {
                    problems.push(`${shown} the page scrolls ${at(table.page)} sideways`)
                  }
                }
                const { revenueSources } = (await preferencesCall('GET')) as {
                  revenueSources?: boolean
                }
                try {
                  const problems: string[] = []
                  for (const [cards, columns] of choices) {
                    const shown = `${where}, ${columns.length === 0 ? 'neither column' : columns.join(' and ')} shown,`
                    await chartsLanding(
                      shown,
                      columns.length === 0 ? ['Engaged views and views'] : [...columns],
                      problems,
                      { path: `/app/?window=last28&card=${cards}`, tableHeight: true },
                    )
                    await tableChecked(shown, columns, problems)
                  }
                  // stillstats#653: by week, month and quarter the cells keep to one line, so at
                  // 1280px the average columns must fit there too, and over Last 7 days the box,
                  // as tall as its rows, must not scroll up and down.
                  async function landed(
                    shown: string,
                    query: string,
                    cards: string,
                    columns: readonly string[],
                    { grouped, sources }: { grouped: boolean; sources: boolean },
                  ): Promise<void> {
                    await goTo({ path: `/app/?${query}&card=${cards}`, page: false })
                    await waitFor(
                      `(() => {
                        const box = document.querySelector('section.metric-charts .numbers-table')
                        return box !== null
                          && box.classList.contains('numbers-table-periods') === ${grouped}
                          && (box.querySelector('thead th[colspan]') !== null) === ${sources}
                          && box.querySelector('tbody tr') !== null
                          && [...box.querySelectorAll('thead th')].some((th) => th.textContent.startsWith(${JSON.stringify(columns.at(-1))}))
                      })()`,
                      `${shown} the numbers table never showed its average columns`,
                    )
                  }
                  const averaged = [
                    [
                      'averageViewDuration,averageViewPercentage',
                      ['Average view duration', 'Average viewed'],
                    ],
                    ['averageViewDuration', ['Average view duration']],
                    ['averageViewPercentage', ['Average viewed']],
                  ] as const
                  if (width === '1280px') {
                    for (const [grouping, query] of [
                      ['week', 'window=last28&group=week'],
                      ['month', 'window=last90&group=month'],
                      ['quarter', 'window=last365&group=quarter'],
                      ['week over Lifetime', 'window=lifetime&group=week'],
                      ['month over Lifetime', 'window=lifetime&group=month'],
                    ] as const) {
                      for (const [cards, columns] of averaged) {
                        const shown = `${where} by ${grouping}, ${columns.join(' and ')} shown,`
                        await landed(shown, query, cards, columns, {
                          grouped: true,
                          sources: false,
                        })
                        await tableChecked(shown, columns, problems)
                      }
                    }
                    const [cards, columns] = averaged[0]
                    const shown = `${where} on Last 7 days, ${columns.join(' and ')} shown,`
                    await landed(shown, 'window=last7', cards, columns, {
                      grouped: false,
                      sources: false,
                    })
                    await tableChecked(shown, columns, problems, { upright: true })
                  }
                  if (scheme === 'light') {
                    await preferencesCall('PUT', {
                      layout: appliedCopyOf('everything'),
                      revenueSources: true,
                    })
                    const sourced = [
                      [
                        'averageViewDuration,averageViewPercentage',
                        ['Average view duration', 'Average viewed'],
                      ],
                      ...(width === '1280px'
                        ? ([['averageViewDuration', ['Average view duration']]] as const)
                        : []),
                    ] as const
                    for (const [cards, columns] of sourced) {
                      const shown = `${where} with the revenue sources, ${columns.join(' and ')} shown,`
                      await goTo({ path: `/app/?window=last28&card=${cards}`, page: false })
                      await waitFor(
                        `[...document.querySelectorAll('section.metric-charts .numbers-table thead th')].some((th) => th.textContent.startsWith(${JSON.stringify(columns.at(-1))})) && document.querySelector('section.metric-charts .numbers-table thead th[colspan]') !== null`,
                        `${shown} the numbers table never showed its average and revenue source columns`,
                      )
                      await tableChecked(shown, columns, problems)
                    }
                    if (width === '1280px') {
                      const [cards, columns] = averaged[0]
                      const shown = `${where} with the revenue sources on Last 7 days, ${columns.join(' and ')} shown,`
                      await landed(shown, 'window=last7', cards, columns, {
                        grouped: false,
                        sources: true,
                      })
                      await tableChecked(shown, columns, problems, { upright: true })
                    }
                  }
                  if (problems.length > 0) throw new Error(problems.join('; '))
                } finally {
                  await preferencesCall('PUT', {
                    layout: appliedCopyOf('everything'),
                    revenueSources: revenueSources ?? false,
                  })
                  await send('Emulation.setEmulatedMedia', {
                    features: [{ name: 'prefers-color-scheme', value: 'light' }],
                  })
                }
              },
            ),
        )
      }
    }

    // stillstats#636: the average columns' tighter cells change no other numbers table. At 1280px with
    // the revenue sources shown, the channel's table with neither average chart shown, and one
    // video's table, keep their cells' 0.75rem of padding either side.
    await walk(
      'state: the numbers tables without an average column keep their cell padding (stillstats#636)',
      async () => {
        const { revenueSources } = (await preferencesCall('GET')) as { revenueSources?: boolean }
        await preferencesCall('PUT', { revenueSources: true })
        const problems: string[] = []
        async function paddingChecked(table: string, path: string): Promise<void> {
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1280), mobile: false })
          await goTo({ path, page: false })
          await waitFor(
            `document.querySelector('.numbers-table thead th[colspan]') !== null && document.querySelector('.numbers-table tbody td') !== null`,
            `The ${table} never showed with its revenue source columns`,
          )
          const paddings = (await evaluate(`(() => {
            const cells = [...document.querySelectorAll('.numbers-table th, .numbers-table td')]
            return [...new Set(cells.map((cell) => {
              const style = getComputedStyle(cell)
              return style.paddingLeft + ' ' + style.paddingRight
            }))]
          })()`)) as string[]
          if (paddings.join(',') !== '12px 12px') {
            problems.push(
              `The ${table}'s cells are padded ${JSON.stringify(paddings)}, not 12px either side`,
            )
          }
        }
        try {
          await withFlags(
            {
              release_phone_controls: true,
              release_phone_retention: true,
            },
            async () => {
              await paddingChecked(
                'channel numbers table without an average column',
                '/app/?window=last28&card=engagedViews',
              )
              await paddingChecked(
                "video's numbers table",
                `/app/videos/${encodeURIComponent(newestVideo.id)}`,
              )
            },
          )
          if (problems.length > 0) throw new Error(problems.join('; '))
        } finally {
          await preferencesCall('PUT', { revenueSources: revenueSources ?? false })
        }
      },
    )

    // stillstats#661: without an average column a date keeps to one line too, so on Last 7 days the
    // box, as tall as its rows of one line, does not scroll up and down.
    await walk(
      'state: a date keeps to one line in the numbers table without an average column (stillstats#661)',
      async () => {
        const { revenueSources } = (await preferencesCall('GET')) as { revenueSources?: boolean }
        const problems: string[] = []
        try {
          for (const sources of [true, false]) {
            await preferencesCall('PUT', { revenueSources: sources })
            for (const width of [1280, 1024, 375]) {
              const where = `At ${width}px with the revenue sources ${sources ? 'shown' : 'hidden'},`
              await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
              await goTo({ path: '/app/?window=last7&card=engagedViews', page: false })
              await waitFor(
                `document.querySelector('.numbers-table tbody td') !== null && (document.querySelector('.numbers-table thead th[colspan]') !== null) === ${sources}`,
                `${where} the numbers table never showed`,
              )
              const table = (await evaluate(`(() => {
                const box = document.querySelector('.numbers-table')
                const total = box.querySelector('tfoot tr').getBoundingClientRect().height
                return {
                  tallRows: [...box.querySelectorAll('tbody tr')].filter(
                    (row) => row.getBoundingClientRect().height > total + 2).length,
                  tall: box.scrollHeight - box.clientHeight,
                }
              })()`)) as { tallRows: number; tall: number }
              if (table.tallRows > 0 || table.tall > 0) {
                problems.push(
                  `${where} ${table.tallRows} of the table's rows are taller than its one-line total row, and its box scrolls ${table.tall}px up and down`,
                )
              }
            }
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        } finally {
          await preferencesCall('PUT', { revenueSources: revenueSources ?? false })
        }
      },
    )

    // stillstats#277: in Everything on the
    // paid sample channel, with the summary's read held by the DevTools Fetch domain, every card's
    // left edge, top and height are where the
    // placeholder held them, on Last 28 days, where the comparing cards hold the change line, and on
    // Lifetime, where they do not, at 1440px and 375px. At 1440px each comparing card of the first
    // two rows on Last 28 days is one line, the change line's place, taller than on Lifetime, and
    // with the stored compareToEarlierRange off, set through the preferences API as the switch
    // will, as tall as on Lifetime. Then, on Last 365 days, whose changes are the sample channel's
    // widest and whose impressions and CTR say "No history", and on the channel's first 28 days,
    // where every card says it is too new, the change line of every comparing card that has one is
    // one line and shows all its text: at each width in columns where the line's room changes (3, 4,
    // 5 and 6), each card at that width on a grid at its narrowest, 40rem, and in the Everything
    // layout at 1440px and 375px, the approval sizes, and at 320px, the narrowest window.
    /** One line of a card's smaller lines, the change line's: 0.9375rem at a line height of 1.4. */
    const smallerLine = 0.9375 * 16 * 1.4
    /** The change line's place, --card-line-place: its one line and the gap above it. */
    const changeLinePlace = 0.25 * 16 + smallerLine
    /**
     * The comparing cards of Everything's first two rows, which share a row with comparing cards
     * alone at 1440px and sit alone on a row at 375px, so each card's height is its own type's place.
     */
    const firstRowsComparing = [
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
    ]
    for (const [width, metrics] of widths) {
      await walk(
        `state: the summary lands in its placeholder's places with the change line at ${width}`,
        () =>
          withFlags({}, async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            for (const [name, path] of [
              ['Last 28 days', '/app/?window=last28'],
              ['Lifetime', '/app/?window=lifetime'],
            ] as const) {
              const landing = await summaryLanding(`On ${name} at ${width}`, { path })
              problems.push(...landing.problems.map((problem) => `on ${name} ${problem}`))
            }
            if (problems.length > 0) {
              throw new Error(`At ${width}: ${problems.join('; ')}`)
            }
          }),
      )
    }

    await walk(
      "state: a comparing card holds the change line's place on a calendar window with the preference on",
      () =>
        withFlags({}, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
          const where = 'At 1440px'
          const heightsOn = async (path: string) => {
            const { landed } = await summaryLanding(where, { path })
            return firstRowsComparing.map((type) => boxOf(landed, type, where).height)
          }
          const saved = (await preferencesCall('GET')) as object
          try {
            const lifetime = await heightsOn('/app/?window=lifetime')
            const compared = await heightsOn('/app/?window=last28')
            await preferencesCall('PUT', { compareToEarlierRange: false })
            const off = await heightsOn('/app/?window=last28')
            const problems: string[] = []
            firstRowsComparing.forEach((type, index) => {
              const held = lifetime[index] as number
              const on = compared[index] as number
              const without = off[index] as number
              if (Math.abs(on - held - changeLinePlace) > 0.5) {
                problems.push(
                  `${type} is ${at(on)} on Last 28 days and ${at(held)} on Lifetime, not ${at(changeLinePlace)} taller`,
                )
              }
              if (Math.abs(without - held) > 0.5) {
                problems.push(
                  `with the preference off ${type} is ${at(without)} on Last 28 days, not Lifetime's ${at(held)}`,
                )
              }
            })
            if (problems.length > 0) throw new Error(`${where}: ${problems.join('; ')}`)
          } finally {
            await preferencesCall('DELETE')
            if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
          }
        }),
    )

    // stillstats#279: in Everything on the paid sample channel on Last
    // 28 days, at 1440px and 375px, pressing the switch in the controls bar off makes each comparing
    // card one change line's place shorter at once, while its preference save is still held by the
    // DevTools Fetch domain, and reads nothing again; pressing it on gives each card its height back
    // while its save is held, then while the summary's read again is held, before any change line
    // fills, then keeps it once the read lands and the lines fill.
    for (const [width, metrics] of widths) {
      await walk(
        `state: the change switch makes each comparing card shorter and gives its height back before the read lands at ${width}`,
        () =>
          withFlags({}, async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const where = `At ${width}`
            const changeSwitch = `document.querySelector('.controls-bar input[role="switch"]')`
            const filledLines = `(${landedGrid}?.querySelectorAll('.card-change:not(:empty)').length ?? 0)`
            const heightsNow = async () => {
              const landed = await summaryBoxesOf(false)
              if (!landed) throw new Error(`${where} no landed summary grid shows`)
              return firstRowsComparing.map((type) => boxOf(landed, type, where).height)
            }
            /** The heights once each is `expected`'s, or the last read within about five seconds. */
            const heightsOnce = async (expected: number[]) => {
              let heights = await heightsNow()
              const off = () =>
                heights.some((each, i) => Math.abs(each - (expected[i] as number)) > 0.5)
              for (let attempt = 0; attempt < 50 && off(); attempt++) {
                await delay(100)
                heights = await heightsNow()
              }
              return heights
            }
            const differ = (label: string, got: number[], expected: number[]) =>
              firstRowsComparing.flatMap((type, i) =>
                Math.abs((got[i] as number) - (expected[i] as number)) > 0.5
                  ? [
                      `${label} ${type} is ${at(got[i] as number)}, not ${at(expected[i] as number)}`,
                    ]
                  : [],
              )
            const saved = (await preferencesCall('GET')) as object
            const problems: string[] = []
            try {
              await preferencesCall('DELETE')
              const { landed, problems: landing } = await summaryLanding(where, {
                path: '/app/?window=last28',
              })
              problems.push(...landing)
              const on = firstRowsComparing.map((type) => boxOf(landed, type, where).height)
              const shorter = on.map((height) => height - changeLinePlace)
              if ((await evaluate(`${changeSwitch}?.checked ?? null`)) !== true) {
                throw new Error(`${where} no switch on in the controls bar`)
              }
              heldSummaryReads.length = 0
              heldPreferenceSaves.length = 0
              await send('Fetch.enable', {
                patterns: [
                  { urlPattern: '*/api/channels/*/summary*' },
                  { urlPattern: '*/api/me/preferences' },
                ],
              })
              /** Waits for the press's preference save to be held, measures, then lets it go. */
              const whileSaveHeld = async (pressed: string, expected: number[]) => {
                await awaitHeld(heldPreferenceSaves, `${where} ${pressed}, no save was sent`)
                const save = heldPreferenceSaves.shift() as string
                problems.push(
                  ...differ(
                    `${pressed} with the save held,`,
                    await heightsOnce(expected),
                    expected,
                  ),
                )
                await send('Fetch.continueRequest', { requestId: save })
              }
              await evaluate(`${changeSwitch}.click()`)
              await whileSaveHeld('pressed off', shorter)
              await delay(500)
              if (heldSummaryReads.length > 0) {
                problems.push('pressed off, the summary was read again')
              }
              await evaluate(`${changeSwitch}.click()`)
              await whileSaveHeld('pressed on', on)
              await awaitHeldSummaryRead(`${where} pressed on, the summary was never read again`)
              const held = await heightsOnce(on)
              if (((await evaluate(filledLines)) as number) > 0) {
                problems.push('pressed on, a change line filled while the read was held')
              }
              problems.push(...differ('pressed on with the read held,', held, on))
              await send('Fetch.disable')
              for (let attempt = 0; attempt < 50; attempt++) {
                if (((await evaluate(filledLines)) as number) > 0) break
                await delay(100)
              }
              if (((await evaluate(filledLines)) as number) === 0) {
                problems.push('pressed on, no change line filled once the read landed')
              }
              problems.push(...differ('once the read landed,', await heightsNow(), on))
            } finally {
              await send('Fetch.disable')
              await preferencesCall('DELETE')
              if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
            }
            if (problems.length > 0) throw new Error(`${where}: ${problems.join('; ')}`)
          }),
      )
    }

    await walk("state: the change line is one line at each comparing card's narrowest width", () =>
      withFlags({}, async () => {
        const comparing = rowSharers.filter((type) => type !== 'subscribers')
        /**
         * How each landed change line breaks its one line, one problem each: taller than one line,
         * or wider than its card, which the stylesheet cuts short.
         */
        const lineProblems = async (where: string): Promise<string[]> => {
          type ChangeLineBox = { type: string; text: string; height: number; over: number }
          let read: ChangeLineBox[] | null = null
          for (let attempt = 0; attempt < 100 && (read === null || read.length === 0); attempt++) {
            await delay(100)
            read = (await evaluate(`(() => {
              const grid = ${landedGrid}
              if (!grid) return null
              return [...grid.querySelectorAll(':scope > [data-card-type] .card-change')]
                .filter((line) => line.textContent !== '')
                .map((line) => ({
                  type: line.closest('[data-card-type]').dataset.cardType,
                  text: line.querySelector('[aria-hidden="true"]')?.textContent ?? '',
                  height: line.getBoundingClientRect().height,
                  over: line.scrollWidth - line.clientWidth,
                }))
            })()`)) as ChangeLineBox[] | null
          }
          if (!read || read.length === 0) return [`${where} no card shows a change line`]
          const boxes = read as ChangeLineBox[]
          // On Last 365 days the earlier range starts before the paid sample channel's history, so
          // the impressions and CTR cards' line is the short form "No history" (stillstats#278).
          const unreached = where.includes('Last 365 days')
            ? ['impressions', 'ctr'].filter(
                (type) => boxes.find((box) => box.type === type)?.text !== 'No history',
              )
            : []
          return [
            ...unreached.map((type) => `${where} ${type}'s line is not "No history"`),
            ...boxes
              .filter(({ height, over }) => Math.abs(height - smallerLine) > 0.5 || over > 0)
              .map(
                ({ type, text, height, over }) =>
                  `${where} ${type}'s "${text}" is ${at(height)} tall and ${at(over)} too wide`,
              ),
          ]
        }
        const saved = (await preferencesCall('GET')) as {
          layout?: { cards: { type: string; width: number }[] }
        }
        // Last 365 days, whose changes are the sample channel's widest and whose earlier range
        // starts before the stored history, and the channel's first 28 days, whose earlier range
        // starts before the channel, so every card says it is too new.
        const ranges = [
          ['Last 365 days', '/app/?window=last365'],
          ["the channel's first 28 days", '/app/?window=custom&from=2024-08-20&to=2024-09-16'],
        ] as const
        const problems: string[] = []
        try {
          // The signed-in screen is 40rem, the grid's narrowest with 12 columns, in a 696px window.
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(696), mobile: false })
          for (const columns of [3, 4, 5, 6]) {
            const layout = appliedCopyOf('everything')
            layout.cards = layout.cards.map((card) =>
              comparing.includes(card.type) ? { ...card, width: columns } : card,
            )
            await preferencesCall('PUT', { layout })
            for (const [name, path] of ranges) {
              await goTo({ path, page: false })
              const grid = (await evaluate(
                `${landedGrid}?.getBoundingClientRect().width ?? 0`,
              )) as number
              if (Math.abs(grid - 640) > 0.5) {
                throw new Error(`At 696px the summary's grid is ${at(grid)}, not 640px`)
              }
              problems.push(
                ...(await lineProblems(`on ${name} at ${columns} columns on a 640px grid`)),
              )
            }
          }
          await preferencesCall('DELETE')
          if (saved.layout) await preferencesCall('PUT', { layout: saved.layout })
          for (const [width, metrics] of [...widths, ['320px', wideAt(320)]] as const) {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            for (const [name, path] of ranges) {
              await goTo({ path, page: false })
              problems.push(...(await lineProblems(`on ${name} at ${width}`)))
            }
          }
        } finally {
          await preferencesCall('DELETE')
          if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
        }
        if (problems.length > 0) {
          throw new Error(`The change line: ${problems.join('; ')}`)
        }
      }),
    )

    // stillstats#317: the same held read at the widths between 1440px
    // and 375px where a card's label or a smaller line wraps past the lines its type keeps, so the
    // card lands taller than its placeholder unless its place keeps the wrapped lines at that width.
    // On the paid sample channel in Everything at 1100px and 740px, where the CTR card's label wraps
    // beside its info button; in a creator's own layout of Everything's cards with every metric card
    // and the Subscribers card 3 columns wide, the catalog's least, at 1280px, 1100px, 1000px and
    // 960px, where the labels, the ratio line and the threshold line wrap too, with "Get more views"
    // left out, as its own wrap is not this one; and on the free sample channel in Everything at
    // 1100px and 740px, whose cards say no history is stored. At each paid width the step also
    // reads the CTR card's width, so a sidebar or grid change that leaves it too wide to wrap its
    // label (about 265px) fails the step rather than letting it pass without testing the wrap.
    await walk("state: a card whose lines wrap lands in its placeholder's place", () =>
      withFlags({}, async () => {
        const saved = (await preferencesCall('GET')) as object
        const { from: _from, ...everything } = appliedCopyOf('everything')
        const threeWide = {
          ...everything,
          cards: everything.cards
            .filter(({ type }) => type !== 'getMoreViews')
            .map((card) => (rowSharers.includes(card.type) ? { ...card, width: 3 } : card)),
        }
        const runs = [
          ['Everything', null, 'paid', [1100, 740]],
          ['Everything', null, 'free', [1100, 740]],
          ["a creator's own layout of 3-wide cards", threeWide, 'paid', [1280, 1100, 1000, 960]],
        ] as const
        const problems: string[] = []
        try {
          for (const [name, layout, tier, windows] of runs) {
            stub.setTier(tier)
            await preferencesCall('DELETE')
            if (layout) await preferencesCall('PUT', { ...saved, layout })
            else if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
            for (const windowWidth of windows) {
              const where = `On the ${tier} sample channel in ${name} at ${windowWidth}px`
              await send('Emulation.setDeviceMetricsOverride', {
                ...wideAt(windowWidth),
                mobile: false,
              })
              const landing = await summaryLanding(where)
              const ctr = (await evaluate(
                `${landedGrid}?.querySelector(':scope > [data-card-type="ctr"] .card')?.getBoundingClientRect().width ?? null`,
              )) as number | null
              if (ctr === null) throw new Error(`${where} no ctr card landed`)
              if (tier === 'paid' && ctr > 265) {
                problems.push(
                  `${where} the CTR card is ${at(ctr)} wide, too wide to wrap its label, so nothing wraps to test`,
                )
              }
              problems.push(
                ...landing.problems.map((problem) => `${where} (CTR card ${at(ctr)}) ${problem}`),
              )
            }
          }
        } finally {
          stub.setTier('paid')
          await preferencesCall('DELETE')
          if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
        }
        if (problems.length > 0) throw new Error(problems.join('; '))
      }),
    )

    // stillstats#331: with "Get more views" 3 columns wide, the catalog's least, at 1000px and
    // 720px, where its card is narrow enough to wrap its text, the summary's read held: its
    // placeholder is as tall as the card that lands, so nothing under it moves.
    await walk('state: a narrow "Get more views" lands in its placeholder\'s place', () =>
      withFlags({}, async () => {
        const saved = (await preferencesCall('GET')) as object
        const { from: _from, ...everything } = appliedCopyOf('everything')
        const narrowLink = {
          ...everything,
          cards: everything.cards.map((card) =>
            card.type === 'getMoreViews' ? { ...card, width: 3 } : card,
          ),
        }
        const problems: string[] = []
        try {
          await preferencesCall('PUT', { ...saved, layout: narrowLink })
          for (const windowWidth of [1000, 720]) {
            await send('Emulation.setDeviceMetricsOverride', {
              ...wideAt(windowWidth),
              mobile: false,
            })
            const where = `At ${windowWidth}px`
            const landing = await summaryLanding(where)
            problems.push(...landing.problems.map((problem) => `${where} ${problem}`))
          }
        } finally {
          await preferencesCall('DELETE')
          if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
        }
        if (problems.length > 0) throw new Error(problems.join('; '))
      }),
    )

    // stillstats#290: in Everything in light mode on the paid sample channel, which has revenue and
    // a stored history, so all six charts draw. The saved chart choice is cleared before and after,
    // so the steps start from the default and the steps after them keep it.
    /**
     * Runs `act` with no chart choice saved; after `act` the summary's reads are let go, the saved
     * preferences are as before with no chart choice, the window is 1280px again and the page loads
     * again.
     */
    async function withNoChartChoice(act: () => Promise<void>): Promise<void> {
      const {
        chartChoice: _choice,
        chartCard: _card,
        ...kept
      } = (await preferencesCall('GET')) as Record<string, unknown>
      const clearChoice = async () => {
        await preferencesCall('DELETE')
        if (Object.keys(kept).length > 0) await preferencesCall('PUT', kept)
      }
      await clearChoice()
      try {
        await act()
      } finally {
        await send('Fetch.disable')
        await clearChoice()
        await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        await goTo({ path: '/app/', page: false })
      }
    }
    /** The headings of the landed charts, in order. */
    function chartHeadingsShown() {
      return evaluate(
        `[...document.querySelectorAll('section.metric-charts .metric-chart h2')].map(({ textContent }) => textContent)`,
      ) as Promise<string[]>
    }
    /** Waits until the landed charts are `headings`, in that order. */
    async function chartsShownAre(headings: string[], what: string): Promise<void> {
      let shown = await chartHeadingsShown()
      for (let attempt = 0; attempt < 50 && shown.join('|') !== headings.join('|'); attempt++) {
        await delay(100)
        shown = await chartHeadingsShown()
      }
      if (shown.join('|') !== headings.join('|')) {
        throw new Error(
          `${what}: the charts shown are ${JSON.stringify(shown)}, not ${JSON.stringify(headings)}`,
        )
      }
    }
    /**
     * The element of the button named `name` on Chrome's accessibility tree that `scope`, a CSS
     * selector, matches or sits in, by DevTools object id. A card's label and its chart's heading
     * toggle can share a name ("Watch hours"), so each press says which it means, and a match proves
     * that button's accessible name (stillstats#291).
     */
    async function buttonWithin(scope: string, name: string): Promise<string> {
      const { root } = (await send('DOM.getDocument', { depth: 0 })) as {
        root: { nodeId: number }
      }
      const { nodes } = (await send('Accessibility.queryAXTree', {
        nodeId: root.nodeId,
        role: 'button',
        accessibleName: name,
      })) as { nodes: { backendDOMNodeId?: number }[] }
      for (const { backendDOMNodeId } of nodes) {
        if (!backendDOMNodeId) continue
        const { object } = (await send('DOM.resolveNode', { backendNodeId: backendDOMNodeId })) as {
          object: { objectId: string }
        }
        const within = await on(
          object.objectId,
          'function (scope) { return this.closest(scope) !== null }',
          scope,
        )
        if (within === true) return object.objectId
      }
      throw new Error(`No button named "${name}" in ${scope}`)
    }
    /** A real press on the toggle named `name` in `scope`, centred in the window. */
    async function pressToggleIn(scope: string, name: string): Promise<void> {
      const toggle = await buttonWithin(scope, name)
      if ((await on(toggle, `function () { return this.hasAttribute('aria-pressed') }`)) !== true) {
        throw new Error(`The button "${name}" is no toggle`)
      }
      await on(toggle, `function () { this.scrollIntoView({ block: 'center' }) }`)
      await delay(settleMs)
      const { x, y } = await centreOf(toggle)
      await pressAt(x, y)
    }
    /** The cards' toggles: a card's label, or the revenue card's RPM line. */
    const cardToggles = '.card-choose, .card-choose-detail'
    /** The engaged views card's label, which names its card toggle: not its chart's heading. */
    const engagedViewsLabel = 'Engaged views'
    /** The charts card heading's toggles (stillstats#291). */
    const headingToggles = 'section.metric-charts .chart-toggles'
    /** A real press on the card toggle named `name`, the card's label, centred in the window. */
    const pressCardToggle = (name: string) => pressToggleIn(cardToggles, name)
    /** A real press on the charts card heading's toggle named `name`, centred in the window. */
    const pressHeadingToggle = (name: string) => pressToggleIn(headingToggles, name)
    /** Waits until the toggle named `name` in `scope` is `aria-pressed` `pressed`. */
    async function toggleIs(scope: string, name: string, pressed: boolean, what: string) {
      let state: unknown
      for (let attempt = 0; attempt < 50; attempt++) {
        state = await on(
          await buttonWithin(scope, name),
          `function () { return this.getAttribute('aria-pressed') }`,
        )
        if (state === String(pressed)) return
        await delay(100)
      }
      throw new Error(`${what}: "${name}" in ${scope} is aria-pressed ${String(state)}`)
    }
    // The engaged views chart keeps its views line and its heading on the channel summary and a
    // video's detail screen alike (stillstats#481), so its heading toggle has that name on both.
    const toggleHeadings = {
      engagedViews: 'Engaged views and views',
      watchTime: 'Watch hours',
      revenue: 'Estimated revenue',
      ctr: 'Impressions click-through rate',
    }

    // At 1440x900 and 375px, the default shows engaged views alone at 10rem; real presses on the
    // watch hours and CTR labels show three charts in the fixed chart order, the first at 10rem
    // and the others at 6rem, each with its axis labels inside its plot, the three plots sharing
    // one left edge and one width.
    for (const [width, metrics] of widths) {
      await walk(`state: the cards toggle a stack of charts at ${width}`, () =>
        withNoChartChoice(async () => {
          const where = `At ${width}`
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: '/app/', page: false })
          await chartsShownAre([toggleHeadings.engagedViews], `${where}, by default`)
          const [alone] = await slidersNamed(labelsOf([toggleHeadings.engagedViews]))
          await plotHeightWithLabels(alone ?? '', 10, `${where}, the default engaged views chart`)

          await pressCardToggle(toggleHeadings.watchTime)
          await pressCardToggle(toggleHeadings.ctr)
          const three = [toggleHeadings.engagedViews, toggleHeadings.watchTime, toggleHeadings.ctr]
          await chartsShownAre(three, `${where}, after presses on watch hours and CTR`)
          const sliders = await slidersNamed(labelsOf(three))
          for (const [index, slider] of sliders.entries()) {
            await plotHeightWithLabels(
              slider,
              index === 0 ? 10 : 6,
              `${where}, the ${three[index]} chart`,
            )
          }
          const plots: { left: number; width: number }[] = []
          for (const slider of sliders) {
            plots.push(
              (await on(
                slider,
                `function () { const { left, width } = this.getBoundingClientRect(); return { left, width } }`,
              )) as { left: number; width: number },
            )
          }
          const [first] = plots
          if (
            !first ||
            plots.some(
              ({ left, width: plotWidth }) =>
                Math.abs(left - first.left) > 0.5 || Math.abs(plotWidth - first.width) > 0.5,
            )
          ) {
            throw new Error(
              `${where}, the three plots do not share their left edge and width: ${JSON.stringify(plots)}`,
            )
          }
        }),
      )
    }

    // stillstats#291: at 1440x900 and 375px, a real press on the heading's "Watch hours" toggle
    // shows the watch hours chart and leaves the heading toggle and the card's label both pressed,
    // and a real press on the CTR card's label shows CTR and leaves both pressed. Each press finds
    // its button by its accessible name on the accessibility tree, within the heading's toggles or
    // the cards, so each heading toggle's name is its chart's. With every chart then turned off, the
    // charts card shows its toggle row and the line "Choose a card to show its chart", no chart,
    // and is shorter than with engaged views alone.
    for (const [width, metrics] of widths) {
      await walk(`state: the charts card's heading toggles and its empty state at ${width}`, () =>
        withNoChartChoice(async () => {
          const where = `At ${width},`
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: '/app/', page: false })
          await chartsShownAre([toggleHeadings.engagedViews], `${where} by default`)
          const chartsHeight = async () =>
            (await summaryBoxesOf(false))?.find(({ type }) => type === 'charts')?.height ?? null
          const oneChart = await chartsHeight()
          if (oneChart === null) throw new Error(`${where} no charts card shows`)

          await pressHeadingToggle(toggleHeadings.watchTime)
          await chartsShownAre(
            [toggleHeadings.engagedViews, toggleHeadings.watchTime],
            `${where} after a press on the heading's watch hours toggle`,
          )
          const pressed = `${where} after the presses`
          await toggleIs(headingToggles, toggleHeadings.watchTime, true, pressed)
          await toggleIs(cardToggles, toggleHeadings.watchTime, true, pressed)

          await pressCardToggle(toggleHeadings.ctr)
          await chartsShownAre(
            [toggleHeadings.engagedViews, toggleHeadings.watchTime, toggleHeadings.ctr],
            `${where} after a press on the CTR card's label`,
          )
          await toggleIs(headingToggles, toggleHeadings.ctr, true, pressed)
          await toggleIs(cardToggles, toggleHeadings.ctr, true, pressed)

          await pressHeadingToggle(toggleHeadings.ctr)
          await pressCardToggle(toggleHeadings.watchTime)
          await chartsShownAre([toggleHeadings.engagedViews], `${where} after turning two off`)
          await pressHeadingToggle(toggleHeadings.engagedViews)
          await chartsShownAre([], `${where} with every chart turned off`)
          await toggleIs(headingToggles, toggleHeadings.engagedViews, false, pressed)
          const emptyState = (await evaluate(`(() => {
            const charts = [...document.querySelectorAll('section.metric-charts')].find((each) => each.closest('.placeholders') === null)
            return {
              charts: charts?.querySelectorAll('.metric-chart').length ?? null,
              row: charts?.querySelector('.chart-toggles')?.getBoundingClientRect().height ?? 0,
              line: charts?.querySelector('.charts-empty')?.textContent ?? null,
            }
          })()`)) as { charts: number | null; row: number; line: string | null }
          if (
            emptyState.charts !== 0 ||
            emptyState.row <= 0 ||
            emptyState.line !== 'Choose a card to show its chart'
          ) {
            throw new Error(
              `${where} with every chart turned off, the charts card holds ${JSON.stringify(emptyState)}`,
            )
          }
          const empty = await chartsHeight()
          if (empty === null || empty >= oneChart) {
            throw new Error(
              `${where} with every chart turned off, the charts card is ${String(empty)}px tall, not shorter than its ${oneChart}px with one chart`,
            )
          }
        }),
      )
    }

    /**
     * Loads `path` with the summary's read held, and adds to `problems` each of the charts' and the
     * numbers table's held boxes that is not where it lands. `whileHeld` reads the placeholder
     * before the read is let go.
     */
    async function chartsLanding(
      where: string,
      headings: string[],
      problems: string[],
      {
        path = '/app/',
        whileHeld,
        tableHeight = false,
      }: { path?: string; whileHeld?: () => Promise<void>; tableHeight?: boolean } = {},
    ): Promise<void> {
      heldSummaryReads.length = 0
      await send('Fetch.enable', {
        patterns: [{ urlPattern: '*/api/channels/*/summary*' }],
      })
      try {
        await send('Page.navigate', { url: `${stub.origin}${path}` })
        await waitFor(
          `document.querySelector('.placeholders .summary-grid > [data-card-type="numbersTable"]') !== null`,
          `${where} the summary placeholder held no place for the numbers table`,
        )
        await awaitHeldSummaryRead(`${where} the summary read was never held`)
        const placesHeld = await evaluate(
          `document.querySelectorAll('.placeholders .metric-charts .metric-chart').length`,
        )
        if (placesHeld !== headings.length) {
          problems.push(
            `${where} the placeholder holds ${String(placesHeld)} chart places, not ${headings.length}`,
          )
        }
        const place = await summaryBoxesOf(true)
        if (!place) throw new Error(`${where} no summary placeholder shows`)
        await whileHeld?.()
        await send('Fetch.disable')
        await chartsShownAre(headings, where)
        // The empty set shows no chart, so the check above passes before the charts land,
        // and their fallback holds the placeholder's places: wait for the landed line.
        if (headings.length === 0) {
          await waitFor(
            `document.querySelector('section.metric-charts .charts-empty') !== null`,
            `${where} the empty charts line never landed`,
          )
        }
        const compared = (boxes: SummaryBox[] | null) => {
          const charts = boxes?.find(({ type }) => type === 'charts')
          const table = boxes?.find(({ type }) => type === 'numbersTable')
          if (!charts || !table) return null
          const places: Record<string, number> = {
            chartsTop: charts.top,
            chartsHeight: charts.height,
            tableTop: table.top,
          }
          // The numbers table's own height too, where a step asks (stillstats#636).
          if (tableHeight) places.tableHeight = table.height
          return places
        }
        const held = compared(place)
        if (!held) throw new Error(`${where} the placeholder holds no charts or numbers table`)
        const offOf = (landed: ReturnType<typeof compared>) =>
          landed
            ? Object.entries(held)
                .filter(([key, value]) => Math.abs(value - (landed[key] ?? 0)) > 0.5)
                .map(
                  ([key, value]) =>
                    `${key} is ${at(value)} held and ${at(landed[key] ?? 0)} landed`,
                )
            : ['no landed charts or numbers table']
        let off = offOf(compared(await summaryBoxesOf(false)))
        for (let attempt = 0; attempt < 100 && off.length > 0; attempt++) {
          await delay(100)
          off = offOf(compared(await summaryBoxesOf(false)))
        }
        problems.push(...off.map((each) => `${where} the summary moved as it landed: ${each}`))
      } finally {
        await send('Fetch.disable')
      }
    }

    // With the summary's read held through the Fetch domain, at 1440px and 375px, the charts card's
    // top and height and the numbers table's top are the placeholder's when the numbers land, for
    // the default and for a saved choice of three, engaged views, revenue and CTR, saved by real
    // presses on the revenue and CTR labels, then read from the saved preference by a load of /app/
    // with no chart choice in its address, and for the saved empty set, all three turned off from
    // the charts card's heading (stillstats#291), whose placeholder holds the toggle row and the
    // empty line's places.
    for (const [width, metrics] of widths) {
      await walk(`state: the charts land in their placeholder's places at ${width}`, () =>
        withNoChartChoice(async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          const problems: string[] = []
          await chartsLanding(`At ${width}, by default,`, [toggleHeadings.engagedViews], problems)
          await pressCardToggle(toggleHeadings.revenue)
          await pressCardToggle(toggleHeadings.ctr)
          const three = [toggleHeadings.engagedViews, toggleHeadings.revenue, toggleHeadings.ctr]
          await chartsShownAre(three, `At ${width}, after the presses`)
          let saved = (await preferencesCall('GET')) as { chartChoice?: string[] }
          for (let attempt = 0; attempt < 30 && saved.chartChoice?.length !== 3; attempt++) {
            await delay(100)
            saved = (await preferencesCall('GET')) as { chartChoice?: string[] }
          }
          if (saved.chartChoice?.join(',') !== 'engagedViews,revenue,ctr') {
            throw new Error(
              `The presses saved the chart choice ${JSON.stringify(saved.chartChoice)}`,
            )
          }
          await chartsLanding(`At ${width}, on a saved choice of three,`, three, problems)
          // stillstats#291: every chart turned off from the heading saves the empty set, whose
          // placeholder holds the toggle row and the empty line where they land.
          for (const heading of three) await pressHeadingToggle(heading)
          await chartsShownAre([], `At ${width}, after turning all off`)
          for (let attempt = 0; attempt < 30 && saved.chartChoice?.length !== 0; attempt++) {
            await delay(100)
            saved = (await preferencesCall('GET')) as { chartChoice?: string[] }
          }
          if (saved.chartChoice?.length !== 0) {
            throw new Error(
              `Turning every chart off saved the chart choice ${JSON.stringify(saved.chartChoice)}`,
            )
          }
          await chartsLanding(`At ${width}, on the saved empty set,`, [], problems)
          const line = await evaluate(
            `[...document.querySelectorAll('section.metric-charts .charts-empty')].map(({ textContent }) => textContent).join('|')`,
          )
          if (line !== 'Choose a card to show its chart') {
            problems.push(`At ${width}, the saved empty set lands the line ${JSON.stringify(line)}`)
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        }),
      )
    }

    // stillstats#394: the charts follow the layout's cards. In a copy of
    // Everything whose cards start revenue, engaged views, Subscribers and watch hours, at 1440x900
    // and 375px: first, in Everything with nothing saved, the charts card's top and height
    // and the numbers table's top are the placeholder's when engaged views lands alone, with its
    // views line and legend (stillstats#481); then nothing saved shows the revenue chart alone at
    // 10rem; with the summary's
    // read held through the Fetch domain, on the last 28 days with engaged views, watch hours,
    // revenue and RPM chosen in the address, the charts card's top and height and the numbers
    // table's top are the placeholder's when the numbers land, and the charts land as revenue, RPM,
    // engaged views and watch hours; the first plots at 10rem and each after it at 6rem, and the
    // upload marker row sits right under the first chart, with the row under the axis. The numbers
    // table, which holds still as the numbers land, lands its columns in the order of the cards
    // too (stillstats#397): the date, revenue, RPM, engaged views and watch hours, then the views,
    // impressions and CTR of the cards after them.
    const everythingReordered = (() => {
      const { from: _from, ...layout } = appliedCopyOf('everything')
      const first: string[] = ['revenue', 'engagedViews', 'subscribers', 'watchTime']
      const cards = [
        ...first.flatMap((type) => layout.cards.filter((card) => card.type === type)),
        ...layout.cards.filter(({ type }) => !first.includes(type)),
      ]
      return { ...layout, cards }
    })()
    for (const [width, metrics] of widths) {
      await walk(`state: the charts follow the layout's card order at ${width}`, () =>
        withNoChartChoice(async () => {
          const where = `In a reordered layout, at ${width},`
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          const landingProblems: string[] = []
          await chartsLanding(
            `In Everything, at ${width}, with nothing saved,`,
            [toggleHeadings.engagedViews],
            landingProblems,
          )
          if (landingProblems.length > 0) throw new Error(landingProblems.join('; '))
          const saved = (await preferencesCall('GET')) as Record<string, unknown>
          await preferencesCall('PUT', { ...saved, layout: everythingReordered })
          await goTo({ path: '/app/', page: false })
          await chartsShownAre([toggleHeadings.revenue], `${where} with nothing saved`)
          const [alone] = await slidersNamed(labelsOf([toggleHeadings.revenue]))
          await plotHeightWithLabels(alone ?? '', 10, `${where} the default revenue chart`)

          const four = [
            toggleHeadings.revenue,
            'RPM',
            toggleHeadings.engagedViews,
            toggleHeadings.watchTime,
          ]
          const problems: string[] = []
          await chartsLanding(`${where} with four charts in the address,`, four, problems, {
            path: '/app/?window=last28&card=engagedViews,watchTime,revenue,rpm',
          })
          if (problems.length > 0) throw new Error(problems.join('; '))
          // The landed table's column headings, left to right, the revenue sources' heading
          // read as the headings under it, each sort button's direction mark left out.
          const columns = (await evaluate(`(() => {
              const table = [...document.querySelectorAll('.numbers-table')].find((each) => each.closest('.placeholders') === null)
              const [first, second] = table?.querySelectorAll('thead tr') ?? []
              const nameOf = (heading) => ((heading.querySelector('button.sortable-heading') ?? heading).textContent ?? '').replace(/[↑↓]/g, '')
              const sources = [...(second?.querySelectorAll('th') ?? [])].map(nameOf)
              return [...(first?.querySelectorAll('th') ?? [])].flatMap((heading) => heading.getAttribute('scope') === 'colgroup' ? sources : [nameOf(heading)])
            })()`)) as string[]
          const cardOrder = [
            'Date',
            'Estimated revenue',
            'RPM',
            'Engaged views',
            'Watch hours',
            'Views',
            'Impressions',
            'CTR',
          ]
          if (columns.join('|') !== cardOrder.join('|')) {
            throw new Error(
              `${where} the numbers table's columns are ${JSON.stringify(columns)}, not ${JSON.stringify(cardOrder)}`,
            )
          }
          const sliders = await slidersNamed(labelsOf(four))
          for (const [index, slider] of sliders.entries()) {
            await plotHeightWithLabels(
              slider,
              index === 0 ? 10 : 6,
              `${where} the ${four[index]} chart`,
            )
          }
          const markers = (await evaluate(`(() => {
              const section = [...document.querySelectorAll('section.metric-charts')].find((each) => each.closest('.placeholders') === null)
              const axis = section?.querySelector(':scope > .metric-chart')?.nextElementSibling
              const mirror = axis?.nextElementSibling
              return {
                underFirst: axis?.matches('.metric-charts-axis') && mirror?.matches('.upload-markers-mirror'),
                firstRow: mirror?.querySelectorAll('.upload-marker').length ?? 0,
                axisRow: section?.querySelectorAll(':scope > .metric-charts-axis + fieldset.upload-markers .upload-marker').length ?? 0,
              }
            })()`)) as { underFirst: boolean; firstRow: number; axisRow: number }
          if (!markers.underFirst || markers.firstRow === 0 || markers.axisRow === 0) {
            throw new Error(
              `${where} the upload marker rows are ${JSON.stringify(markers)}: expected markers under the first and last charts' axes`,
            )
          }
        }),
      )
    }

    // stillstats#350: with the summary's read held through the Fetch domain, at 1440x900 and 375px,
    // on the last 7 days with the net subscribers chart alone chosen in the address, the charts
    // card's top and height and the numbers table's top are the placeholder's when the numbers land,
    // with Shorts chosen and with every format. The chart's note that it counts every format is in
    // the heading's toggletip, "About these numbers", which shows under Shorts alone, and neither the
    // placeholder nor the chart holds a note line (stillstats#482).
    for (const [width, metrics] of widths) {
      await walk(
        `state: the net subscribers chart's every-format note holds no place as the numbers land at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            for (const format of ['short', 'all'] as const) {
              const chosen = format === 'short'
              const expected = { held: 0, notes: [], buttons: chosen ? 1 : 0 }
              const where = `At ${width}, the net subscribers chart, format ${format},`
              let held: unknown = null
              const landing: string[] = []
              await chartsLanding(where, ['Net subscribers'], landing, {
                path: `/app/?window=last7${chosen ? `&format=${format}` : ''}&card=subscribers`,
                whileHeld: async () => {
                  held = await evaluate(
                    `document.querySelectorAll('.placeholders .metric-chart .placeholder[class*="-note"]').length`,
                  )
                },
              })
              problems.push(...landing)
              if (held !== expected.held) {
                problems.push(
                  `${where} the placeholder holds ${String(held)} note places, not ${expected.held}`,
                )
              }
              const landed = (await evaluate(`(() => {
                const chart = [...document.querySelectorAll('section.metric-charts .metric-chart')].find(
                  (each) => each.closest('.placeholders') === null && each.querySelector('h2')?.textContent === 'Net subscribers',
                )
                return {
                  notes: [...(chart?.querySelectorAll('p.note') ?? [])].map(({ textContent }) => textContent),
                  buttons: chart?.querySelectorAll('button[aria-label="${sectionNoteName}"]').length ?? 0,
                }
              })()`)) as { notes: string[]; buttons: number }
              if (
                JSON.stringify(landed.notes) !== JSON.stringify(expected.notes) ||
                landed.buttons !== expected.buttons
              ) {
                problems.push(
                  `${where} the chart lands the notes ${JSON.stringify(landed.notes)} and ${landed.buttons} "${sectionNoteName}" buttons, not ${JSON.stringify(expected.notes)} and ${expected.buttons}`,
                )
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#357: with the summary's read held through
    // the Fetch domain, at 1440x900 and 375px, the charts card's top and height and the numbers
    // table's top are the placeholder's when the numbers land, on the last 28 days with engaged views
    // and average view duration chosen in the address, under Week and under Day, where both draw
    // (stillstats#391).
    // On the last 365 days, which offer all four groupings, the toolbar's held place is as tall as
    // the landed toolbar, with its "Group by" control, under each grouping.
    for (const [width, metrics] of widths) {
      await walk(
        `state: the charts hold the places of the grouping in force as the numbers land at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            for (const grouping of ['week', 'day'] as const) {
              const headings = [toggleHeadings.engagedViews, 'Average view duration']
              await chartsLanding(
                `At ${width}, under ${grouping}, with engaged views and average view duration chosen,`,
                [...headings],
                problems,
                {
                  path: `/app/?window=last28&group=${grouping}&card=engagedViews,averageViewDuration`,
                },
              )
            }
            const toolbarHeight = (placeholder: boolean) =>
              evaluate(`(() => {
                  const toolbar = [...document.querySelectorAll('.metric-charts-toolbar')].find(
                    (each) => (each.closest('.placeholders') !== null) === ${placeholder},
                  )
                  return toolbar ? toolbar.getBoundingClientRect().height : null
                })()`) as Promise<number | null>
            for (const grouping of ['day', 'week', 'month', 'quarter'] as const) {
              const where = `At ${width}, on the last 365 days under ${grouping},`
              let held: number | null = null
              await chartsLanding(where, [toggleHeadings.engagedViews], problems, {
                path: `/app/?window=last365&group=${grouping}`,
                whileHeld: async () => {
                  held = await toolbarHeight(true)
                },
              })
              const landed = await toolbarHeight(false)
              if (held === null || landed === null || Math.abs(held - landed) > 0.5) {
                problems.push(
                  `${where} the toolbar's place is ${held === null ? 'missing' : at(held)} held and the toolbar ${landed === null ? 'missing' : at(landed)} landed`,
                )
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#382: with the summary's read held through
    // the Fetch domain, at 1440x900 and 375px, the charts card's top and height and the numbers
    // table's top are the placeholder's when the numbers land in Running total mode on the last 365
    // days with watch hours, RPM and CTR chosen, under each grouping, where each rate chart keeps its
    // own line and is headed for the grouping in force, and each landed heading is no taller than
    // the one line its place holds. Watch hours keeps "Show numbers as" on view, which RPM and CTR
    // alone would hide (stillstats#391). At 1440px the charts card grows to its row, so its height
    // alone would not show a heading that wraps.
    for (const [width, metrics] of widths) {
      await walk(
        `state: the rate charts hold their places in Running total as the numbers land at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            for (const grouping of ['day', 'week', 'month', 'quarter'] as const) {
              const where = `At ${width}, in Running total under ${grouping}, with watch hours, RPM and CTR chosen,`
              let held: number | null = null
              await chartsLanding(
                where,
                [
                  toggleHeadings.watchTime,
                  `RPM by ${grouping}`,
                  `Impressions click-through rate by ${grouping}`,
                ],
                problems,
                {
                  path: `/app/?window=last365&group=${grouping}&chart=aggregate&card=watchTime,rpm,ctr`,
                  whileHeld: async () => {
                    held = (await evaluate(
                      `document.querySelector('.placeholders .metric-charts .metric-chart .placeholder-heading')?.getBoundingClientRect().height ?? null`,
                    )) as number | null
                  },
                },
              )
              const landed =
                (await evaluate(`[...document.querySelectorAll('section.metric-charts .metric-chart h2')]
                  .filter((heading) => heading.closest('.placeholders') === null)
                  .map((heading) => [heading.textContent, heading.getBoundingClientRect().height])`)) as [
                  string,
                  number,
                ][]
              const place = held as number | null
              if (place === null) problems.push(`${where} the placeholder holds no heading place`)
              for (const [heading, height] of landed) {
                if (place !== null && height > place + 0.5) {
                  problems.push(
                    `${where} the heading "${heading}" is ${at(height)} tall, past its place's ${at(place)}`,
                  )
                }
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#391: with the summary's read held through
    // the Fetch domain, at 1440x900 and 375px, "Show numbers as" is held exactly where it lands: not
    // over RPM and CTR alone, which draw the same in both modes, and beside watch hours, which adds
    // its days up, on the last 365 days, beside "Group by", and on the last 7, which offer Day alone.
    // The first chart's place sits as far below the charts card's top as the landed first chart, so
    // the toolbar's place is as tall as the toolbar, and the charts card and the numbers table land
    // where they were held. Running total is saved in the address, so a held running total note
    // would show too.
    for (const [width, metrics] of widths) {
      await walk(
        `state: "Show numbers as" holds its place only beside a chart it changes at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            /** Whether the modes show in the charts card, and its first chart's offset in it. */
            const toolbarOf = (placeholder: boolean) =>
              evaluate(`(() => {
                  const grid = ${placeholder} ? document.querySelector('.placeholders .summary-grid') : ${landedGrid}
                  const charts = grid?.querySelector(':scope > [data-card-type="charts"] .metric-charts')
                  const chart = charts?.querySelector('.metric-chart')
                  if (!charts || !chart) return null
                  const shown = (each) => getComputedStyle(each).display !== 'none'
                  return {
                    modes: ${placeholder}
                      ? [...charts.querySelectorAll('.metric-charts-modes, .placeholder-toolbar')].some(shown)
                      : charts.querySelector('fieldset[aria-label="Show numbers as"]') !== null,
                    offset: chart.getBoundingClientRect().top - charts.getBoundingClientRect().top,
                  }
                })()`) as Promise<{ modes: boolean; offset: number } | null>
            for (const window of ['last365', 'last7'] as const) {
              for (const [cards, headings, modes] of [
                ['rpm,ctr', ['RPM', 'Impressions click-through rate'], false],
                ['watchTime,rpm', [toggleHeadings.watchTime, 'RPM by day'], true],
              ] as const) {
                const where = `At ${width}, on ${window} in Running total with ${cards} chosen,`
                let held: Awaited<ReturnType<typeof toolbarOf>> = null
                await chartsLanding(where, [...headings], problems, {
                  path: `/app/?window=${window}&chart=aggregate&card=${cards}`,
                  whileHeld: async () => {
                    held = await toolbarOf(true)
                  },
                })
                const landed = await toolbarOf(false)
                const place = held as Awaited<ReturnType<typeof toolbarOf>>
                if (!place || !landed) {
                  problems.push(`${where} no charts card ${place ? 'landed' : 'was held'}`)
                  continue
                }
                if (place.modes !== modes || landed.modes !== modes) {
                  problems.push(
                    `${where} the modes are ${place.modes ? '' : 'not '}held and ${landed.modes ? '' : 'not '}landed, where they should ${modes ? '' : 'not '}show`,
                  )
                }
                if (Math.abs(place.offset - landed.offset) > 0.5) {
                  problems.push(
                    `${where} the first chart sits ${at(place.offset)} into the held card and ${at(landed.offset)} into the landed one`,
                  )
                }
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#391: on a video's detail screen, at
    // 1440x900 and 375px, "Show numbers as" does not show over the RPM chart alone, which draws the
    // same in both modes, and shows beside the revenue chart, which adds its days up.
    for (const [width, metrics] of widths) {
      await walk(
        `state: "Show numbers as" shows on a video's detail screen only beside a chart it changes at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            for (const [cards, headings, modes] of [
              ['rpm', ['RPM'], false],
              ['revenue,rpm', [toggleHeadings.revenue, 'RPM by day'], true],
            ] as const) {
              const where = `On a video's detail screen at ${width} in Running total with ${cards} chosen,`
              await goTo({
                path: `/app/videos/${encodeURIComponent(newestVideo.id)}?chart=aggregate&card=${cards}`,
                page: false,
              })
              await chartsShownAre([...headings], where)
              const shown = await evaluate(
                `document.querySelector('section.metric-charts fieldset[aria-label="Show numbers as"]') !== null`,
              )
              if (shown !== modes) {
                problems.push(`${where} "Show numbers as" ${shown ? 'shows' : 'does not show'}`)
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#336: with the summary's read held through
    // the Fetch domain, at 1440x900 and 375px, the numbers table's top and height are the
    // placeholder's when its rows land under Week: on the last 90 days, whose 14 weeks fill the
    // box's ten body rows, and on the last 28 days, whose 5 weeks hold fewer rows than its days.
    // A table shorter than its box draws no line under its last row, so it lands 1px shorter than
    // its place, as a table of days does on the last 7 days; that one, up to 1.5px, is allowed.
    // At 375px a column heading wraps to a second line, which the place's one heading row does not
    // hold for a table of days either (app.css, .numbers-table), so a landed table shorter than its
    // box is read less its heading row's lines past one. Each landed body row is one line, as tall as the
    // total row, at every width.
    for (const [width, metrics] of widths) {
      await walk(
        `state: the numbers table holds the grouped rows' place as the numbers land at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const problems: string[] = []
            for (const [window, allowed] of [
              ['last90', 0.5],
              ['last28', 1.5],
            ] as const) {
              const where = `At ${width}, on ${window} under Week,`
              heldSummaryReads.length = 0
              await send('Fetch.enable', {
                patterns: [{ urlPattern: '*/api/channels/*/summary*' }],
              })
              try {
                await send('Page.navigate', {
                  url: `${stub.origin}/app/?window=${window}&group=week`,
                })
                await waitFor(
                  `document.querySelector('.placeholders .summary-grid > [data-card-type="numbersTable"]') !== null`,
                  `${where} the summary placeholder held no place for the numbers table`,
                )
                await awaitHeldSummaryRead(`${where} the summary read was never held`)
                const tableOf = (boxes: SummaryBox[] | null) =>
                  boxes?.find(({ type }) => type === 'numbersTable') ?? null
                const held = tableOf(await summaryBoxesOf(true))
                if (!held) throw new Error(`${where} the placeholder holds no numbers table`)
                await send('Fetch.disable')
                await waitFor(
                  `(() => { const grid = ${landedGrid}; return grid !== undefined && grid.querySelector(':scope > [data-card-type="numbersTable"] table caption')?.textContent === 'Numbers by week' })()`,
                  `${where} the numbers table never landed by week`,
                )
                /**
                 * The landed table's box, its height less its heading row's lines past one, and
                 * how many of its body rows are taller than its one-line total row.
                 */
                const landedTable = async () => {
                  const table = tableOf(await summaryBoxesOf(false))
                  const { headingPastOne, tallRows } = (await evaluate(`(() => {
                      const box = ${landedGrid}?.querySelector(':scope > [data-card-type="numbersTable"] .numbers-table')
                      const line = box?.querySelector('tfoot tr')?.getBoundingClientRect().height ?? 0
                      const heading = box?.querySelector('thead')?.getBoundingClientRect().height ?? 0
                      const rows = [...(box?.querySelectorAll('tbody tr') ?? [])]
                      return {
                        // A box that scrolls is its rows' height whatever its heading's lines.
                        headingPastOne: box && box.scrollHeight > box.clientHeight ? 0 : Math.max(0, heading - line),
                        tallRows: rows.filter((row) => row.getBoundingClientRect().height > line + 0.5).length,
                      }
                    })()`)) as { headingPastOne: number; tallRows: number }
                  return {
                    table: table && { ...table, height: table.height - headingPastOne },
                    tallRows,
                  }
                }
                const offOf = (landed: SummaryBox | null) =>
                  landed
                    ? (['top', 'height'] as const)
                        .filter((key) => Math.abs(held[key] - landed[key]) > allowed)
                        .map(
                          (key) => `${key} is ${at(held[key])} held and ${at(landed[key])} landed`,
                        )
                    : ['no landed numbers table']
                let landed = await landedTable()
                let off = offOf(landed.table)
                for (let attempt = 0; attempt < 100 && off.length > 0; attempt++) {
                  await delay(100)
                  landed = await landedTable()
                  off = offOf(landed.table)
                }
                problems.push(
                  ...off.map((each) => `${where} the numbers table moved as it landed: ${each}`),
                )
                if (landed.tallRows > 0) {
                  problems.push(`${where} ${landed.tallRows} body rows take more than one line`)
                }
              } finally {
                await send('Fetch.disable')
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#281: with the
    // summary's read held through the Fetch domain, at 1440x900 and 375px on the last 28 days by
    // day and under Week, the charts card's top and height and the numbers table's top are the
    // placeholder's when the numbers land, so the earlier line moves nothing; and on the engaged
    // views chart, Chrome paints the earlier line in the accent at a stroke opacity under 1 before
    // the chosen line, at full opacity, so the earlier line sits under it. The chart's views line,
    // in soft ink, has no earlier line of its own (stillstats#481).
    for (const [width, metrics] of widths) {
      await walk(`state: the earlier line is drawn under the chosen one at ${width}`, () =>
        withNoChartChoice(async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          const problems: string[] = []
          for (const grouping of ['day', 'week'] as const) {
            const where = `At ${width}, on the last 28 days under ${grouping},`
            await chartsLanding(where, [toggleHeadings.engagedViews], problems, {
              path: `/app/?window=last28&group=${grouping}`,
            })
            const plot = `document.querySelector('section.metric-charts .metric-chart .cursor-plot-chart svg')`
            await waitFor(
              `(${plot}?.querySelectorAll('path, polyline').length ?? 0) > 1`,
              `${where} the engaged views chart drew no lines`,
            )
            const opacitiesOf = (token: string) =>
              evaluate(`(() => {
                  const probe = document.createElement('span')
                  probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('${token}').trim()
                  document.body.append(probe)
                  const colour = getComputedStyle(probe).color
                  probe.remove()
                  return [...${plot}.querySelectorAll('path, polyline')]
                    .filter((line) => getComputedStyle(line).stroke === colour)
                    .map((line) => Number(getComputedStyle(line).strokeOpacity))
                })()`) as Promise<number[]>
            const lines = await opacitiesOf('--accent')
            const viewsLines = await opacitiesOf('--ink-soft')
            if (viewsLines.filter((opacity) => opacity === 1).length === 0) {
              problems.push(`${where} the engaged views chart painted no views line`)
            }
            const quietViews = viewsLines.filter((opacity) => opacity > 0 && opacity < 1)
            if (quietViews.length > 0) {
              problems.push(
                `${where} the engaged views chart painted ${quietViews.length} quieter views lines, an earlier views line no hover card reads`,
              )
            }
            const firstQuiet = lines.findIndex((opacity) => opacity > 0 && opacity < 1)
            const firstChosen = lines.indexOf(1)
            if (firstQuiet === -1 || firstChosen === -1 || firstQuiet > firstChosen) {
              problems.push(
                `${where} the accent lines' stroke opacities in paint order are ${JSON.stringify(lines)}: no quieter earlier line painted before the chosen one`,
              )
            }
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        }),
      )
    }

    // stillstats#333: in Revenue only, with the summary's read held through the Fetch domain, at
    // 1440x900 and 375px, the charts card's top and height and the numbers table's top, or their
    // absence, are the placeholder's when the numbers land: on the sample channel without revenue
    // consent, where no chart and no numbers table column can draw, so neither lands, and with it,
    // where the revenue chart shows. A grid cell that takes no box, as an empty one does, is absent.
    // stillstats#334: with consent, the revenue chart lands with the upload marker row under the
    // axis, so the placeholder holds one chart place and the row's, and the comparison is not
    // vacuous: it fails when no marker row lands.
    type SectionBox = { top: number; height: number } | null
    /** The charts card's and the numbers table's cells in the placeholder's grid or the landed one. */
    const sectionBoxesOf = (placeholder: boolean) =>
      evaluate(`(() => {
        const grid = [...document.querySelectorAll('.summary-grid')].find((each) => (each.closest('.placeholders') !== null) === ${placeholder})
        if (!grid) return null
        const boxOf = (type) => {
          const cell = grid.querySelector(':scope > [data-card-type="' + type + '"]')
          if (!cell || getComputedStyle(cell).display === 'none') return null
          const box = cell.getBoundingClientRect()
          return { top: box.top + scrollY, height: box.height }
        }
        return { charts: boxOf('charts'), numbersTable: boxOf('numbersTable') }
      })()`) as Promise<{ charts: SectionBox; numbersTable: SectionBox } | null>
    for (const [width, metrics] of widths) {
      await walk(
        `state: Revenue only holds still as the numbers land, with revenue consent and without, at ${width}`,
        () =>
          withNoChartChoice(async () => {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            const saved = (await preferencesCall('GET')) as Record<string, unknown>
            await preferencesCall('PUT', { ...saved, layout: appliedCopyOf('revenue_only') })
            const problems: string[] = []
            /** The held cells against the landed ones, once the landed cells hold no place. */
            async function revenueOnlyLanding(where: string, headings: string[]): Promise<void> {
              heldSummaryReads.length = 0
              await send('Fetch.enable', {
                patterns: [{ urlPattern: '*/api/channels/*/summary*' }],
              })
              try {
                await send('Page.navigate', { url: `${stub.origin}/app/` })
                await waitFor(
                  `document.querySelector('.placeholders .summary-grid > [data-card-type]') !== null`,
                  `${where} the summary placeholder held no card's place`,
                )
                await awaitHeldSummaryRead(`${where} the summary read was never held`)
                const place = await sectionBoxesOf(true)
                if (!place) throw new Error(`${where} no summary placeholder shows`)
                // stillstats#163: the numbers table has a place only where a column of it can draw.
                if ((place.numbersTable !== null) !== headings.length > 0) {
                  problems.push(
                    `${where} the placeholder ${place.numbersTable ? 'holds' : 'lacks'} a numbers table place`,
                  )
                }
                // stillstats#334 and stillstats#662: the places held, the charts' and the upload
                // marker rows', counted before the numbers land, and the placeholder marker row's
                // left edge so it stays aligned with the landed upload markers' gutter.
                const placesHeld = (await evaluate(
                  `[document.querySelectorAll('.placeholders .metric-charts .metric-chart').length, document.querySelectorAll('.placeholders .metric-charts .placeholder-upload-markers').length, document.querySelector('.placeholders .metric-charts .placeholder-upload-markers')?.getBoundingClientRect().left ?? null]`,
                )) as [number, number, number | null]
                await send('Fetch.disable')
                // The charts' chunk can land after the numbers, its fallback the placeholder, so
                // the landed cells are read once they hold no place.
                await waitFor(
                  `(() => { const grid = ${landedGrid}; return grid !== undefined && grid.querySelector(':scope > [data-card-type="charts"] .placeholder, :scope > [data-card-type="numbersTable"] .placeholder') === null })()`,
                  `${where} the charts and the numbers table never landed`,
                )
                await chartsShownAre(headings, where)
                if (placesHeld[0] !== headings.length) {
                  problems.push(
                    `${where} the placeholder holds ${String(placesHeld[0])} chart places, not ${headings.length}`,
                  )
                }
                // With a chart shown, the sample's uploads in the window land a marker row under
                // the axis, so the comparison below holds the row; the placeholder holds as many.
                const landedMarkers = (await evaluate(
                  `[document.querySelectorAll('section.metric-charts .upload-markers-track').length, document.querySelector('section.metric-charts .upload-markers-track')?.getBoundingClientRect().left ?? null]`,
                )) as [number, number | null]
                const markerRows = landedMarkers[0]
                if (headings.length > 0 && markerRows === 0) {
                  problems.push(`${where} the charts card landed no upload marker row`)
                }
                if (placesHeld[1] !== markerRows) {
                  problems.push(
                    `${where} the placeholder holds ${String(placesHeld[1])} upload marker rows and ${String(markerRows)} land`,
                  )
                }
                if (
                  placesHeld[2] !== null &&
                  landedMarkers[1] !== null &&
                  Math.abs(placesHeld[2] - landedMarkers[1]) > 0.5
                ) {
                  problems.push(
                    `${where} the placeholder upload marker row sits at ${at(placesHeld[2])}, not ${at(landedMarkers[1])}`,
                  )
                }
                const textOf = (box: SectionBox) =>
                  box ? `top ${at(box.top)}, height ${at(box.height)}` : 'absent'
                const offOf = (landed: Awaited<ReturnType<typeof sectionBoxesOf>>) => {
                  if (!landed) return ['no landed summary grid shows']
                  return (['charts', 'numbersTable'] as const).flatMap((type) => {
                    const [held, card] = [place[type], landed[type]]
                    const keys =
                      type === 'charts' ? (['top', 'height'] as const) : (['top'] as const)
                    const moved =
                      held === null || card === null
                        ? held !== card
                        : keys.some((key) => Math.abs(held[key] - card[key]) > 0.5)
                    return moved
                      ? [`${type} is ${textOf(held)} held and ${textOf(card)} landed`]
                      : []
                  })
                }
                let off = offOf(await sectionBoxesOf(false))
                for (let attempt = 0; attempt < 100 && off.length > 0; attempt++) {
                  await delay(100)
                  off = offOf(await sectionBoxesOf(false))
                }
                problems.push(
                  ...off.map((each) => `${where} the summary moved as it landed: ${each}`),
                )
              } finally {
                await send('Fetch.disable')
              }
            }
            try {
              stub.setRevenueConsented(false)
              await revenueOnlyLanding(`In Revenue only without revenue consent at ${width},`, [])
              stub.setRevenueConsented(true)
              await revenueOnlyLanding(`In Revenue only with revenue consent at ${width},`, [
                toggleHeadings.revenue,
              ])
            } finally {
              stub.setRevenueConsented(true)
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )
    }

    // stillstats#292: on a video's detail screen, at 1440x900 and 375px, the default shows engaged
    // views alone, and a real press on the watch hours label saves a choice of two. With the
    // video's read held through the Fetch domain, a load of its address with no chart choice in it
    // holds two chart places, and the charts part's height is the placeholder's when the numbers
    // land. The detail's charts and numbers table share one section, so the charts part runs from
    // the section's top to the bottom of the axis, the note on how current the numbers are sitting
    // in the controls bar (stillstats#385). The section's own top on the page is the placeholder's
    // too, under the cards, the paid channel's impressions and CTR cards among them, and the note
    // on the currency (stillstats#366).
    const detailPath = `/app/videos/${encodeURIComponent(newestVideo.id)}`
    for (const [width, metrics] of widths) {
      await walk(`state: a video's charts land in their placeholder's places at ${width}`, () =>
        withNoChartChoice(async () => {
          const where = `On a video's detail screen at ${width},`
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: detailPath, page: false })
          await chartsShownAre([toggleHeadings.engagedViews], `${where} by default`)
          await pressCardToggle(toggleHeadings.watchTime)
          const two = [toggleHeadings.engagedViews, toggleHeadings.watchTime]
          await chartsShownAre(two, `${where} after a press on watch hours`)
          let saved = (await preferencesCall('GET')) as { chartChoice?: string[] }
          for (let attempt = 0; attempt < 30 && saved.chartChoice?.length !== 2; attempt++) {
            await delay(100)
            saved = (await preferencesCall('GET')) as { chartChoice?: string[] }
          }
          if (saved.chartChoice?.join(',') !== 'engagedViews,watchTime') {
            throw new Error(
              `${where} the press saved the chart choice ${JSON.stringify(saved.chartChoice)}`,
            )
          }
          /**
           * The section's top on the page and the charts part's height in it, held or landed: from
           * the section's top to the bottom of the axis, the last of the charts part in daily mode, as the note on how
           * current the numbers are is the controls bar's (stillstats#385).
           */
          const chartsPartOf = (section: string, axis: string) =>
            evaluate(`(() => {
                const section = document.querySelector('${section}')
                const axis = Array.from(section?.querySelectorAll(':scope > ${axis}') ?? []).at(-1)
                return section && axis
                  ? {
                      chartsTop: section.getBoundingClientRect().top + scrollY,
                      chartsHeight: axis.getBoundingClientRect().bottom - section.getBoundingClientRect().top,
                    }
                  : null
              })()`) as Promise<{ chartsTop: number; chartsHeight: number } | null>
          heldSummaryReads.length = 0
          await send('Fetch.enable', {
            patterns: [
              { urlPattern: `*/api/channels/*/videos/${encodeURIComponent(newestVideo.id)}*` },
            ],
          })
          try {
            await send('Page.navigate', { url: `${stub.origin}${detailPath}` })
            await waitFor(
              `document.querySelector('[aria-busy="true"] .metric-charts') !== null`,
              `${where} the detail placeholder held no place for the charts`,
            )
            for (let attempt = 0; attempt < 100 && heldSummaryReads.length === 0; attempt++) {
              await delay(50)
            }
            if (heldSummaryReads.length === 0) {
              throw new Error(`${where} the video's read was never held`)
            }
            const problems: string[] = []
            const placesHeld = await evaluate(
              `document.querySelectorAll('[aria-busy="true"] .metric-charts .metric-chart').length`,
            )
            if (placesHeld !== two.length) {
              problems.push(
                `${where} the placeholder holds ${String(placesHeld)} chart places, not ${two.length}`,
              )
            }
            const held = await chartsPartOf(
              '[aria-busy="true"] .metric-charts',
              '.placeholder-axis',
            )
            if (!held) throw new Error(`${where} the placeholder holds no charts part`)
            await send('Fetch.disable')
            await chartsShownAre(two, where)
            const offOf = (landed: typeof held | null) =>
              landed
                ? (Object.keys(held) as (keyof typeof held)[])
                    .filter((key) => Math.abs(held[key] - landed[key]) > 0.5)
                    .map((key) => `${key} is ${at(held[key])} held and ${at(landed[key])} landed`)
                : ['no landed charts part']
            const landed = () => chartsPartOf('section.metric-charts', '.metric-charts-axis')
            let off = offOf(await landed())
            for (let attempt = 0; attempt < 100 && off.length > 0; attempt++) {
              await delay(100)
              off = offOf(await landed())
            }
            problems.push(...off.map((each) => `${where} the charts moved as they landed: ${each}`))
            if (problems.length > 0) throw new Error(problems.join('; '))
          } finally {
            await send('Fetch.disable')
          }
        }),
      )
    }

    // stillstats#351: at 1440x900 on a video's detail screen, with only impressions and CTR saved,
    // which the screen never draws, engaged views shows as the default in their place, and its
    // label and its heading toggle read on Chrome's accessibility tree as buttons that keep their
    // names, pressed and unavailable. A real press on the label leaves the saved choice as it is.
    await walk(
      "state: a video's default chart's toggles read pressed and unavailable at 1440px",
      () =>
        withNoChartChoice(async () => {
          const where = "On a video's detail screen with only impressions and CTR saved,"
          await preferencesCall('PUT', { chartChoice: ['impressions', 'ctr'] })
          await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
          await goTo({ path: detailPath, page: false })
          await chartsShownAre([toggleHeadings.engagedViews], `${where} by default`)
          const problems: string[] = []
          for (const [scope, name, what] of [
            [cardToggles, engagedViewsLabel, 'the engaged views label'],
            [headingToggles, toggleHeadings.engagedViews, 'the engaged views heading toggle'],
          ] as const) {
            const { nodes } = (await send('Accessibility.getPartialAXTree', {
              objectId: await buttonWithin(scope, name),
              fetchRelatives: false,
            })) as {
              nodes: {
                role?: { value?: unknown }
                name?: { value?: unknown }
                properties?: { name: string; value: { value?: unknown } }[]
              }[]
            }
            const [node] = nodes
            const property = (key: string) =>
              node?.properties?.find((each) => each.name === key)?.value.value
            const read = {
              role: node?.role?.value,
              name: node?.name?.value,
              pressed: property('pressed'),
              disabled: property('disabled'),
            }
            const expected = { role: 'button', name, pressed: 'true', disabled: true }
            if (JSON.stringify(read) !== JSON.stringify(expected)) {
              problems.push(`${where} ${what} reads ${JSON.stringify(read)}`)
            }
          }
          await pressCardToggle(engagedViewsLabel)
          await delay(settleMs)
          const saved = (await preferencesCall('GET')) as { chartChoice?: string[] }
          if (saved.chartChoice?.join(',') !== 'impressions,ctr') {
            problems.push(
              `${where} a press on the engaged views label saved ${JSON.stringify(saved.chartChoice)}`,
            )
          }
          await chartsShownAre([toggleHeadings.engagedViews], `${where} after a press`)
          if (problems.length > 0) throw new Error(problems.join('; '))
        }),
    )

    // stillstats#294: at 1440x900 on the paid sample channel, every format, on the last 7 days,
    // which hold the sample's losing day (`losingDay`), a real press on the Subscribers card's label
    // shows the net subscribers chart after engaged views, whose zero line lies inside its plot,
    // strictly above its bottom edge and below its top, and whose bottom scale label is below zero.
    await walk('state: the net subscribers chart draws from its zero line at 1440px', () =>
      withNoChartChoice(async () => {
        const where = 'At 1440px on the last 7 days,'
        if (daysFrom(losingDay, lastProcessedDay) >= 7 || losingDay > lastProcessedDay) {
          throw new Error(`${where} the sample's losing day ${losingDay} is outside the window`)
        }
        await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1440), mobile: false })
        await goTo({ path: '/app/?window=last7', page: false })
        await chartsShownAre([toggleHeadings.engagedViews], `${where} by default`)
        await pressCardToggle('Subscribers')
        await chartsShownAre(
          [toggleHeadings.engagedViews, 'Net subscribers'],
          `${where} after a press on the Subscribers label`,
        )
        const net = (await evaluate(`(() => {
          const chart = [...document.querySelectorAll('section.metric-charts .metric-chart')].find(
            (each) => each.closest('.placeholders') === null && each.querySelector('h2')?.textContent === 'Net subscribers',
          )
          const plot = chart?.querySelector('.chart-plot')?.getBoundingClientRect()
          const line = chart?.querySelector('.zero-line')?.getBoundingClientRect()
          return {
            plot: plot && { top: plot.top, bottom: plot.bottom, left: plot.left, right: plot.right },
            line: line && { top: line.top, bottom: line.bottom, left: line.left, right: line.right },
            bottomLabel: chart?.querySelectorAll('.chart-label')[1]?.textContent ?? null,
          }
        })()`)) as {
          plot?: { top: number; bottom: number; left: number; right: number }
          line?: { top: number; bottom: number; left: number; right: number }
          bottomLabel: string | null
        }
        const { plot, line, bottomLabel } = net
        if (
          !plot ||
          !line ||
          line.left < plot.left - 0.5 ||
          line.right > plot.right + 0.5 ||
          line.top <= plot.top ||
          line.bottom >= plot.bottom
        ) {
          throw new Error(
            `${where} the net subscribers chart's zero line is not inside its plot, above its bottom edge: ${JSON.stringify(net)}`,
          )
        }
        // The locale's minus sign, a hyphen-minus in en-US.
        if (!bottomLabel || !/^[-\u2212]\d/.test(bottomLabel)) {
          throw new Error(
            `${where} the net subscribers chart's bottom scale label is ${JSON.stringify(bottomLabel)}, not below zero`,
          )
        }
      }),
    )

    // stillstats#571: below 40rem with `release_phone_controls` on, the channel screen puts the
    // charted figure first. At 375x812, 360x640 and 320x568, light and dark, with Last 28 days and
    // 2025, the landed summary runs the engaged views card straight after the bar, then the charts,
    // whose first plot ends above "Add a chart" (an h2 on the accessibility tree), then the other
    // metric cards, then the Subscribers total, "Get more views" and the numbers table, with nothing
    // past the window's width. A real press on a card under "Add a chart" moves it up beside its
    // chart and a second press moves it back, focus staying on the card's button each time. A layout
    // with no charts card and one with every chart off keep their saved order on a phone, and
    // Everything, Revenue only and a custom layout keep their saved order at 1440x900 and 720x450
    // with the flag on and at 375x812 and 360x640 with it off. The plot starting on the first
    // screen at 375x812 is #572's step below, and 360x640 and 320x568 are #583's.
    {
      const chartFirstFlags = { release_phone_controls: true }
      const chartFirstOffFlags = { release_phone_controls: false }
      const phoneSizes = [
        ['375x812', narrow],
        ['360x640', { width: 360, height: 640, deviceScaleFactor: 1.5 }],
        ['320x568', { width: 320, height: 568, deviceScaleFactor: 2 }],
      ] as const
      const chartFirstWindows = [
        ['Last 28 days', '/app/?window=last28'],
        ['2025', '/app/?window=custom&from=2025-01-01&to=2025-12-31'],
      ] as const
      /** Everything in the phone's chart-first order with engaged views charted; `+` is the heading. */
      const everythingChartFirst = [
        'engagedViews',
        'charts',
        '+',
        'watchTime',
        'revenue',
        'views',
        'subscribersGained',
        'averageViewDuration',
        'averageViewPercentage',
        'impressions',
        'ctr',
        'subscribers',
        'getMoreViews',
        'numbersTable',
      ]
      type Box = { top: number; bottom: number; left: number; right: number }
      type ChartFirstRead = {
        order: string[]
        bar: Box
        first: Box | null
        charts: Box | null
        plot: Box | null
        heading: Box | null
        overflow: boolean
      }
      /** The landed summary's order, `+` for "Add a chart", and the boxes the checks read. */
      const readChartFirst = () =>
        evaluate(`(() => {
          const grid = [...document.querySelectorAll('.summary-grid')].find((each) => !each.closest('.placeholders'))
          const bar = document.querySelector('.controls-bar')
          if (!grid || !bar) return null
          const boxOf = (el) => {
            if (!el) return null
            const r = el.getBoundingClientRect()
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
          }
          return {
            order: [...grid.children].map((child) => child.matches('.summary-add-chart') ? '+' : child.dataset.cardType ?? child.tagName),
            bar: boxOf(bar),
            first: boxOf(grid.children[0]),
            charts: boxOf(grid.querySelector('[data-card-type="charts"]')),
            plot: boxOf(grid.querySelector('[data-card-type="charts"] .metric-chart .chart')),
            heading: boxOf(grid.querySelector('.summary-add-chart')),
            overflow: document.documentElement.scrollWidth > innerWidth + 1,
          }
        })()`) as Promise<ChartFirstRead | null>
      /** Waits for the landed summary with its charts drawn, or with none when `charts` is false. */
      const landed = (charts = true) =>
        waitFor(
          `[...document.querySelectorAll('.summary-grid')].some((grid) => !grid.closest('.placeholders') && ${
            charts
              ? `grid.querySelector('[data-card-type="charts"] .metric-chart .chart') !== null`
              : 'true'
          })`,
          'The summary did not land',
        )
      /** `types` with only the cards the landed grid holds, as the sample may draw fewer. */
      const keptIn = (types: readonly string[], order: readonly string[]) =>
        types.filter((type) => type === '+' || order.includes(type))
      /** The order a saved layout of these cards keeps, as the landed grid holds them. */
      const savedOrderIn = (cards: readonly LayoutCard[], order: readonly string[]) =>
        keptIn(
          cards.map(({ type }) => type),
          order,
        )
      const { from: _from, ...everythingCopy } = appliedCopyOf('everything')
      const customCards: LayoutCard[] = [
        { type: 'getMoreViews', width: 4 },
        { type: 'watchTime', width: 4 },
        { type: 'charts', width: 12 },
        { type: 'engagedViews', width: 4 },
        { type: 'numbersTable', width: 12 },
      ]
      const noChartsCards: LayoutCard[] = [
        { type: 'numbersTable', width: 12 },
        { type: 'watchTime', width: 4 },
        { type: 'engagedViews', width: 4 },
        { type: 'getMoreViews', width: 4 },
      ]
      /**
       * The positive gate proof a saved-order check opens with, as #570's parity step does: on a
       * phone at 375x812 with the flag on and Everything saved with no chart choice, the summary
       * leads with the engaged views card, the charts and "Add a chart". Without it a check that the
       * saved order holds would pass on a build that never takes the phone order at all. Runs inside
       * `withFlags(chartFirstFlags, ...)` and `withNoChartChoice`, and leaves the window at 375x812.
       */
      async function chartFirstProof(problems: string[], where: string): Promise<void> {
        await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
        await preferencesCall('PUT', { layout: { ...everythingCopy } })
        await goTo({ path: '/app/?window=last28', page: false })
        await landed()
        const read = await readChartFirst()
        if (read?.order.slice(0, 3).join() !== 'engagedViews,charts,+') {
          problems.push(
            `${where}: at 375x812 with the flag on, Everything does not lead with its charted figure: ${JSON.stringify(read?.order)}`,
          )
        }
      }

      await walk(
        'state: on a phone the channel screen leads with the charted figure and its chart, then "Add a chart" (stillstats#571)',
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              const problems: string[] = []
              try {
                for (const colorScheme of ['light', 'dark'] as const) {
                  await send('Emulation.setEmulatedMedia', {
                    features: [{ name: 'prefers-color-scheme', value: colorScheme }],
                  })
                  for (const [label, metrics] of phoneSizes) {
                    await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
                    for (const [rangeName, path] of chartFirstWindows) {
                      const where = `${rangeName} at ${label} in ${colorScheme} mode:`
                      await goTo({ path, page: false })
                      await landed()
                      await controlOnceShown('heading', 'Add a chart')
                      const read = await readChartFirst()
                      if (!read?.first || !read.charts || !read.plot || !read.heading) {
                        problems.push(
                          `${where} the summary is missing parts: ${JSON.stringify(read)}`,
                        )
                        continue
                      }
                      const expected = keptIn(everythingChartFirst, read.order)
                      if (read.order.join() !== expected.join()) {
                        problems.push(
                          `${where} the summary runs ${JSON.stringify(read.order)}, not ${JSON.stringify(expected)}`,
                        )
                      }
                      // The charted card follows the bar at the screen's gap, nothing between them.
                      if (
                        read.first.top < read.bar.bottom - 0.5 ||
                        read.first.top - read.bar.bottom > 40
                      ) {
                        problems.push(
                          `${where} the charted card is not straight after the bar: bar=${JSON.stringify(read.bar)} card=${JSON.stringify(read.first)}`,
                        )
                      }
                      if (
                        read.charts.top < read.first.bottom - 0.5 ||
                        read.plot.bottom > read.heading.top + 0.5
                      ) {
                        problems.push(
                          `${where} the chart does not sit between its card and "Add a chart": card=${JSON.stringify(read.first)} plot=${JSON.stringify(read.plot)} heading=${JSON.stringify(read.heading)}`,
                        )
                      }
                      if (read.overflow)
                        problems.push(`${where} the page runs past the window's width`)
                    }
                  }
                }
              } finally {
                await send('Emulation.setEmulatedMedia', {
                  features: [{ name: 'prefers-color-scheme', value: 'light' }],
                })
              }
              if (problems.length > 0) throw new Error(problems.join('; '))
            }),
          ),
      )

      await walk(
        'state: on a phone a press under "Add a chart" moves its card up beside its chart and back, focus staying on it (stillstats#571)',
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
              await goTo({ path: '/app/?window=last28', page: false })
              await landed()
              await pressCardToggle(toggleHeadings.watchTime)
              await chartsShownAre(
                [toggleHeadings.engagedViews, toggleHeadings.watchTime],
                'After a press on Watch hours under "Add a chart"',
              )
              const on = await readChartFirst()
              if (on?.order.slice(0, 4).join() !== 'engagedViews,watchTime,charts,+') {
                throw new Error(`After the press the summary runs ${JSON.stringify(on?.order)}`)
              }
              const focusedOn = await focusedRoleAndName()
              if (focusedOn !== `button ${toggleHeadings.watchTime}`) {
                throw new Error(
                  `After the press, focus is on ${focusedOn}, not the Watch hours card`,
                )
              }
              await pressCardToggle(toggleHeadings.watchTime)
              await chartsShownAre(
                [toggleHeadings.engagedViews],
                'After a second press on Watch hours',
              )
              const off = await readChartFirst()
              if (off?.order.slice(0, 4).join() !== 'engagedViews,charts,+,watchTime') {
                throw new Error(
                  `After the second press the summary runs ${JSON.stringify(off?.order)}`,
                )
              }
              const focusedOff = await focusedRoleAndName()
              if (focusedOff !== `button ${toggleHeadings.watchTime}`) {
                throw new Error(
                  `After the second press, focus is on ${focusedOff}, not the Watch hours card`,
                )
              }
            }),
          ),
      )

      await walk(
        'state: on a phone a layout with no charts card, and one with every chart off, keep their saved order (stillstats#571)',
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              const problems: string[] = []
              await chartFirstProof(problems, 'Before the saved-order checks')
              for (const [name, preferences, cards, charts] of [
                [
                  'No charts card',
                  { layout: { ...everythingCopy, cards: noChartsCards } },
                  noChartsCards,
                  false,
                ],
                [
                  'Every chart off',
                  { layout: { ...everythingCopy }, chartChoice: [] },
                  everythingCopy.cards,
                  false,
                ],
              ] as const) {
                await preferencesCall('PUT', preferences)
                await goTo({ path: '/app/?window=last28', page: false })
                await landed(charts)
                const read = await readChartFirst()
                const expected = read ? savedOrderIn(cards, read.order) : []
                if (!read || read.order.join() !== expected.join()) {
                  problems.push(
                    `${name} at 375x812: the summary runs ${JSON.stringify(read?.order)}, not ${JSON.stringify(expected)}`,
                  )
                }
              }
              if (problems.length > 0) throw new Error(problems.join('; '))
            }),
          ),
      )

      await walk(
        'state: from 40rem up and with release_phone_controls off, every layout keeps its saved order (stillstats#571)',
        async () => {
          const problems: string[] = []
          await withFlags(chartFirstFlags, () =>
            withNoChartChoice(() => chartFirstProof(problems, 'Before the parity checks')),
          )
          for (const [flagName, flags, sizes] of [
            [
              'on',
              chartFirstFlags,
              [
                ['1440x900', wideAt(1440), false],
                ['720x450', { width: 720, height: 450, deviceScaleFactor: 1.5 }, false],
              ],
            ],
            [
              'off',
              chartFirstOffFlags,
              [
                ['375x812', narrow, true],
                ['360x640', { width: 360, height: 640, deviceScaleFactor: 1.5 }, true],
              ],
            ],
          ] as const) {
            await withFlags(flags, () =>
              withNoChartChoice(async () => {
                for (const [label, metrics, mobile] of sizes) {
                  await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile })
                  for (const [layoutName, cards] of [
                    ['Everything', everythingCopy.cards],
                    ['Revenue only', appliedCopyOf('revenue_only').cards],
                    ['A custom layout', customCards],
                  ] as const) {
                    await preferencesCall('PUT', { layout: { ...everythingCopy, cards } })
                    await goTo({ path: '/app/?window=last28', page: false })
                    await landed()
                    const read = await readChartFirst()
                    const expected = read ? savedOrderIn(cards, read.order) : []
                    if (!read || read.order.join() !== expected.join()) {
                      problems.push(
                        `${layoutName} at ${label} with the flag ${flagName}: the summary runs ${JSON.stringify(read?.order)}, not ${JSON.stringify(expected)}`,
                      )
                    }
                  }
                }
              }),
            )
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        },
      )

      // stillstats#572: below 40rem with `release_phone_controls` on, the charts card's heading
      // toggles, "Group by" and "Show numbers as" move into the Chart options sheet, whose button
      // sits on the first chart's heading and names the grouping and mode. At all three phone sizes
      // in light and dark, with Last 28 days and 2025, the plot starts on the first screen with
      // the page at its top (stillstats#583). At 375x812 and 320x568,
      // on the channel screen and one video, a real press opens the sheet with its choices in
      // order (no "Group by" on one video), focus moves inside it, Tab stays inside it, its title,
      // Close and Done sit inside the window at its foot, a real press on a choice changes the chart
      // behind it and the button, and Done, Close and Escape each close it with focus back on the
      // button. From 40rem up with the flag on, and below it with the flag off, the charts card
      // keeps its toggles and toolbar and has no Chart options button.
      const optionsSheet = `document.querySelector('[data-slot="chart-options-sheet"]')`
      type OptionsButtonRead = {
        name: string | null
        text: string
        button: Box
        heading: Box | null
        plot: Box | null
        window: { width: number; height: number }
        scrollY: number
      }
      /** The Chart options button in `scope`, with the first chart's heading and plot boxes. */
      const readOptionsButton = (scope: string) =>
        evaluate(`(() => {
          const scope = [...document.querySelectorAll(${JSON.stringify(scope)})].find((each) => !each.closest('.placeholders'))
          const button = scope && [...scope.querySelectorAll('button')].find((each) => (each.getAttribute('aria-label') ?? '').startsWith('Chart options, '))
          if (!button) return null
          const boxOf = (el) => {
            if (!el) return null
            const r = el.getBoundingClientRect()
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
          }
          const first = scope.querySelector('.metric-chart')
          return {
            name: button.getAttribute('aria-label'),
            text: button.textContent,
            button: boxOf(button),
            heading: boxOf(button.closest('.metric-chart-heading')?.querySelector('h2')),
            plot: boxOf(first?.querySelector('.chart')),
            window: { width: innerWidth, height: innerHeight },
            scrollY,
          }
        })()`) as Promise<OptionsButtonRead | null>
      const summaryCharts = '.summary-grid [data-card-type="charts"]'
      const videoCharts = 'section.metric-charts'
      /** Waits for the Chart options button in `scope`, and fails, naming `what`, without one. */
      async function optionsButtonIn(scope: string, what: string): Promise<OptionsButtonRead> {
        for (let attempt = 0; attempt < 50; attempt++) {
          const read = await readOptionsButton(scope)
          if (read) return read
          await delay(100)
        }
        throw new Error(`${what}: no Chart options button`)
      }
      /** A real press at the centre of the Chart options button in `scope`, scrolled into view. */
      async function pressOptionsButton(scope: string, what: string): Promise<void> {
        const read = await optionsButtonIn(scope, what)
        const button = await buttonWithin(scope, read.name ?? '')
        await on(button, `function () { this.scrollIntoView({ block: 'center' }) }`)
        await delay(settleMs)
        const { x, y } = await centreOf(button)
        await pressAt(x, y)
        await waitFor(`${optionsSheet} !== null`, `${what}: a press opened no Chart options sheet`)
        await delay(settleMs)
      }
      type SheetRead = {
        labels: string[]
        focusInside: boolean
        sheet: Box
        title: Box | null
        close: Box | null
        done: Box | null
        window: { width: number; height: number }
      }
      const readSheet = () =>
        evaluate(`(() => {
          const sheet = ${optionsSheet}
          if (!sheet) return null
          const boxOf = (el) => {
            if (!el) return null
            const r = el.getBoundingClientRect()
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
          }
          return {
            labels: [...sheet.querySelectorAll('.options-sheet-body [aria-labelledby]')].map((group) => document.getElementById(group.getAttribute('aria-labelledby'))?.textContent ?? '?'),
            focusInside: sheet.contains(document.activeElement),
            sheet: boxOf(sheet),
            title: boxOf(sheet.querySelector('.options-sheet-title')),
            close: boxOf(sheet.querySelector('.options-sheet-close')),
            done: boxOf(sheet.querySelector('.options-sheet-done')),
            window: { width: innerWidth, height: innerHeight },
          }
        })()`) as Promise<SheetRead | null>
      const inWindow = (box: Box | null, window: { width: number; height: number }) =>
        box !== null &&
        box.top >= -0.5 &&
        box.left >= -0.5 &&
        box.bottom <= window.height + 0.5 &&
        box.right <= window.width + 0.5
      /** Fails, naming `what`, unless the sheet closed and focus is on the button named `name`. */
      async function closedOnButton(name: string, what: string): Promise<void> {
        await waitFor(`${optionsSheet} === null`, `${what}: the sheet did not close`, 30)
        await delay(settleMs)
        const focused = await focusedRoleAndName()
        if (focused !== `button ${name}`) {
          throw new Error(`${what}: focus is on ${focused}, not the button "${name}"`)
        }
      }
      /** A real press on the button named `name` inside the open sheet. */
      async function pressInSheet(name: string): Promise<void> {
        const button = await buttonWithin('[data-slot="chart-options-sheet"]', name)
        await on(button, `function () { this.scrollIntoView({ block: 'nearest' }) }`)
        const { x, y } = await centreOf(button)
        await pressAt(x, y)
        await delay(settleMs)
      }

      // The chooser stretches over its card through ::after. Check the actual hit area,
      // including the corners of a 44px square, since the label alone is only one line tall.
      const smallTargets = () =>
        evaluate(`(() => {
          const small = []
          for (const target of document.querySelectorAll('.app-header > :is(a, button), .controls-bar :is(button, select, input), .metric-chart-heading button')) {
            const { width, height } = target.getBoundingClientRect()
            if (width < 44 || height < 44) small.push([target.getAttribute('data-slot') ?? target.className, width, height])
          }
          const card = document.querySelector('.summary-grid .card-chosen')
          const chooser = card?.querySelector('.card-choose')
          if (!chooser) return [...small, 'missing charted card button']
          const { left, top, width, height } = card.getBoundingClientRect()
          for (const x of [-22, 22]) {
            for (const y of [-22, 22]) {
              if (!chooser.contains(document.elementFromPoint(left + width / 2 + x, top + height / 2 + y))) small.push('charted card')
            }
          }
          return small
        })()`) as Promise<unknown[]>

      // stillstats#625: the "What's new" notice sits above the controls bar on a first visit after a
      // release with highlights. At 360x640 the first plot still starts on the first screen under it,
      // the notice's link and close button take a touch across 44px, and one press closes it. At
      // 320x568 the first plot starts 22px above the fold with no notice at all, so only the
      // notice's targets and its close are checked there.
      await walk(
        'state: on a phone the "What\'s new" notice leaves the plot on the first screen, with 44px targets (stillstats#625)',
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              const problems: string[] = []
              const saved = (await preferencesCall('GET')) as object
              const notice = `document.querySelector('section[aria-label=${JSON.stringify(bannerLabel)}]')`
              try {
                for (const [label, metrics] of phoneSizes) {
                  await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
                  // No saved marker, as on a first visit after a release with highlights.
                  await preferencesCall('DELETE')
                  await goTo({ path: '/app/?window=last28', page: false })
                  await landed()
                  await waitFor(`${notice} !== null`, `At ${label}: no notice`)
                  await delay(settleMs)
                  const read = (await evaluate(`(() => {
                    scrollTo(0, 0)
                    const grid = [...document.querySelectorAll('.summary-grid')].find((each) => !each.closest('.placeholders'))
                    return {
                      plotTop: grid.querySelector('[data-card-type="charts"] .metric-chart .chart').getBoundingClientRect().top,
                      overflow: document.documentElement.scrollWidth > innerWidth + 1,
                      missed: [...${notice}.querySelectorAll('a, button')].filter((target) => {
                        const { left, top, width, height } = target.getBoundingClientRect()
                        return [-21, 21].some((x) => [-21, 21].some((y) =>
                          !target.contains(document.elementFromPoint(left + width / 2 + x, top + height / 2 + y))))
                      }).map((target) => target.getAttribute('aria-label') ?? target.textContent),
                    }
                  })()`)) as { plotTop: number; overflow: boolean; missed: string[] }
                  if (label !== '320x568' && read.plotTop >= metrics.height) {
                    problems.push(
                      `At ${label} the plot starts at ${Math.round(read.plotTop)} of ${metrics.height}px under the notice`,
                    )
                  }
                  if (read.overflow) problems.push(`At ${label} the page scrolls sideways`)
                  if (read.missed.length > 0) {
                    problems.push(`At ${label} under 44px: ${JSON.stringify(read.missed)}`)
                  }
                  const { x, y } = await centreOf(await control('button', bannerCloseLabel))
                  await pressAt(x, y)
                  await waitFor(`${notice} === null`, `At ${label}: one press left the notice`, 30)
                }
              } finally {
                await preferencesCall('DELETE')
                if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
              }
              if (problems.length > 0) throw new Error(problems.join('; '))
            }),
          ),
      )

      // stillstats#687: with the reads that bring the bounds held through the Fetch domain, the
      // video's own or every read of the channel screen, a screen loaded straight from its address
      // holds the places of "Data through" and of the Change switch's dates, so the bar keeps its
      // height, and what is under it its top, once they land. A range that ends before the last
      // processed day holds no row for the line and lands none.
      await walk(
        'state: on a phone the bar holds its height as the bounds land on a video and the channel screen (stillstats#687)',
        () =>
          withFlags(chartFirstFlags, async () => {
            const problems: string[] = []
            const video = `/app/videos/${encodeURIComponent(newestVideo.id)}`
            const read = () =>
              evaluate(`(() => {
                const bar = document.querySelector('.controls-bar')
                const under = bar?.nextElementSibling
                return bar && under && {
                  bar: bar.getBoundingClientRect().height,
                  under: under.getBoundingClientRect().top + scrollY,
                  cards: (document.querySelector('.video-detail .cards')?.getBoundingClientRect().top ?? 0) + scrollY,
                  line: document.querySelector('.processed-line') !== null,
                }
              })()`) as Promise<{
                bar: number
                under: number
                cards: number
                line: boolean
              } | null>
            for (const [width, metrics] of phoneSizes) {
              await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
              for (const [screen, path, line] of [
                ['a video', video, true],
                [
                  'a video over 2025',
                  `${video}?window=custom&from=2025-01-01&to=2025-12-31`,
                  false,
                ],
                ['the channel screen', '/app/', true],
                ['the channel screen over 12 months', '/app/?window=last12months', true],
                [
                  'the channel screen over 2025',
                  '/app/?window=custom&from=2025-01-01&to=2025-12-31',
                  false,
                ],
              ] as const) {
                const where = `At ${width} on ${screen}`
                heldSummaryReads.length = 0
                await send('Fetch.enable', {
                  patterns: [
                    {
                      urlPattern: path.startsWith(video)
                        ? `*/api/channels/*/videos/${encodeURIComponent(newestVideo.id)}*`
                        : '*/api/channels/*',
                    },
                  ],
                })
                try {
                  await send('Page.navigate', { url: `${stub.origin}${path}` })
                  await waitFor(
                    `document.querySelector('.controls-bar-phone') !== null && document.querySelector('[aria-busy="true"]') !== null`,
                    `${where}: no bar while the reads are held`,
                  )
                  await awaitHeldSummaryRead(`${where}: no read was held`)
                  await evaluate('document.fonts.ready.then(() => true)')
                  await delay(settleMs)
                  const held = await read()
                  await send('Fetch.disable')
                  await ready()
                  await delay(settleMs)
                  const landed = await read()
                  if (!held || !landed || held.line || landed.line !== line) {
                    problems.push(`${where}: ${JSON.stringify({ held, landed })}`)
                    continue
                  }
                  for (const key of ['bar', 'under', 'cards'] as const) {
                    if (Math.abs(held[key] - landed[key]) > 0.5) {
                      problems.push(`${where}: ${key} went from ${held[key]} to ${landed[key]}px`)
                    }
                  }
                } finally {
                  await send('Fetch.disable')
                }
              }
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )

      // stillstats#622: the header is the same on every screen with the phone controls bar, so its
      // controls take the same touch, at least 44px each way, on all three.
      await walk(
        "state: on a phone the header's targets are 44px and the same size on Channel, Audience and one video (stillstats#622)",
        () =>
          withFlags(chartFirstFlags, async () => {
            const problems: string[] = []
            try {
              for (const [label, metrics] of phoneSizes) {
                await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
                let onChannel = ''
                for (const [screen, path] of [
                  ['Channel', '/app/?window=last28'],
                  ['Audience', '/app/audience?window=last28'],
                  ['One video', `/app/videos/${encodeURIComponent(newestVideo.id)}?window=last28`],
                ] as const) {
                  await goTo({ path, page: false })
                  await waitFor(
                    `document.querySelector('.controls-bar-phone') !== null`,
                    `${screen} at ${label}: no phone controls bar`,
                  )
                  const targets = (await evaluate(
                    `[...document.querySelectorAll('.app-header > :is(a, button)')].map((target) => {
                      const { width, height } = target.getBoundingClientRect()
                      return [width, height]
                    })`,
                  )) as [number, number][]
                  const sizes = JSON.stringify(targets)
                  if (screen === 'Channel') onChannel = sizes
                  if (
                    targets.length !== 3 ||
                    sizes !== onChannel ||
                    targets.some(([width, height]) => width < 44 || height < 44)
                  ) {
                    problems.push(
                      `${screen} at ${label}: the header's targets are ${sizes}, and ${onChannel} on Channel`,
                    )
                  }
                }
              }
            } finally {
              await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
            }
            if (problems.length > 0) throw new Error(problems.join('; '))
          }),
      )

      await walk(
        "state: on a phone the charted figure's plot starts on the first screen, under the Chart options button (stillstats#572)",
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              const problems: string[] = []
              try {
                for (const colorScheme of ['light', 'dark'] as const) {
                  await send('Emulation.setEmulatedMedia', {
                    features: [{ name: 'prefers-color-scheme', value: colorScheme }],
                  })
                  for (const [label, metrics] of phoneSizes) {
                    await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
                    for (const [rangeName, path] of chartFirstWindows) {
                      const where = `${rangeName} at ${label} in ${colorScheme} mode:`
                      await goTo({ path, page: false })
                      await landed()
                      await evaluate('window.scrollTo(0, 0)')
                      const read = await optionsButtonIn(summaryCharts, where)
                      const small = await smallTargets()
                      if (small.length)
                        problems.push(`${where} targets below 44px: ${JSON.stringify(small)}`)
                      if (!read.plot || !read.heading) {
                        problems.push(
                          `${where} the first chart is missing parts: ${JSON.stringify(read)}`,
                        )
                        continue
                      }
                      console.log(
                        `stillstats#583 ${where} button "${read.text}" at ${Math.round(read.button.top)} to ${Math.round(read.button.bottom)}, plot top ${Math.round(read.plot.top)} of ${read.window.height}`,
                      )
                      if (
                        read.scrollY !== 0 ||
                        read.plot.top < 0 ||
                        read.plot.top >= read.window.height
                      ) {
                        problems.push(
                          `${where} the plot's top is not on the first screen: ${JSON.stringify(read)}`,
                        )
                      }
                      if (
                        read.button.right > read.window.width + 0.5 ||
                        read.button.bottom > read.plot.top + 0.5 ||
                        read.button.top > read.heading.bottom ||
                        read.button.bottom < read.heading.top
                      ) {
                        problems.push(
                          `${where} the button does not sit on the first chart's heading: ${JSON.stringify(read)}`,
                        )
                      }
                      if (
                        (await evaluate(
                          `document.querySelector(${JSON.stringify(summaryCharts)})?.querySelector('.chart-toggles, .metric-charts-toolbar, .metric-charts-modes') !== null`,
                        )) === true
                      ) {
                        problems.push(`${where} the charts card still holds its toggles or toolbar`)
                      }
                    }
                  }
                }
              } finally {
                await send('Emulation.setEmulatedMedia', {
                  features: [{ name: 'prefers-color-scheme', value: 'light' }],
                })
              }
              if (problems.length > 0) throw new Error(problems.join('; '))
            }),
          ),
      )

      await walk(
        'state: on a phone the Chart options sheet holds the choices in order, keeps focus inside, changes the chart behind it, and gives focus back (stillstats#572)',
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              const problems: string[] = []
              for (const [label, metrics] of [
                ['375x812', narrow],
                ['320x568', { width: 320, height: 568, deviceScaleFactor: 2 }],
              ] as const) {
                await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
                for (const [screen, path, scope, expected] of [
                  [
                    'the channel screen',
                    '/app/?window=custom&from=2025-01-01&to=2025-12-31',
                    summaryCharts,
                    ['Show charts', 'Group by', 'Show numbers as'],
                  ],
                  [
                    'one video',
                    `/app/videos/${encodeURIComponent(newestVideo.id)}?window=last28`,
                    videoCharts,
                    ['Show charts', 'Show numbers as'],
                  ],
                ] as const) {
                  const where = `On ${screen} at ${label}`
                  await goTo({ path, page: false })
                  await waitFor(
                    `[...document.querySelectorAll(${JSON.stringify(scope)})].some((each) => !each.closest('.placeholders') && each.querySelector('.metric-chart .chart') !== null)`,
                    `${where} the charts did not land`,
                  )
                  const before = await optionsButtonIn(scope, where)
                  await pressOptionsButton(scope, where)
                  const opened = await readSheet()
                  if (!opened) throw new Error(`${where} the sheet did not open`)
                  if (opened.labels.join('|') !== expected.join('|')) {
                    problems.push(
                      `${where} the sheet holds ${JSON.stringify(opened.labels)}, not ${JSON.stringify(expected)}`,
                    )
                  }
                  if (!opened.focusInside)
                    problems.push(`${where} focus did not move into the sheet`)
                  // Adversarial pass 1, finding 1: every control in the sheet is a 44px target and
                  // "Group by"'s segments stay inside its border at 320 wide.
                  const segments = (await evaluate(`(() => {
                    const group = ${optionsSheet}.querySelector('[data-slot="radio-group"]')
                    if (!group) return null
                    const box = group.getBoundingClientRect()
                    const items = [...group.querySelectorAll('[data-slot="radio-group-item"]')].map((item) => item.getBoundingClientRect())
                    return {
                      fits: group.scrollWidth <= group.clientWidth && items.every((item) => item.left >= box.left - 0.5 && item.right <= box.right + 0.5),
                      shortest: Math.min(...items.map((item) => item.height)),
                    }
                  })()`)) as { fits: boolean; shortest: number } | null
                  if (
                    screen === 'the channel screen' &&
                    (!segments?.fits || segments.shortest < 43.5)
                  ) {
                    problems.push(
                      `${where} "Group by" in the sheet reads ${JSON.stringify(segments)}`,
                    )
                  }
                  if (
                    !inWindow(opened.sheet, opened.window) ||
                    Math.abs(opened.sheet.bottom - opened.window.height) > 1 ||
                    !inWindow(opened.title, opened.window) ||
                    !inWindow(opened.close, opened.window) ||
                    !inWindow(opened.done, opened.window)
                  ) {
                    problems.push(
                      `${where} the sheet does not sit at the window's foot: ${JSON.stringify(opened)}`,
                    )
                  }
                  for (let tab = 0; tab < 16; tab++) {
                    await pressKey('Tab', 9)
                    try {
                      await waitFor(
                        `${optionsSheet}?.contains(document.activeElement) === true`,
                        'focus outside the sheet',
                        10,
                      )
                    } catch {
                      problems.push(
                        `${where} Tab ${tab + 1} left the sheet for ${await focusedRoleAndName()}`,
                      )
                      break
                    }
                  }
                  // A real press on a choice changes the chart behind the sheet and the button:
                  // Running total adds its note under the charts, and Month regroups them.
                  const noteShown = () =>
                    evaluate(
                      `[...document.querySelectorAll(${JSON.stringify(`${scope} p.note`)})].some((note) => !note.closest('.placeholders'))`,
                    ) as Promise<boolean>
                  if (await noteShown()) {
                    problems.push(`${where} the running total note shows before Running total`)
                  }
                  await pressInSheet('Running total')
                  if (screen === 'the channel screen') {
                    const month = await control('radio', 'Month')
                    await on(month, `function () { this.scrollIntoView({ block: 'nearest' }) }`)
                    const { x, y } = await centreOf(month)
                    await pressAt(x, y)
                    await delay(settleMs)
                  }
                  const wanted =
                    screen === 'the channel screen'
                      ? 'Chart options, Monthly · Running total'
                      : 'Chart options, Running total'
                  const after = await readOptionsButton(scope)
                  if (after?.name !== wanted) {
                    problems.push(
                      `${where} after the choices the button is named ${JSON.stringify(after?.name)}, not ${JSON.stringify(wanted)} (it was ${JSON.stringify(before.name)})`,
                    )
                  }
                  if (!(await noteShown())) {
                    problems.push(`${where} the chart behind the sheet shows no running total note`)
                  }
                  if ((await readSheet()) === null) {
                    problems.push(`${where} a choice closed the sheet`)
                  }
                  await pressInSheet('Done')
                  await closedOnButton(wanted, `${where}, Done`)
                  await pressOptionsButton(scope, where)
                  await pressKey('Escape', 27)
                  await closedOnButton(wanted, `${where}, Escape`)
                  await pressOptionsButton(scope, where)
                  await pressInSheet('Close chart options')
                  await closedOnButton(wanted, `${where}, Close`)
                  // Back to daily for the next screen, as the mode is one saved preference.
                  await pressOptionsButton(scope, where)
                  await pressInSheet('Daily')
                  await pressInSheet('Done')
                  await closedOnButton(
                    screen === 'the channel screen'
                      ? 'Chart options, Monthly'
                      : 'Chart options, Daily',
                    `${where}, back to daily`,
                  )
                }
              }
              if (problems.length > 0) throw new Error(problems.join('; '))
            }),
          ),
      )

      // stillstats#572 code review pass 1, finding 3: at 320x568 the button's longest name,
      // "Quarterly · Running total", beside a long first heading, "Subscribers gained", ran into
      // the heading's text. The heading's text and the button's box must not meet, nothing may run
      // past the window, the row stays the button's 44px, and the placeholder holds the charts
      // card at the height it lands at, for the subscribers gained chart and for engaged views.
      await walk(
        "state: at 320 wide the Chart options button's longest name never runs into a long chart heading (stillstats#572)",
        () =>
          withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              const problems: string[] = []
              await send('Emulation.setDeviceMetricsOverride', {
                width: 320,
                height: 568,
                deviceScaleFactor: 2,
                mobile: true,
              })
              for (const [card, heading] of [
                ['subscribersGained', 'Subscribers gained'],
                ['engagedViews', 'Engaged views and views'],
              ] as const) {
                const path = `/app/?window=last365&card=${card}&group=quarter&chart=aggregate`
                const where = `${heading} under Quarter and Running total at 320x568:`
                await chartsLanding(where, [heading], problems, { path })
                await landed()
                await evaluate('document.fonts.ready.then(() => true)')
                const read = (await evaluate(`(() => {
                  const card = [...document.querySelectorAll(${JSON.stringify(summaryCharts)})].find((each) => !each.closest('.placeholders'))
                  const row = card?.querySelector('.metric-chart-heading')
                  const h2 = row?.querySelector('h2')
                  const button = row?.querySelector('button.options-sheet-button')
                  if (!row || !h2 || !button) return null
                  const range = document.createRange()
                  range.selectNodeContents(h2)
                  const words = [...range.getClientRects()].map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }))
                  const b = button.getBoundingClientRect()
                  const box = { left: b.left, right: b.right, top: b.top, bottom: b.bottom }
                  const label = document.createRange()
                  label.selectNodeContents(button)
                  const labelBoxes = [...label.getClientRects()].map((r) => ({ left: r.left, right: r.right }))
                  return {
                    name: button.getAttribute('aria-label'),
                    words,
                    button: box,
                    labelInside: labelBoxes.every((r) => r.left >= box.left - 0.5 && r.right <= box.right + 0.5),
                    icon: (() => { const r = button.querySelector('svg').getBoundingClientRect(); return { width: r.width, height: r.height } })(),
                    rowHeight: row.getBoundingClientRect().height,
                    overflow: document.documentElement.scrollWidth > innerWidth + 1,
                  }
                })()`)) as {
                  name: string | null
                  words: Box[]
                  button: Box
                  labelInside: boolean
                  icon: { width: number; height: number }
                  rowHeight: number
                  overflow: boolean
                } | null
                if (!read) {
                  problems.push(`${where} no heading row with its button`)
                  continue
                }
                if (read.name !== 'Chart options, Quarterly · Running total') {
                  problems.push(`${where} the button is named ${JSON.stringify(read.name)}`)
                }
                const meets = read.words.some(
                  (word) =>
                    word.right > read.button.left + 0.5 &&
                    word.left < read.button.right - 0.5 &&
                    word.bottom > read.button.top + 0.5 &&
                    word.top < read.button.bottom - 0.5,
                )
                // Adversarial pass 1, finding 2: the icon keeps its 16px square under the width cap.
                const squashed =
                  Math.abs(read.icon.width - 16) > 0.5 || Math.abs(read.icon.height - 16) > 0.5
                if (
                  meets ||
                  squashed ||
                  !read.labelInside ||
                  read.overflow ||
                  Math.abs(read.rowHeight - 44) > 0.5
                ) {
                  problems.push(`${where} the heading row reads ${JSON.stringify(read)}`)
                }
              }
              if (problems.length > 0) throw new Error(problems.join('; '))
            }),
          ),
      )

      await walk(
        'state: from 40rem up and with release_phone_controls off, the charts card keeps its toggles and toolbar (stillstats#572)',
        async () => {
          const problems: string[] = []
          const year = '/app/?window=custom&from=2025-01-01&to=2025-12-31'
          await withFlags(chartFirstFlags, () =>
            withNoChartChoice(async () => {
              await send('Emulation.setDeviceMetricsOverride', { ...narrow, mobile: true })
              await goTo({ path: year, page: false })
              await landed()
              await optionsButtonIn(
                summaryCharts,
                'Before the parity checks, at 375x812 with the flag on',
              )
            }),
          )
          for (const [flagName, flags, sizes] of [
            [
              'on',
              chartFirstFlags,
              [
                ['1440x900', wideAt(1440), false],
                ['720x450', { width: 720, height: 450, deviceScaleFactor: 1.5 }, false],
              ],
            ],
            ['off', chartFirstOffFlags, [['375x812', narrow, true]]],
          ] as const) {
            await withFlags(flags, () =>
              withNoChartChoice(async () => {
                for (const [label, metrics, mobile] of sizes) {
                  await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile })
                  await goTo({ path: year, page: false })
                  await landed()
                  const read = (await evaluate(`(() => {
                    const card = [...document.querySelectorAll(${JSON.stringify(summaryCharts)})].find((each) => !each.closest('.placeholders'))
                    return {
                      toggles: card?.querySelector('.chart-toggles') !== null,
                      toolbar: card?.querySelector('.metric-charts-toolbar') !== null,
                      button: [...(card?.querySelectorAll('button') ?? [])].some((each) => (each.getAttribute('aria-label') ?? '').startsWith('Chart options, ')),
                    }
                  })()`)) as { toggles: boolean; toolbar: boolean; button: boolean }
                  if (!read.toggles || !read.toolbar || read.button) {
                    problems.push(
                      `At ${label} with the flag ${flagName} the charts card reads ${JSON.stringify(read)}`,
                    )
                  }
                }
              }),
            )
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        },
      )
    }
  }

  /** The open toggletip named `name`: a dialog of its button's name. */
  const toggletipOf = (name: string) =>
    `document.querySelector('[role="dialog"][aria-label="${name}"]')`

  /**
   * Fails, naming `what`, unless the toggletip named `name` opens within about three seconds,
   * inside the window, its first paragraph a text `isFirstNote` takes.
   */
  async function toggletipOpened(
    name: string,
    what: string,
    isFirstNote: (text: string) => boolean,
  ): Promise<void> {
    const popup = toggletipOf(name)
    await waitFor(`${popup} !== null`, `${what} opened no toggletip`, 30)
    const read = (await evaluate(`(() => {
      const box = ${popup}.getBoundingClientRect()
      return {
        text: ${popup}.querySelector('p')?.textContent ?? null,
        inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
        window: { width: innerWidth, height: innerHeight },
      }
    })()`)) as { text: string | null; inside: boolean }
    if (read.text === null || !isFirstNote(read.text)) {
      throw new Error(`${what} opened on ${JSON.stringify(read.text)} first`)
    }
    if (!read.inside) {
      throw new Error(`${what} opened a toggletip outside the window: ${JSON.stringify(read)}`)
    }
  }

  /**
   * A real Escape on the open toggletip named `name`: fails, naming `what`, unless it closes with
   * focus back on its button.
   */
  async function toggletipClosedOnEscape(name: string, what: string): Promise<void> {
    await pressKey('Escape', 27)
    await waitFor(`${toggletipOf(name)} === null`, `Escape left ${what} open`, 30)
    const focused = await focusedRoleAndName()
    if (focused !== `button ${name}`) {
      throw new Error(`After Escape on ${what}, focus is on ${focused}`)
    }
  }

  // stillstats#255: at 1440px and at 375px in light mode, in
  // Everything, on the paid sample channel, a real press on the revenue card's "About this revenue"
  // opens its toggletip, a dialog of that name holding the note on the currency first, inside the
  // window; a real Escape closes it with focus back on the button; a real Enter on the focused
  // button opens it again, and Escape closes it, focus back on the button. Then the same on the
  // impressions card's "About the stored history". At 375px the cards choose their chart, so the
  // press also shows the button sits above the label's stretched button.
  for (const [width, metrics] of [
    ['1440px', wideAt(1440)],
    ['375px', narrow],
  ] as const) {
    await walk(`state: a card's toggletip opens and closes at ${width}`, () =>
      withFlags({}, async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        await goTo({ path: '/app/', page: false })
        // Each button's name, and whether its toggletip's first paragraph is the note it holds first.
        const toggletips: [string, (text: string) => boolean][] = [
          [cardNoteNames.revenue, (text) => text === revenueText.currencyNote],
          [cardNoteNames.history, (text) => /impressions and click-through rate/i.test(text)],
        ]
        for (const [name, isFirstNote] of toggletips) {
          const button = await controlOnceShown('button', name)
          await on(button, `function () { this.scrollIntoView({ block: 'center' }) }`)
          await delay(settleMs)
          const at = await centreOf(button)
          await pressAt(at.x, at.y)
          await toggletipOpened(name, `A press on "${name}"`, isFirstNote)
          await toggletipClosedOnEscape(name, `"${name}"'s toggletip`)
          await pressKey('Enter', 13, { text: '\r' })
          await toggletipOpened(name, `Enter on "${name}"`, isFirstNote)
          await toggletipClosedOnEscape(name, `"${name}"'s toggletip`)
        }
      }),
    )
  }

  /**
   * Fails unless, in `table` (its table at `selector`), the heading labelled `label` holds the
   * info button named `name` beside its label, inside the label's lines, making the heading row no
   * taller: the heading's content is as tall as its sort control, and the row as tall as with the
   * button taken out of the layout, as a label may wrap at 375px ("Estimated revenue" does) with or
   * without the button. A real press on the button then opens its toggletip, a dialog of its name
   * whose first paragraph `isNote` takes, inside the window, and leaves the column unsorted; a real
   * Escape closes it with focus back on the button (stillstats#383, stillstats#386).
   */
  async function headingNoteChecked(
    table: string,
    selector: string,
    name: string,
    label: string,
    isNote: (text: string) => boolean,
  ): Promise<void> {
    const buttonAt = `document.querySelector('${selector} thead button[aria-label="${name}"]')`
    await waitFor(`${buttonAt} !== null`, `The ${table} shows no "${name}" button`)
    const { result } = (await send('Runtime.evaluate', { expression: buttonAt })) as {
      result: { objectId?: string }
    }
    const button = result.objectId
    if (!button) throw new Error(`The ${table}'s "${name}" button is gone`)
    const heading = (await on(
      button,
      `function () {
        const cell = this.closest('th')
        const label = cell.querySelector('.sortable-heading')
        const row = cell.parentElement.getBoundingClientRect().height
        this.style.display = 'none'
        const rowWithout = cell.parentElement.getBoundingClientRect().height
        this.style.display = ''
        return {
          text: label?.textContent ?? null,
          sort: cell.getAttribute('aria-sort'),
          content: cell.firstElementChild.getBoundingClientRect().height,
          label: label?.getBoundingClientRect().height ?? null,
          row,
          rowWithout,
        }
      }`,
    )) as {
      text: string | null
      sort: string | null
      content: number
      label: number | null
      row: number
      rowWithout: number
    }
    if (heading.text?.replace(/[↑↓]/g, '') !== label) {
      throw new Error(`The ${table}'s "${name}" heading reads ${JSON.stringify(heading.text)}`)
    }
    if (
      heading.label === null ||
      Math.abs(heading.content - heading.label) > 0.5 ||
      Math.abs(heading.row - heading.rowWithout) > 0.5
    ) {
      throw new Error(
        `The ${table}'s "${label}" heading is taller than its label: ${JSON.stringify(heading)}`,
      )
    }
    // Into view after the measure, as taking the button out of the layout can move the table's
    // sideways scroll.
    await on(button, `function () { this.scrollIntoView({ block: 'center', inline: 'center' }) }`)
    await delay(settleMs)
    const at = await centreOf(button)
    await pressAt(at.x, at.y)
    await toggletipOpened(name, `A press on the ${table}'s "${name}"`, isNote)
    const sort = await evaluate(`${buttonAt}.closest('th').getAttribute('aria-sort')`)
    if (sort !== heading.sort) {
      throw new Error(
        `A press on the ${table}'s "${name}" sorted its column: ${heading.sort} to ${sort}`,
      )
    }
    await toggletipClosedOnEscape(name, `the ${table}'s toggletip`)
  }

  /** The names of the info buttons in the heading rows of the table at `selector`, in order. */
  const headingNotesIn = (selector: string) =>
    evaluate(
      `[...document.querySelectorAll('${selector} thead button[aria-haspopup]')].map((button) => button.getAttribute('aria-label'))`,
    )

  // stillstats#383: at 1440px and at 375px in light mode, in
  // Everything, on the paid sample channel, in the numbers table and then the video list, and then
  // in the numbers table of the newest video's detail screen (stillstats#413), the heading that
  // holds the line on other sources passes `headingNoteChecked` with that line. With the revenue
  // sources shown that is the other sources heading, "Other", with "About other sources"; with
  // them hidden it is the revenue heading, "Estimated revenue" in a numbers table and "Revenue" in
  // the video list, with "About this revenue". No other heading in a numbers table holds a note,
  // and in the video list only the Impressions heading does, on the stored history
  // (stillstats#386).
  const otherSourcesNotePlaces = [
    {
      sources: 'shown',
      name: otherSourcesHeading.note.name,
      labels: {
        'numbers table': otherSourcesHeading.label,
        'video list': otherSourcesHeading.label,
      },
    },
    {
      sources: 'hidden',
      name: cardNoteNames.revenue,
      labels: { 'numbers table': 'Estimated revenue', 'video list': 'Revenue' },
    },
  ] as const
  for (const [width, metrics] of [
    ['1440px', wideAt(1440)],
    ['375px', narrow],
  ] as const) {
    for (const { sources, name, labels } of otherSourcesNotePlaces) {
      await walk(
        `state: the heading's toggletip on other sources, the sources ${sources}, opens and closes at ${width}`,
        () =>
          withFlags({}, async () => {
            const { revenueSources } = (await preferencesCall('GET')) as {
              revenueSources?: boolean
            }
            await preferencesCall('PUT', { revenueSources: sources === 'shown' })
            try {
              await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
              const detailPath = `/app/videos/${encodeURIComponent(newestVideo.id)}`
              let shownPath: string | null = null
              for (const [table, path, kind, selector, historyNoted] of [
                ['numbers table', '/app/', 'numbers table', '.numbers-table table', false],
                ['video list', '/app/', 'video list', '.video-list table', true],
                [
                  "video's numbers table",
                  detailPath,
                  'numbers table',
                  '.numbers-table table',
                  false,
                ],
              ] as const) {
                if (path !== shownPath) {
                  await goTo({ path, page: false })
                  shownPath = path
                }
                await headingNoteChecked(
                  table,
                  selector,
                  name,
                  labels[kind],
                  (text) => text === revenueText.otherSourcesNote,
                )
                // The video list's Impressions heading holds the note on the stored history,
                // which the stillstats#386 step checks.
                const notes = ((await headingNotesIn(selector)) as string[]).filter(
                  (note) => !historyNoted || note !== cardNoteNames.history,
                )
                if (JSON.stringify(notes) !== JSON.stringify([name])) {
                  throw new Error(`The ${table}'s headings hold the notes ${JSON.stringify(notes)}`)
                }
              }
            } finally {
              await preferencesCall('PUT', { revenueSources: revenueSources ?? false })
            }
          }),
      )
    }
  }

  // stillstats#386: at 1440px and at 375px in light mode, in
  // Everything, on the paid sample channel, the video list's Impressions heading passes
  // `headingNoteChecked` with the note on the stored history under "About the stored history", no
  // other heading in the list holds that note, and no line above the list does.
  for (const [width, metrics] of [
    ['1440px', wideAt(1440)],
    ['375px', narrow],
  ] as const) {
    await walk(
      `state: the Impressions heading's toggletip on the stored history opens and closes at ${width}`,
      () =>
        withFlags({}, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: '/app/', page: false })
          const isHistoryNote = (text: string) =>
            text.startsWith('Impressions and click-through rate are stored up to ')
          await headingNoteChecked(
            'video list',
            '.video-list table',
            cardNoteNames.history,
            'Impressions',
            isHistoryNote,
          )
          const notes = (await headingNotesIn('.video-list table')) as string[]
          if (notes.filter((note) => note === cardNoteNames.history).length !== 1) {
            throw new Error(`The video list's headings hold the notes ${JSON.stringify(notes)}`)
          }
          const lines = (await evaluate(
            `[...document.querySelectorAll('.video-list-rows > p')].map(({ textContent }) => textContent)`,
          )) as string[]
          if (lines.some(isHistoryNote)) {
            throw new Error(`A line above the video list holds the note: ${JSON.stringify(lines)}`)
          }
        }),
    )
  }

  // stillstats#384: a popup that opens from the page draws under the sticky controls bar and never
  // over it, and the bar's own popup and the account menu draw over the page. Each check reads
  // Chrome's own hit testing, every 4px where a popup or its button meets the stuck bar.
  const controlsBar = `document.querySelector('.controls-bar')`
  /**
   * Waits for an open popup to be placed again after a scroll: @base-ui/react 1.9.0 places it in
   * a promise after the scroll event, so 100ms, a margin chosen rather than measured, then two
   * frames.
   */
  async function placedAgain(): Promise<void> {
    await delay(100)
    await evaluate(
      'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
    )
  }
  /** Scrolls the page by `by` pixels and waits for the popups to be placed again. */
  async function scrollBy(by: number): Promise<void> {
    await evaluate(`window.scrollTo({ top: window.scrollY + ${by}, behavior: 'instant' })`)
    await placedAgain()
  }
  /** The bar's box, and whether it is stuck at the window's top. */
  const barBox = async () =>
    (await evaluate(`(() => {
      const box = ${controlsBar}.getBoundingClientRect()
      return { top: box.top, bottom: box.bottom, height: box.height, stuck: box.top <= 0.5 }
    })()`)) as { top: number; bottom: number; height: number; stuck: boolean }
  /**
   * Where the element of `objectId`, named `elementName` (a popup's button), or the popup `popup`,
   * a page expression, paints over the stuck bar: one line for each, at the first point found.
   */
  async function paintedOverTheBar(
    objectId: string,
    popup: string,
    where: string,
    elementName = 'its button',
  ): Promise<string[]> {
    return (await on(
      objectId,
      `function (where, elementName) {
        const bar = ${controlsBar}
        const barBox = bar.getBoundingClientRect()
        const found = []
        for (const [name, element] of [[elementName, this], ['the popup', ${popup}]]) {
          if (!element) continue
          const box = element.getBoundingClientRect()
          const left = Math.max(box.left, barBox.left)
          const right = Math.min(box.right, barBox.right)
          const top = Math.max(box.top, barBox.top)
          const bottom = Math.min(box.bottom, barBox.bottom)
          search: for (let x = left + 1; x < right - 1; x += 4) {
            for (let y = top + 1; y < bottom - 1; y += 4) {
              const shown = document.elementFromPoint(x, y)
              if (bar.contains(shown)) continue
              const text = (shown?.textContent ?? '').trim().slice(0, 40)
              found.push(where + ' ' + name + ' paints over the stuck bar at ' + Math.round(x) + ', ' + Math.round(y) + ': ' + String(shown?.tagName).toLowerCase() + ' "' + text + '"')
              break search
            }
          }
        }
        return found
      }`,
      where,
      elementName,
    )) as string[]
  }
  /**
   * How the popup `popup`, a page expression, sits against its button, the element of `objectId`:
   * null when it is closed, and otherwise its top, whether it is below the button, and the gap
   * between them, negative where they overlap.
   */
  async function popupBeside(
    objectId: string,
    popup: string,
  ): Promise<{ top: number; below: boolean; gap: number } | null> {
    return (await on(
      objectId,
      `function () {
        const popup = ${popup}
        if (!popup) return null
        const box = popup.getBoundingClientRect()
        const button = this.getBoundingClientRect()
        const below = box.top >= button.top
        return { top: box.top, below, gap: below ? box.top - button.bottom : button.top - box.bottom }
      }`,
    )) as { top: number; below: boolean; gap: number } | null
  }
  /** The element of `objectId`'s top. */
  const topOf = async (objectId: string) =>
    (await on(objectId, 'function () { return this.getBoundingClientRect().top }')) as number
  const revenueToggletip = `document.querySelector('[role="dialog"][aria-label="${cardNoteNames.revenue}"]')`
  const markerTooltip = `document.querySelector('[data-slot="tooltip-content"]')`
  /**
   * A page popup: its name in a failure, the popup as a page expression, the element its button
   * scrolls with (the revenue card's info button, or the upload marker row), and how it opens and
   * closes, the opening giving its button.
   */
  type PagePopup = {
    what: string
    popup: string
    holder: () => Promise<string>
    open: (where: string) => Promise<string>
    close: (button: string, where: string) => Promise<void>
  }
  const pagePopups: PagePopup[] = [
    {
      what: "the revenue card's toggletip",
      popup: revenueToggletip,
      holder: () => controlOnceShown('button', cardNoteNames.revenue),
      // A real press on the info button.
      open: async (where) => {
        const button = await control('button', cardNoteNames.revenue)
        const at = await centreOf(button)
        await pressAt(at.x, at.y)
        await waitFor(`${revenueToggletip} !== null`, `${where} the press opened no toggletip`, 30)
        return button
      },
      close: async (_button, where) => {
        await pressKey('Escape', 27)
        await waitFor(`${revenueToggletip} === null`, `${where} Escape left it open`, 30)
      },
    },
    {
      what: "the second upload marker's tooltip",
      popup: markerTooltip,
      holder: () => controlOnceShown('group', 'Uploads'),
      // A real Right arrow from the first marker, as the creator-analytics#281 step does.
      open: async (where) => {
        await on(
          await control('group', 'Uploads'),
          `function () { ${uploadMarkersIn}[0].focus({ preventScroll: true }) }`,
        )
        await pressKey('ArrowRight', 39)
        await waitFor(`${markerTooltip} !== null`, `${where} the marker shows no tooltip`, 30)
        const { result } = (await send('Runtime.evaluate', {
          expression: 'document.activeElement',
        })) as { result: { objectId?: string } }
        if (!result.objectId) throw new Error(`${where} no marker is focused`)
        return result.objectId
      },
      close: async (button, where) => {
        await pressKey('Escape', 27)
        await on(button, 'function () { this.blur() }')
        await waitFor(`${markerTooltip} === null`, `${where} the tooltip did not close`, 30)
      },
    },
  ]
  const pageWidths = [
    ['1440px', wideAt(1440)],
    ['375px', narrow],
  ] as const

  // On the paid sample channel, at 1440px and at 375px: each page popup
  // opens with its button in the middle of the window, and the page scrolls until the button's
  // centre sits under the stuck bar. The popup has closed or still sits beside its button, at most
  // 12px from it, its 4px side offset with 8px to spare, a margin chosen rather than measured, and
  // neither paints over the bar. Then the page scrolls until the engaged views plot's middle sits
  // at the stuck bar's bottom, and a real pointer on the plot's lower half shows
  // its hover card, which reaches under the bar and does not paint over it. The card takes no
  // pointer events, so the step gives it them for the hit test alone.
  for (const [width, metrics] of pageWidths) {
    await walk(`state: a page's popups stay under the stuck controls bar at ${width}`, () =>
      withFlags({}, async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        await goTo({ path: '/app/', page: false })
        const failures: string[] = []
        for (const { what, popup, holder, open, close } of pagePopups) {
          const where = `At ${width} ${what}:`
          await on(await holder(), `function () { this.scrollIntoView({ block: 'center' }) }`)
          await placedAgain()
          const button = await open(where)
          const { y } = await centreOf(button)
          await scrollBy(y - (await barBox()).height / 2)
          const bar = await barBox()
          const { y: under } = await centreOf(button)
          if (!(bar.stuck && under > bar.top && under < bar.bottom)) {
            throw new Error(`${where} its button's centre at ${under}px is not under the stuck bar`)
          }
          const beside = await popupBeside(button, popup)
          if (beside && (beside.gap < -1 || beside.gap > 12)) {
            failures.push(`${where} the open popup is ${beside.gap}px from its button`)
          }
          failures.push(...(await paintedOverTheBar(button, popup, where)))
          await close(button, where)
        }
        const where = `At ${width} the engaged views chart's hover card:`
        const { result: plot } = (await send('Runtime.evaluate', {
          expression: `document.querySelector('.cursor-plot')`,
        })) as { result: { objectId?: string } }
        if (!plot.objectId) throw new Error(`${where} the summary shows no chart`)
        await on(plot.objectId, `function () { this.scrollIntoView({ block: 'center' }) }`)
        await placedAgain()
        const plotBox = (await on(
          plot.objectId,
          `function () {
            const box = this.getBoundingClientRect()
            return { left: box.left, top: box.top, width: box.width, height: box.height }
          }`,
        )) as { left: number; top: number; width: number; height: number }
        await scrollBy(plotBox.top + plotBox.height / 2 - (await barBox()).height)
        const bar = await barBox()
        await send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: plotBox.left + plotBox.width / 2,
          y: bar.bottom + plotBox.height / 4,
        })
        const hoverCard = `document.querySelector('.cursor-plot .ts-chart-tooltip')`
        await waitFor(
          `(${hoverCard}?.getBoundingClientRect().height ?? 0) > 0`,
          `${where} the pointer on the plot showed no hover card`,
          30,
        )
        const reach = (await evaluate(
          `${hoverCard}.getBoundingClientRect().top - ${controlsBar}.getBoundingClientRect().bottom`,
        )) as number
        if (!bar.stuck || reach >= 0) {
          throw new Error(
            `${where} it does not reach under the stuck bar: its top is ${reach}px below it`,
          )
        }
        const cardPointerEvents = (value: string) =>
          evaluate(
            `for (const each of [${hoverCard}, ...${hoverCard}.querySelectorAll('*')]) each.style.pointerEvents = '${value}'`,
          )
        await cardPointerEvents('auto')
        failures.push(...(await paintedOverTheBar(plot.objectId, hoverCard, where, 'its plot')))
        await cardPointerEvents('')
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 })
        if (failures.length > 0) throw new Error(failures.join('; '))
      }),
    )
  }

  // At 1440px and at 375px, each page popup opens with its button's top 2px under the stuck bar,
  // and opens below its button, clear of the bar.
  for (const [width, metrics] of pageWidths) {
    await walk(
      `state: a page's popup by the stuck controls bar opens below its button at ${width}`,
      () =>
        withFlags({}, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: '/app/', page: false })
          const failures: string[] = []
          for (const { what, popup, holder, open, close } of pagePopups) {
            const where = `At ${width} ${what}:`
            const held = await holder()
            await on(held, `function () { this.scrollIntoView({ block: 'center' }) }`)
            await placedAgain()
            await scrollBy((await topOf(held)) - (await barBox()).height - 2)
            const bar = await barBox()
            const gap = (await topOf(held)) - bar.bottom
            if (!bar.stuck || gap < 1 || gap > 3) {
              throw new Error(`${where} its button is not just under the stuck bar: ${gap}px`)
            }
            const button = await open(where)
            const beside = await popupBeside(button, popup)
            if (!beside) {
              failures.push(`${where} the popup closed as it opened`)
            } else if (!beside.below || beside.gap < -1 || beside.top < bar.bottom - 0.5) {
              failures.push(
                `${where} the popup did not open below its button, clear of the bar: ${JSON.stringify({ ...beside, barBottom: bar.bottom })}`,
              )
            }
            await close(button, where)
          }
          if (failures.length > 0) throw new Error(failures.join('; '))
        }),
    )
  }

  // stillstats#482: at 1440px and at 375px in
  // light mode, on the paid sample channel: on the last 7 days with Shorts chosen and the net
  // subscribers chart in the address, then on the Audience screen with Shorts chosen, the Cities
  // and the US states headings, each heading passes `sectionNoteChecked`, its toggletip holding the
  // notes that sat under it, in their order. On the Audience screen, where no `.channel-content`
  // holds the page under the bar, the Cities button and its open toggletip, the page scrolled until
  // the button's centre sits under the stuck bar, do not paint over the bar (stillstats#384).
  const everyFormatNote = 'These numbers count every format.'
  const sectionNotes = [
    {
      what: 'the net subscribers chart',
      path: '/app/?window=last7&format=short&card=subscribers',
      section: `[...document.querySelectorAll('section.metric-charts .metric-chart')].find((each) => each.closest('.placeholders') === null && each.querySelector('h2')?.textContent === 'Net subscribers')`,
      texts: [everyFormatNote],
    },
    {
      what: 'the Cities section',
      path: '/app/audience?format=short',
      section: `[...document.querySelectorAll('.audience-grid:not([aria-busy]) section')].find((each) => each.querySelector('h2')?.textContent === 'Cities (engaged views)')`,
      texts: [
        "YouTube leaves out cities with few views, so the cities can add up to less than the channel's total.",
        everyFormatNote,
      ],
    },
    {
      what: 'the US states section',
      path: '/app/audience?format=short',
      section: `[...document.querySelectorAll('.audience-grid:not([aria-busy]) section')].find((each) => each.querySelector('h2')?.textContent === 'US states (engaged views)')`,
      texts: [
        'YouTube leaves out states with few views, so the states can add up to less than the United States total.',
        everyFormatNote,
      ],
    },
  ] as const

  /**
   * Fails unless the section `section` (a page expression) shows no note line, and its heading
   * holds the info button "About these numbers" after the h2, inside the heading's lines: the
   * heading row is as tall as with the button taken out of the layout, the h2 takes as many lines
   * as without it, and the button's box sits inside the row. A real press on the button then opens
   * its toggletip inside the window, its paragraphs `texts` in order; a real Escape closes it with
   * focus back on the button; a real Enter opens it again and Escape closes it. Gives the button.
   */
  async function sectionNoteChecked(
    what: string,
    section: string,
    texts: readonly string[],
  ): Promise<string> {
    const buttonAt = `(${section})?.querySelector('button[aria-label="${sectionNoteName}"]')`
    await waitFor(`(${buttonAt} ?? null) !== null`, `${what} shows no "${sectionNoteName}" button`)
    const { result } = (await send('Runtime.evaluate', { expression: buttonAt })) as {
      result: { objectId?: string }
    }
    const button = result.objectId
    if (!button) throw new Error(`${what}'s "${sectionNoteName}" button is gone`)
    const heading = (await on(
      button,
      `function () {
        const row = this.parentElement
        const h2 = row.querySelector(':scope > h2')
        const lineHeight = parseFloat(getComputedStyle(h2).lineHeight)
        const box = row.getBoundingClientRect()
        const own = this.getBoundingClientRect()
        const read = {
          row: box.height,
          lines: Math.round(h2.getBoundingClientRect().height / lineHeight),
          inside: own.top >= box.top - 4 && own.bottom <= box.bottom + 4,
          notes: row.closest('section, .metric-chart').querySelectorAll('.note').length,
        }
        this.style.display = 'none'
        read.rowWithout = row.getBoundingClientRect().height
        read.linesWithout = Math.round(h2.getBoundingClientRect().height / lineHeight)
        this.style.display = ''
        return read
      }`,
    )) as {
      row: number
      rowWithout: number
      lines: number
      linesWithout: number
      inside: boolean
      notes: number
    }
    if (
      Math.abs(heading.row - heading.rowWithout) > 0.5 ||
      heading.lines !== heading.linesWithout ||
      !heading.inside
    ) {
      throw new Error(`${what}'s heading row is taller with its button: ${JSON.stringify(heading)}`)
    }
    if (heading.notes !== 0) throw new Error(`${what} shows ${heading.notes} note lines`)
    await on(button, `function () { this.scrollIntoView({ block: 'center' }) }`)
    await delay(settleMs)
    const isFirst = (text: string) => text === texts[0]
    const allTexts = async () =>
      (await evaluate(
        `[...${toggletipOf(sectionNoteName)}.querySelectorAll('p')].map(({ textContent }) => textContent)`,
      )) as string[]
    const at = await centreOf(button)
    await pressAt(at.x, at.y)
    await toggletipOpened(sectionNoteName, `A press on ${what}'s "${sectionNoteName}"`, isFirst)
    const shown = await allTexts()
    if (JSON.stringify(shown) !== JSON.stringify(texts)) {
      throw new Error(`${what}'s toggletip holds ${JSON.stringify(shown)}`)
    }
    await toggletipClosedOnEscape(sectionNoteName, `${what}'s toggletip`)
    await pressKey('Enter', 13, { text: '\r' })
    await toggletipOpened(sectionNoteName, `Enter on ${what}'s "${sectionNoteName}"`, isFirst)
    await toggletipClosedOnEscape(sectionNoteName, `${what}'s toggletip`)
    return button
  }

  for (const [width, metrics] of pageWidths) {
    await walk(
      `state: the net subscribers, Cities and US states headings' toggletips open and close at ${width}`,
      () =>
        withFlags({}, async () => {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          let shownPath: string | null = null
          for (const { what, path, section, texts } of sectionNotes) {
            if (path !== shownPath) {
              await goTo({ path, page: false })
              shownPath = path
            }
            const button = await sectionNoteChecked(`At ${width} ${what}`, section, texts)
            if (what !== 'the Cities section') continue
            const where = `At ${width} ${what}'s toggletip:`
            const at = await centreOf(button)
            await pressAt(at.x, at.y)
            await toggletipOpened(sectionNoteName, `${where} a press`, (text) => text === texts[0])
            const { y } = await centreOf(button)
            await scrollBy(y - (await barBox()).height / 2)
            const bar = await barBox()
            const { y: under } = await centreOf(button)
            if (!(bar.stuck && under > bar.top && under < bar.bottom)) {
              throw new Error(
                `${where} its button's centre at ${under}px is not under the stuck bar`,
              )
            }
            const painted = await paintedOverTheBar(button, toggletipOf(sectionNoteName), where)
            await pressKey('Escape', 27)
            if (painted.length > 0) throw new Error(painted.join('; '))
          }
        }),
    )
  }

  // stillstats#593: below 40rem with `release_phone_controls` on, at 375px and 320px, the video
  // list's Sort by row merges its column notes into one "About these numbers" toggletip button
  // holding every note's text in column order (stored history then revenue when both are present,
  // and one paragraph when only one note applies), with Escape, Enter and focus matching the other
  // "About these numbers" toggletips.
  await walk(
    'state: phone video list Sort by merges column notes into one About these numbers toggletip at 375 and 320 (stillstats#593)',
    () =>
      withFlags({ release_phone_controls: true }, async () => {
        const phone320 = { width: 320, height: 568, deviceScaleFactor: 2 }
        const isHistoryNote = (text: string) =>
          text.startsWith('Impressions and click-through rate are stored up to ')
        const buttonAt = `document.querySelector('.video-list-phone-toolbar button[aria-label="${sectionNoteName}"]')`
        const saved = (await preferencesCall('GET')) as Record<string, unknown>
        await send('Emulation.setFocusEmulationEnabled', { enabled: true })
        try {
          for (const [label, metrics] of [
            ['375x812', narrow],
            ['320x568', phone320],
          ] as const) {
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: true })
            await preferencesCall('DELETE')
            if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
            await goTo({ path: '/app/?window=last28', page: false })
            await waitFor(
              `document.querySelectorAll('.video-list-phone-row').length > 0 && (${buttonAt}) !== null`,
              `At ${label}: phone list "${sectionNoteName}" button did not render`,
            )

            const toolbar = (await evaluate(`(() => {
              const buttons = [...document.querySelectorAll('.video-list-rows button[aria-haspopup]')]
              const own = (${buttonAt})?.getBoundingClientRect()
              return {
                names: buttons.map((b) => b.getAttribute('aria-label')),
                overflow: document.documentElement.scrollWidth > innerWidth + 1,
                inside: Boolean(own && own.left >= 0 && own.right <= innerWidth),
              }
            })()`)) as { names: (string | null)[]; overflow: boolean; inside: boolean }
            if (
              JSON.stringify(toolbar.names) !== JSON.stringify([sectionNoteName]) ||
              toolbar.overflow ||
              !toolbar.inside
            ) {
              throw new Error(
                `At ${label}: expected one "${sectionNoteName}" button inside viewport, got ${JSON.stringify(toolbar)}`,
              )
            }

            const { result } = (await send('Runtime.evaluate', { expression: buttonAt })) as {
              result: { objectId?: string }
            }
            const button = result.objectId
            if (!button) throw new Error(`At ${label}: "${sectionNoteName}" button missing`)
            await on(button, `function () { this.scrollIntoView({ block: 'center' }) }`)
            await delay(settleMs)
            const at = await centreOf(button)
            await pressAt(at.x, at.y)
            await toggletipOpened(
              sectionNoteName,
              `At ${label} a press on the phone list's "${sectionNoteName}"`,
              isHistoryNote,
            )
            const bothTexts = (await evaluate(
              `[...${toggletipOf(sectionNoteName)}.querySelectorAll('p')].map(({ textContent }) => textContent)`,
            )) as string[]
            if (
              bothTexts.length !== 2 ||
              !isHistoryNote(bothTexts[0] ?? '') ||
              bothTexts[1] !== revenueText.otherSourcesNote
            ) {
              throw new Error(
                `At ${label}: merged toggletip held ${JSON.stringify(bothTexts)} instead of [history, otherSources]`,
              )
            }
            await toggletipClosedOnEscape(sectionNoteName, `At ${label} phone list toggletip`)
            await pressKey('Enter', 13, { text: '\r' })
            await toggletipOpened(
              sectionNoteName,
              `At ${label} Enter on the phone list's "${sectionNoteName}"`,
              isHistoryNote,
            )
            await toggletipClosedOnEscape(sectionNoteName, `At ${label} phone list toggletip`)

            // With Revenue column hidden, only the stored history note applies: one button, one paragraph.
            await preferencesCall('PUT', { ...saved, revenueColumn: false })
            await goTo({ path: '/app/?window=last28', page: false })
            await waitFor(
              `document.querySelectorAll('.video-list-phone-row').length > 0 && (${buttonAt}) !== null`,
              `At ${label} (history only): "${sectionNoteName}" button did not render`,
            )
            const oneNames = (await evaluate(
              `[...document.querySelectorAll('.video-list-rows button[aria-haspopup]')].map((b) => b.getAttribute('aria-label'))`,
            )) as (string | null)[]
            if (JSON.stringify(oneNames) !== JSON.stringify([sectionNoteName])) {
              throw new Error(
                `At ${label} (history only): expected one "${sectionNoteName}" button, got ${JSON.stringify(oneNames)}`,
              )
            }
            const { result: oneResult } = (await send('Runtime.evaluate', {
              expression: buttonAt,
            })) as { result: { objectId?: string } }
            const oneButton = oneResult.objectId
            if (!oneButton)
              throw new Error(`At ${label} (history only): "${sectionNoteName}" button missing`)
            await on(oneButton, `function () { this.scrollIntoView({ block: 'center' }) }`)
            await delay(settleMs)
            const oneAt = await centreOf(oneButton)
            await pressAt(oneAt.x, oneAt.y)
            await toggletipOpened(
              sectionNoteName,
              `At ${label} (history only) a press on "${sectionNoteName}"`,
              isHistoryNote,
            )
            const singleTexts = (await evaluate(
              `[...${toggletipOf(sectionNoteName)}.querySelectorAll('p')].map(({ textContent }) => textContent)`,
            )) as string[]
            if (singleTexts.length !== 1 || !isHistoryNote(singleTexts[0] ?? '')) {
              throw new Error(
                `At ${label} (history only): toggletip held ${JSON.stringify(singleTexts)}`,
              )
            }
            await toggletipClosedOnEscape(
              sectionNoteName,
              `At ${label} (history only) phone list toggletip`,
            )
          }

          await send('Emulation.setDeviceMetricsOverride', { ...phone320, mobile: true })
          await send('Page.setFontSizes', { fontSizes: { standard: 22 } })
          await preferencesCall('DELETE')
          if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
          await goTo({ path: '/app/?window=last28', page: false })
          await waitFor(
            `document.querySelectorAll('.video-list-phone-row').length > 0 && (${buttonAt}) !== null`,
            `At 320x568 with 22px font: phone list "${sectionNoteName}" button did not render`,
          )
          const { result: largeResult } = (await send('Runtime.evaluate', {
            expression: buttonAt,
          })) as { result: { objectId?: string } }
          const largeButton = largeResult.objectId
          if (!largeButton)
            throw new Error(`At 320x568 with 22px font: "${sectionNoteName}" button missing`)
          await on(largeButton, `function () { this.scrollIntoView({ block: 'center' }) }`)
          await delay(settleMs)
          const largeAt = await centreOf(largeButton)
          await pressAt(largeAt.x, largeAt.y)
          await toggletipOpened(
            sectionNoteName,
            `At 320x568 with 22px font a press on "${sectionNoteName}"`,
            isHistoryNote,
          )
          const scrolled = (await evaluate(`(() => {
            const popup = ${toggletipOf(sectionNoteName)}
            const scrollBefore = window.scrollY
            const scrollable = popup.scrollHeight > popup.clientHeight
            popup.scrollTop = popup.scrollHeight
            const box = popup.getBoundingClientRect()
            const range = document.createRange()
            range.selectNodeContents(popup.lastElementChild)
            const line = [...range.getClientRects()].at(-1)
            return {
              scrollable,
              pageMoved: Math.abs(window.scrollY - scrollBefore) > 0.5,
              box: { top: box.top, bottom: box.bottom },
              lastLine: line ? { top: line.top, bottom: line.bottom } : null,
              height: innerHeight,
            }
          })()`)) as {
            scrollable: boolean
            pageMoved: boolean
            box: { top: number; bottom: number }
            lastLine: { top: number; bottom: number } | null
            height: number
          }
          if (
            !scrolled.scrollable ||
            scrolled.pageMoved ||
            scrolled.box.top < 0 ||
            scrolled.box.bottom > scrolled.height + 0.5 ||
            !scrolled.lastLine ||
            scrolled.lastLine.top < scrolled.box.top - 0.5 ||
            scrolled.lastLine.bottom > scrolled.box.bottom + 0.5 ||
            scrolled.lastLine.bottom > scrolled.height + 0.5
          ) {
            throw new Error(
              `At 320x568 with 22px font: popup did not bound and scroll to final line: ${JSON.stringify(scrolled)}`,
            )
          }
          await toggletipClosedOnEscape(
            sectionNoteName,
            `At 320x568 with 22px font phone list toggletip`,
          )
        } finally {
          await send('Page.setFontSizes', { fontSizes: { standard: 16 } })
          await send('Emulation.setFocusEmulationEnabled', { enabled: false })
          await preferencesCall('DELETE')
          if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
          await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
        }
      }),
  )

  // At 1280px and 375px, on the list's route scrolled by 400px, so the summary sits under the stuck
  // bar: the custom range's Popover, opened from the date range select in the bar, is the topmost
  // element every 8px across its box, where it meets the bar too. At 375px, first, with the page at
  // its top, the account menu, opened by a real press on the header's avatar, is the same where it
  // reaches down over the whole bar; the sidebar's account menu at 1280px opens beside the account
  // row, far from the bar. The filters in the bar are native selects, whose picker the browser
  // draws outside the page, where no z-index reaches, and headless Chrome draws none to check
  // (`pick`).
  for (const [width, metrics] of [
    ['1280px', viewport],
    ['375px', narrow],
  ] as const) {
    await walk(
      `state: the bar's popup ${metrics === narrow ? 'and the account menu open' : 'opens'} over the page at ${width}`,
      async () => {
        try {
          await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
          await goTo({ path: '/app/', page: false })
          /** Where something else paints over the popup `popup`, a page expression, as one line. */
          const coveredAt = async (popup: string) =>
            (await evaluate(`(() => {
            const popup = ${popup}
            const box = popup.getBoundingClientRect()
            // 16px in from the sides, clear of the rounded corners, and 2px from the top and the
            // bottom, so the band where the Popover meets the bar is read.
            for (let x = box.left + 16; x < box.right - 16; x += 8) {
              for (let y = box.top + 2; y < box.bottom - 2; y += 8) {
                const shown = document.elementFromPoint(x, y)
                if (popup.contains(shown)) continue
                return Math.round(x) + ', ' + Math.round(y) + ' shows ' + String(shown?.tagName).toLowerCase() + ' "' + (shown?.textContent ?? '').trim().slice(0, 40) + '"'
              }
            }
            return null
          })()`)) as string | null
          const failures: string[] = []
          if (metrics === narrow) {
            const { x, y } = await centreOf(await control('button', settingsName))
            await pressAt(x, y)
            await waitFor(menuOpen, `At ${width} the account menu did not open`, 30)
            const menu = await coveredAt(`document.querySelector('[role="menu"]')`)
            if (menu !== null) failures.push(`At ${width} the account menu at ${menu}`)
            await pressKey('Escape', 27)
            await waitFor(menuClosed, `At ${width} the account menu did not close on Escape`, 30)
          }
          await scrollBy(400)
          if (!(await barBox()).stuck) throw new Error(`At ${width} the bar is not stuck`)
          const trigger = await control('button', 'Date range, Last 28 days')
          const { x: tx, y: ty } = await centreOf(trigger)
          await pressAt(tx, ty)
          await waitFor(`!!${pickerPanel}`, `At ${width} Date range opened no picker`, 30)
          const range = await coveredAt(pickerPanel)
          if (range !== null) failures.push(`At ${width} the date range picker at ${range}`)
          await pressKey('Escape', 27)
          await waitFor(`!${pickerPanel}`, `At ${width} Escape did not close the picker`, 30)
          if (failures.length > 0) throw new Error(failures.join('; '))
        } finally {
          await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
          await goTo({ path: '/app/', page: false })
        }
      },
    )
  }

  // stillstats#384 with stillstats#385: the controls bar's toggletip on how current the numbers
  // are opens from a button in the bar, so it draws over the page as the bar's other popups do. At
  // 1280px and 375px, on the channel screen scrolled by 400px, so the
  // summary sits under the stuck bar, a real press on its button opens the toggletip, and it is the
  // topmost element every 8px across its box, 16px in from its sides and 2px from its top and its
  // bottom, where it meets the bar too.
  for (const [width, metrics] of [
    ['1280px', viewport],
    ['375px', narrow],
  ] as const) {
    await walk(`state: the bar's processed toggletip opens over the page at ${width}`, () =>
      withFlags({}, async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        await goTo({ path: '/app/', page: false })
        const button = await controlOnceShown('button', processedNoteName)
        await scrollBy(400)
        if (!(await barBox()).stuck) throw new Error(`At ${width} the bar is not stuck`)
        const at = await centreOf(button)
        await pressAt(at.x, at.y)
        const popup = `document.querySelector('[role="dialog"][aria-label="${processedNoteName}"]')`
        await waitFor(`${popup} !== null`, `At ${width} a press opened no toggletip`, 30)
        await placedAgain()
        const covered = (await evaluate(`(() => {
          const popup = ${popup}
          const box = popup.getBoundingClientRect()
          for (let x = box.left + 16; x < box.right - 16; x += 8) {
            for (let y = box.top + 2; y < box.bottom - 2; y += 8) {
              const shown = document.elementFromPoint(x, y)
              if (popup.contains(shown)) continue
              return Math.round(x) + ', ' + Math.round(y) + ' shows ' + String(shown?.tagName).toLowerCase() + ' "' + (shown?.textContent ?? '').trim().slice(0, 40) + '"'
            }
          }
          return null
        })()`)) as string | null
        if (covered !== null) {
          throw new Error(`At ${width} the bar's processed toggletip is covered at ${covered}`)
        }
        await pressKey('Escape', 27)
        await waitFor(`${popup} === null`, `At ${width} Escape did not close the toggletip`, 30)
      }),
    )
  }

  // stillstats#385: at 1440px, 1280px, 768px and 375px in light mode,
  // on the channel screen, whose Change
  // switch shares the date range's row, on a custom range, whose
  // compact range button follows the date range, that range ending on the last processed day so the
  // bar holds the line (stillstats#398), and on a video's detail screen, the controls bar
  // holds the line on how current the numbers are. Each control in the bar ends on the row it ends
  // on with the line taken out of the layout, so the line takes no new row; the line ends on the
  // date range's row, inside the bar, its info button wholly inside the line's box, and its text
  // either wholly inside it or visually hidden, with the line then no wider than the button, so no
  // blank space sits beside it, never cut, and at 1440px shown outside a custom range. A real press
  // on the button opens its toggletip inside the window, holding the note on the day the line
  // names; a real Escape closes it, focus back on the button.
  for (const [width, metrics] of [
    ['1440px', wideAt(1440)],
    ['1280px', wideAt(1280)],
    ['768px', wideAt(768)],
    ['375px', narrow],
  ] as const) {
    for (const [screen, path] of [
      ['the channel screen', '/app/'],
      [
        'a custom range on the channel screen',
        `/app/?window=custom&from=2026-10-07&to=${lastProcessedDay}`,
      ],
      ["a video's detail screen", `/app/videos/${encodeURIComponent(newestVideo.id)}`],
    ] as const) {
      await walk(
        `state: the processed line sits in the controls bar on ${screen} at ${width}`,
        () =>
          withFlags({}, async () => {
            const where = `On ${screen} at ${width},`
            type Box = { top: number; bottom: number; left: number; right: number }
            type Bar = {
              bar: Box
              controls: { text: string; bottom: number }[]
              line: {
                box: Box
                text: Box & { content: string; hidden: boolean }
                button: Box
              } | null
            }
            // Each child of the bar, by its text and its box's bottom, which a row's controls share
            // (app.css), and the line's boxes; with `lineOut`, read with the line taken out of the
            // layout, then put back.
            const barRead = (lineOut: boolean) =>
              evaluate(`(() => {
              const bar = document.querySelector('.controls-bar')
              if (!bar) return null
              const boxOf = (element) => {
                const box = element.getBoundingClientRect()
                return { top: box.top, bottom: box.bottom, left: box.left, right: box.right }
              }
              const line = bar.querySelector('.processed-line')
              const text = line?.querySelector('.processed-line-text')
              const button = line?.querySelector('button')
              if (line && ${lineOut}) line.style.display = 'none'
              const read = {
                bar: boxOf(bar),
                controls: [...bar.children]
                  .map((child) => ({ text: child.textContent.slice(0, 40), bottom: boxOf(child).bottom })),
                line: line && text && button
                  ? { box: boxOf(line), text: { ...boxOf(text), content: text.textContent, hidden: text.classList.contains('visually-hidden') }, button: boxOf(button) }
                  : null,
              }
              if (line) line.style.display = ''
              return read
            })()`) as Promise<Bar | null>
            await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
            await goTo({ path, page: false })
            await waitFor(
              `document.querySelector('.controls-bar .processed-line') !== null`,
              `${where} the bar never held the line`,
            )
            const withLine = await barRead(false)
            const without = await barRead(true)
            const line = withLine?.line
            if (!withLine || !without || !line) throw new Error(`${where} the bar holds no line`)
            const problems: string[] = []
            const near = (a: number, b: number) => Math.abs(a - b) <= 0.5
            const inside = (inner: Box, outer: Box) =>
              inner.top >= outer.top - 0.5 &&
              inner.bottom <= outer.bottom + 0.5 &&
              inner.left >= outer.left - 0.5 &&
              inner.right <= outer.right + 0.5
            const moved = withLine.controls.filter(
              (control, index) =>
                control.text !== without.controls[index]?.text ||
                !near(control.bottom, without.controls[index]?.bottom ?? Number.NaN),
            )
            if (withLine.controls.length !== without.controls.length || moved.length > 0) {
              problems.push(
                `the line moved a control to another row: ${JSON.stringify({ without: without.controls, with: withLine.controls })}`,
              )
            }
            if (!near(line.box.bottom, withLine.controls[0]?.bottom ?? Number.NaN)) {
              problems.push(`the line is not on the date range's row: ${JSON.stringify(withLine)}`)
            }
            if (!inside(line.box, withLine.bar)) {
              problems.push(`the line runs out of the bar: ${JSON.stringify(withLine)}`)
            }
            if (!inside(line.button, line.box)) {
              problems.push(`the info button is cut by the line's box: ${JSON.stringify(line)}`)
            }
            const shown = !line.text.hidden
            if (shown && !inside(line.text, line.box)) {
              problems.push(`the text is cut, neither shown nor hidden: ${JSON.stringify(line)}`)
            }
            const widthOf = ({ left, right }: Box) => right - left
            if (!shown && widthOf(line.box) > widthOf(line.button) + 1) {
              problems.push(
                `the text is hidden, and blank space is left beside the button: ${JSON.stringify(line)}`,
              )
            }
            if (width === '1440px' && !path.includes('window=custom') && !shown) {
              problems.push(`the text dropped with room for it: ${JSON.stringify(line)}`)
            }
            const day = /^Data through (.+)$/.exec(line.text.content)?.[1]
            if (!day) problems.push(`the line reads ${JSON.stringify(line.text.content)}`)
            const button = await controlOnceShown('button', processedNoteName)
            const at = await centreOf(button)
            await pressAt(at.x, at.y)
            const popup = `document.querySelector('[role="dialog"][aria-label="${processedNoteName}"]')`
            await waitFor(`${popup} !== null`, `${where} a press opened no toggletip`, 30)
            const read = (await evaluate(`(() => {
            const box = ${popup}.getBoundingClientRect()
            return {
              texts: [...${popup}.querySelectorAll('p')].map(({ textContent }) => textContent),
              inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
            }
          })()`)) as { texts: string[]; inside: boolean }
            const note = `YouTube has processed data up to ${day}. New numbers usually take two to three days to appear.`
            if (read.texts.join('|') !== note) {
              problems.push(
                `the toggletip holds ${JSON.stringify(read.texts)}, not the note on ${day}`,
              )
            }
            if (!read.inside) problems.push('the toggletip is not inside the window')
            await pressKey('Escape', 27)
            await waitFor(`${popup} === null`, `${where} Escape left the toggletip open`, 30)
            const focused = await focusedRoleAndName()
            if (focused !== `button ${processedNoteName}`) {
              problems.push(`after Escape, focus is on ${focused}`)
            }
            if (problems.length > 0) throw new Error(`${where} ${problems.join('; ')}`)
          }),
      )
    }
  }

  // stillstats#398: at 1440px and 375px, the controls bar holds the line
  // on how current the numbers are only on a range that reaches the last processed day, and its
  // placeholder decides the same from the address and the day the bar holds, so nothing in it moves
  // as the answer lands. On the channel screen and on the newest video's detail screen, from a
  // custom range ending before that day, a pick of the last 28 days, then Back to the custom range;
  // from the channel screen in the last 28 days, the newest video's detail screen opened in the
  // page, whose bar takes the channel's bounds until the video's own answer lands; and from that
  // detail screen opened by its address, a real click on "Back to videos", whose bar takes the
  // bounds the detail screen's answer gave App.
  // With each change's reads held through the Fetch domain, the bar holds the line or not as the
  // range says, its button with it, and each child of the bar, and the line, has the box it has
  // once the reads are let go and the answer lands. The stub answers a video's detail in calendar
  // windows only, so a window after publish on that screen is left to processed-note.test.ts.
  {
    type BarBoxes = {
      line: boolean
      button: boolean
      boxes: { text: string; left: number; top: number; width: number; height: number }[]
    }
    const barBoxes = () =>
      evaluate(`(() => {
        const bar = document.querySelector('.controls-bar')
        if (!bar) return null
        const line = bar.querySelector('.processed-line')
        return {
          line: line !== null,
          button: bar.querySelector('button[aria-label="${processedNoteName}"]') !== null,
          boxes: [...bar.children, ...(line ? [line] : [])].map((child) => {
            const box = child.getBoundingClientRect()
            return { text: child.textContent.slice(0, 40), left: box.left, top: box.top, width: box.width, height: box.height }
          }),
        }
      })()`) as Promise<BarBoxes | null>
    const offBetween = (held: BarBoxes, landed: BarBoxes) => {
      if (held.line !== landed.line || held.boxes.length !== landed.boxes.length) return true
      return held.boxes.some((box, index) => {
        const other = landed.boxes[index]
        return (
          !other ||
          (['left', 'top', 'width', 'height'] as const).some(
            (key) => Math.abs(box[key] - other[key]) > 0.5,
          )
        )
      })
    }
    const detailPath = `/app/videos/${encodeURIComponent(newestVideo.id)}`
    const opened = `opening the newest video's detail screen`
    const backToVideos = 'a click on "Back to videos"'
    const picks = [
      ['a pick of the last 28 days', 'last28', true],
      ['Back to the custom range', null, false],
    ] as const
    for (const [width, metrics] of [
      ['1440px', wideAt(1440)],
      ['375px', narrow],
    ] as const) {
      for (const [screen, path, changes] of [
        ['the channel screen', '/app/?window=custom&from=2026-09-01&to=2026-09-07', picks],
        [
          "a video's detail screen",
          `${detailPath}?window=custom&from=${newestVideo.publishDay}&to=${addDays(lastProcessedDay, -1)}`,
          picks,
        ],
        [
          'the channel screen, then a video',
          '/app/?window=last28',
          [[opened, `${detailPath}?window=last28`, true]],
        ],
        [
          "a video's detail screen opened by its address, then the list",
          `${detailPath}?window=last28`,
          [[backToVideos, null, true]],
        ],
      ] as const) {
        await walk(
          `state: the processed line shows on a range that reaches the last processed day, held and landed, on ${screen} at ${width}`,
          () =>
            withFlags({}, async () => {
              const where = `On ${screen} at ${width},`
              await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
              await goTo({ path, page: false })
              await waitFor(
                `document.querySelector('[aria-busy="true"]') === null`,
                `${where} the screen never landed`,
              )
              const problems: string[] = []
              for (const [change, window, holds] of changes) {
                heldSummaryReads.length = 0
                await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*' }] })
                try {
                  if (change === opened) {
                    await evaluate(
                      `history.pushState(null, '', ${JSON.stringify(window)}); dispatchEvent(new PopStateEvent('popstate'))`,
                    )
                  } else if (change === backToVideos) {
                    await click(await control('link', 'Back to videos'))
                  } else if (window === null) await evaluate('history.back()')
                  else {
                    await evaluate(`${pickerField}.click()`)
                    await waitFor(
                      `!!${pickerPanel}`,
                      `${where} after ${change}, picker did not open`,
                    )
                    await evaluate(`(() => {
                      const rows = [...${pickerPanel}.querySelectorAll('[data-slot="picker-recent"] button')]
                      const row = rows.find((b) => b.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() === 'Last 28 days')
                      if (!row) throw new Error('No Last 28 days row in picker')
                      row.click()
                    })()`)
                  }
                  await awaitHeld(heldSummaryReads, `${where} after ${change}, no read was held`)
                  await placedAgain()
                  const held = await barBoxes()
                  await send('Fetch.disable')
                  await waitFor(
                    `document.querySelector('[aria-busy="true"]') === null`,
                    `${where} after ${change}, the screen never landed`,
                  )
                  await placedAgain()
                  const landed = await barBoxes()
                  if (!held || !landed) throw new Error(`${where} after ${change}, no bar shows`)
                  for (const [state, read] of [
                    ['held', held],
                    ['landed', landed],
                  ] as const) {
                    if (read.line !== holds || read.button !== holds) {
                      problems.push(
                        `after ${change}, ${state}, the bar holds ${read.line ? 'the' : 'no'} line and ${read.button ? 'its' : 'no'} button`,
                      )
                    }
                  }
                  if (offBetween(held, landed)) {
                    problems.push(
                      `after ${change}, the bar moved as the answer landed: ${JSON.stringify({ held, landed })}`,
                    )
                  }
                } finally {
                  await send('Fetch.disable')
                }
              }
              if (problems.length > 0) throw new Error(`${where} ${problems.join('; ')}`)
            }),
        )
      }
    }
  }

  // stillstats#256, which settles stillstats#166: the summary's two gaps, at 1440px and at 375px in
  // light mode, on the paid sample channel, in Everything, in Everything with the numbers table
  // before the charts, and in Everything with the charts 8 wide beside "Get more views". Each
  // visible child of the landed grid starts a gap below the largest bottom among the children that
  // end above it, whichever they are, so the reading holds in any order: 1.5rem for the charts and
  // the numbers table, which start a section, and 1rem for every other child. At 1440px the
  // children of one grid row share a top, so a card beside a section's start starts 1.5rem down
  // with it, and two children side by side are 1rem apart. "Get more views" is as tall beside the
  // charts as on a row of its own (stillstats#164). Without revenue consent, the charts and the
  // numbers table between the revenue card and "Get more views" draw nothing, and leave no blank row
  // between those two (stillstats#163).
  {
    type GridChildBox = {
      type: string | null
      row: string
      top: number
      bottom: number
      left: number
      right: number
    }
    const sectionStarts = ['charts', 'numbersTable']
    const everythingSwapped = (() => {
      const { from: _from, ...layout } = appliedCopyOf('everything')
      const cards = [...layout.cards]
      const charts = cards.findIndex(({ type }) => type === 'charts')
      const table = cards.findIndex(({ type }) => type === 'numbersTable')
      ;[cards[charts], cards[table]] = [cards[table], cards[charts]] as [LayoutCard, LayoutCard]
      return { ...layout, cards }
    })()
    const everythingNarrowCharts = (() => {
      const { from: _from, ...layout } = appliedCopyOf('everything')
      return {
        ...layout,
        cards: layout.cards.map((card) => (card.type === 'charts' ? { ...card, width: 8 } : card)),
      }
    })()
    const revenueThenGetMoreViews = (() => {
      const { from: _from, ...layout } = appliedCopyOf('revenue_only')
      const cards: LayoutCard[] = [
        { type: 'revenue', width: 4 },
        { type: 'charts', width: 12 },
        { type: 'numbersTable', width: 12 },
        { type: 'getMoreViews', width: 4 },
      ]
      return { ...layout, cards }
    })()
    /**
     * How the landed summary grid's gaps break the rule, as one line each. With `types`, the grid
     * shows cards of those types alone, and no section's start or pair of cards to measure.
     */
    async function summaryGapProblems(phone: boolean, types?: string[]): Promise<string[]> {
      const children = (await evaluate(`(() => {
        const grid = [...document.querySelectorAll('.summary-grid')].find((each) => each.closest('.placeholders') === null)
        if (!grid) return null
        return [...grid.children]
          .map((child) => ({ type: child.dataset.cardType ?? null, row: child.style.getPropertyValue('--card-row'), box: child.getBoundingClientRect() }))
          .filter(({ box }) => box.height > 0)
          .map(({ type, row, box }) => ({ type, row, top: box.top, bottom: box.bottom, left: box.left, right: box.right }))
      })()`)) as GridChildBox[] | null
      if (!children) return ['no landed summary grid shows']
      const problems: string[] = []
      const measured = new Set<string>()
      let besides = 0
      for (const child of children) {
        const name = child.type ?? 'the notes'
        const above = children
          .filter((other) => other.bottom <= child.top + 0.5)
          .map(({ bottom }) => bottom)
        if (above.length > 0) {
          measured.add(name)
          const gap = child.top - Math.max(...above)
          // On a phone each child is a row of its own; from 40rem a row's children start together.
          const rowMates = phone ? [child] : children.filter((other) => other.row === child.row)
          const startsSection = rowMates.some((each) => sectionStarts.includes(each.type ?? ''))
          const expected = startsSection ? 24 : 16
          if (Math.abs(gap - expected) > 0.5) {
            problems.push(`${name} starts ${px(gap)} below what precedes it, not ${expected}px`)
          }
        }
        const before = children
          .filter((other) => Math.abs(other.top - child.top) < 0.5 && other.right <= child.left)
          .map(({ right }) => right)
        if (before.length > 0) {
          besides += 1
          const gap = child.left - Math.max(...before)
          if (Math.abs(gap - 16) > 0.5) {
            problems.push(`${name} is ${px(gap)} beside the card before it, not 16px`)
          }
        }
      }
      if (!phone) {
        for (const child of children) {
          const first = children.find((other) => other.row === child.row)
          if (first && first !== child && Math.abs(first.top - child.top) > 0.5) {
            problems.push(
              `${child.type ?? 'the notes'} starts ${px(child.top - first.top)} below ${first.type ?? 'the notes'} in its row`,
            )
          }
        }
      }
      if (types) {
        const shown = children.map(({ type }) => type)
        if (JSON.stringify(shown) !== JSON.stringify(types)) {
          problems.push(`the cards on view are ${JSON.stringify(shown)}`)
        }
        return problems
      }
      for (const type of sectionStarts) {
        if (!measured.has(type)) problems.push(`nothing precedes ${type} to measure it against`)
      }
      if (!phone && besides === 0) problems.push('no two cards sit side by side')
      return problems
    }
    for (const [width, metrics] of [
      ['1440px', wideAt(1440)],
      ['375px', narrow],
    ] as const) {
      const check = async () => {
        await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
        const saved = (await preferencesCall('GET')) as object
        const settledGaps = async (name: string, types?: string[]) => {
          await goTo({ path: '/app/', page: false })
          let problems = await summaryGapProblems(width === '375px', types)
          for (let attempt = 0; attempt < 30 && problems.length > 0; attempt++) {
            await delay(100)
            problems = await summaryGapProblems(width === '375px', types)
          }
          if (problems.length > 0) throw new Error(`In ${name}: ${problems.join('; ')}`)
        }
        try {
          // "Get more views" on a row of its own, in the first layout.
          let ownHeight: number | null = null
          for (const [name, layout] of [
            ['Everything', null],
            ['the numbers table before the charts', everythingSwapped],
            ['the charts beside "Get more views"', everythingNarrowCharts],
          ] as const) {
            if (layout) await preferencesCall('PUT', { layout })
            await settledGaps(name)
            const height = (await evaluate(
              `document.querySelector('.summary-grid .short-card').getBoundingClientRect().height`,
            )) as number
            ownHeight ??= height
            if (Math.abs(height - ownHeight) > 0.5) {
              throw new Error(
                `In ${name} "Get more views" is ${px(height)} tall, not ${px(ownHeight)} as on its own row`,
              )
            }
          }
          stub.setRevenueConsented(false)
          await preferencesCall('PUT', { layout: revenueThenGetMoreViews })
          await settledGaps('a layout whose charts and numbers table draw nothing', [
            'revenue',
            'getMoreViews',
          ])
        } finally {
          stub.setRevenueConsented(true)
          await preferencesCall('DELETE')
          if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
        }
      }
      await walk(`state: the summary's gaps at ${width}`, () => withFlags({}, check))
    }
  }

  // stillstats#130: a real drag in edit mode, at 1280px in light mode. Outside edit mode a drag
  // from the engaged views card to the revenue card moves nothing, saves nothing and finds no drag
  // handle or resize edge on the page. In edit mode, started by real presses on the sidebar's
  // "Layout" and "Edit layout", a drag of the engaged views card's handle to the revenue card puts
  // it in the revenue card's place, the order two right arrow presses make, with focus on it and its
  // place said; after a real press on "Done" the stub saves that order and the summary draws it. A
  // drag of its edge, at 1280px and again at 1920px, where a column is wider, snaps its width to
  // whole columns: 2.4 columns to the right takes it from 4 to 6, 5 to the left stops it at its
  // minimum of 3, and 20 to the right at the full row, each width read against the grid's columns
  // and said, and "Done" saves the full row. The card is found by its role and name, and its handle
  // and its edge by their `data-edit-drag`, as they are hidden from Chrome's accessibility tree. The
  // names are restated from apps/web/src/layout-edit.ts. The stub's preferences go back to the ones
  // read on entry after it, so the steps after it walk Everything.
  {
    const editBar = 'section[aria-label="Editing layout"]'
    const editAnnouncement = `document.querySelector('${editBar} [aria-live="polite"]')?.textContent ?? null`
    type Point = { x: number; y: number }
    type StoredCards = { type: string; width: number }[] | undefined
    const storedCards = async () =>
      ((await preferencesCall('GET')) as { layout?: { cards?: StoredCards } }).layout?.cards
    /**
     * A real drag of the mouse's left button from `from` to `to` in `moves` steps, as a creator's
     * is: Chrome makes the pointer events of each, the left button held (`buttons` 1) through the
     * moves and let go on the release.
     */
    async function mouseDrag(from: Point, to: Point, moves = 10): Promise<void> {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y })
      await send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: from.x,
        y: from.y,
        button: 'left',
        buttons: 1,
        clickCount: 1,
      })
      for (let move = 1; move <= moves; move++) {
        await send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: from.x + ((to.x - from.x) * move) / moves,
          y: from.y + ((to.y - from.y) * move) / moves,
          button: 'left',
          buttons: 1,
        })
      }
      await send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: to.x,
        y: to.y,
        button: 'left',
        buttons: 0,
        clickCount: 1,
      })
      await delay(settleMs)
    }
    /** The centre of the drag part `part` ("move" or "resize") of the card `card`. */
    const dragPartCentreOf = async (card: string, part: 'move' | 'resize') => {
      const centre = (await on(
        card,
        `function () {
          const box = this.querySelector('[data-edit-drag="${part}"]')?.getBoundingClientRect()
          return box && box.width > 0 ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null
        }`,
      )) as Point | null
      if (!centre)
        throw new Error(`The card holds no ${part === 'move' ? 'handle' : 'edge'} on view`)
      return centre
    }
    /** Back to the entry's preferences, on the channel summary in Everything. */
    async function everythingFrom(saved: object, where: string): Promise<void> {
      await preferencesCall('DELETE')
      if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await ready()
      let problems = await gridOrderProblems(everythingCards, false)
      for (let attempt = 0; attempt < 30 && problems.length > 0; attempt++) {
        await delay(100)
        problems = await gridOrderProblems(everythingCards, false)
      }
      if (problems.length > 0)
        throw new Error(`In ${where} before the drag: ${problems.join('; ')}`)
    }
    /**
     * Starts edit mode with real presses on "Layout" and "Edit layout", then waits for the layout
     * dialog's backdrop to unmount. "Edit layout" starts edit mode in the press that closes the
     * dialog, so the edit bar can draw while the backdrop still covers the cards, and a hit test or
     * a real mouse on a card lands on the backdrop until the close completes (stillstats#332).
     */
    async function editModeIn(where: string): Promise<void> {
      await openLayoutDialog(false, where)
      const editAt = await centreOf(await controlOnceShown('button', 'Edit layout'))
      await pressAt(editAt.x, editAt.y)
      await waitFor(
        `!!document.querySelector('${editBar}')`,
        `In ${where} no edit mode started`,
        30,
      )
      await waitFor(
        `!document.querySelector('[data-slot="dialog-overlay"]')`,
        `In ${where} the layout dialog's backdrop stayed on after "Edit layout"`,
        30,
      )
    }
    /** A real press on "Done", then the stub's saved cards once they differ from `before`. */
    async function doneSaving(before: StoredCards, where: string): Promise<StoredCards> {
      const doneAt = await centreOf(await control('button', 'Done'))
      await pressAt(doneAt.x, doneAt.y)
      await waitFor(
        `!document.querySelector('${editBar}')`,
        `In ${where} "Done" left edit mode on`,
        30,
      )
      let cards = await storedCards()
      for (
        let attempt = 0;
        attempt < 30 && JSON.stringify(cards) === JSON.stringify(before);
        attempt++
      ) {
        await delay(100)
        cards = await storedCards()
      }
      return cards
    }
    const saved = (await preferencesCall('GET')) as object
    try {
      // stillstats#255: in edit mode, on the paid sample channel, the
      // revenue, impressions and CTR cards' info buttons and their remove controls share no part of
      // their boxes, and, the card scrolled into view, a press at the centre of each lands on that
      // control. In Everything, at 1440px, and at 900px beside the collapsed sidebar, where edit mode
      // is offered (stillstats#194), its cards 4 columns wide. In edit mode no card chooses its chart
      // at any width (stillstats#411), so each label is plain text. Neither reaches a narrow
      // 3-column card. So in a copy of Everything with those three cards at 3 columns, at 960px and
      // 1024px: the narrowest widths edit mode has beside the open sidebar, where the label and
      // the info button do not fit side by side beside the remove control (stillstats#315). The
      // button leaves the label's line only there: wherever the label's widest word, the gap and
      // the button fit in the head, the button stays on the label's line, as it does outside edit
      // mode, so the card is no taller. Everything at 1024px holds the 4-column CTR card whose
      // whole label does not fit beside the button but whose widest word does (stillstats#315
      // review pass 1 finding 1).
      const threeColumnNotes = ['revenue', 'impressions', 'ctr']
      const threeColumnPlainLabels = ['averageViewPercentage', 'engagedViews', 'subscribersGained']
      const everythingThreeColumnNotes = (() => {
        const { from: _from, ...layout } = appliedCopyOf('everything')
        return {
          ...layout,
          cards: layout.cards.map((card) =>
            threeColumnNotes.includes(card.type) || threeColumnPlainLabels.includes(card.type)
              ? { ...card, width: 3 }
              : card,
          ),
        }
      })()
      /**
       * Fails unless each noted card is `columns` wide, when given, and its info button and remove
       * control are apart, each pressable, and the button is on the label's line wherever the
       * label's widest word fits beside it.
       */
      async function infoAndRemoveApart(where: string, columns: number | null): Promise<void> {
        for (const type of threeColumnNotes) {
          const read = (await evaluate(`(() => {
            const card = document.querySelector('.summary-grid-editing[data-card-type="${type}"]')
            const info = card?.querySelector('.card-info')
            const remove = card?.querySelector('.summary-grid-remove')
            if (!info || !remove) return null
            // elementFromPoint finds nothing outside the window.
            card.scrollIntoView({ block: 'center', behavior: 'instant' })
            const hit = (control, selector) => {
              const box = control.getBoundingClientRect()
              return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest(selector) === control
            }
            const a = info.getBoundingClientRect()
            const b = remove.getBoundingClientRect()
            // The label's words, every text in the head outside the info button.
            const head = info.parentElement
            const label = document.createRange()
            const words = []
            const texts = document.createTreeWalker(head, NodeFilter.SHOW_TEXT)
            for (let text = texts.nextNode(); text; text = texts.nextNode()) {
              if (info.contains(text)) continue
              if (words.length === 0) label.setStart(text, 0)
              label.setEnd(text, text.length)
              for (const word of text.data.matchAll(/\\S+/g)) {
                const range = document.createRange()
                range.setStart(text, word.index)
                range.setEnd(text, word.index + word[0].length)
                words.push(range.getBoundingClientRect().width)
              }
            }
            const style = getComputedStyle(head)
            const room = head.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
            const lines = label.getBoundingClientRect()
            const middle = (a.top + a.bottom) / 2
            return {
              columns: Number(card.style.getPropertyValue('--card-width')),
              apart: a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
              // A 1px margin, so a word that fits only by rounding asks nothing.
              wordFits: Math.max(...words) + parseFloat(style.columnGap) + a.width <= room - 1,
              besideLabel: middle > lines.top && middle < lines.bottom,
              infoHit: hit(info, '.card-info'),
              removeHit: hit(remove, '.summary-grid-remove'),
              info: { left: a.left, top: a.top, right: a.right, bottom: a.bottom },
              remove: { left: b.left, top: b.top, right: b.right, bottom: b.bottom },
            }
          })()`)) as {
            columns: number
            apart: boolean
            wordFits: boolean
            besideLabel: boolean
            infoHit: boolean
            removeHit: boolean
          } | null
          if (read === null) {
            throw new Error(`In ${where} the ${type} card has no info button or remove control`)
          }
          if (columns !== null && read.columns !== columns) {
            throw new Error(`In ${where} the ${type} card is ${read.columns} columns wide`)
          }
          if (!read.apart || !read.infoHit || !read.removeHit) {
            throw new Error(
              `In ${where} the ${type} card's info button and remove control overlap: ${JSON.stringify(read)}`,
            )
          }
          if (read.wordFits && !read.besideLabel) {
            throw new Error(
              `In ${where} the ${type} card's info button leaves the label's line though the label's widest word fits beside it: ${JSON.stringify(read)}`,
            )
          }
        }
        // stillstats#662: every card's label in edit mode stays clear of its remove control,
        // including 3-column cards without an info button (Average viewed, Engaged views,
        // Subscribers gained).
        const labels = (await evaluate(`(() => {
          const cards = [...document.querySelectorAll('.summary-grid-editing[data-card-type]')]
          return cards.flatMap((card) => {
            const dt = card.querySelector('.card dt')
            const remove = card.querySelector('.summary-grid-remove')
            if (!dt || !remove) return []
            card.scrollIntoView({ block: 'center', behavior: 'instant' })
            const info = dt.querySelector('.card-info')
            const b = remove.getBoundingClientRect()
            const removeHit =
              document
                .elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
                ?.closest('.summary-grid-remove') === remove
            const rects = []
            const walker = document.createTreeWalker(dt, NodeFilter.SHOW_TEXT)
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              if (info && info.contains(node)) continue
              if (!node.data.trim()) continue
              const range = document.createRange()
              range.selectNodeContents(node)
              rects.push(...range.getClientRects())
            }
            const overlap = rects.some(
              (r) => r.right > b.left && r.left < b.right && r.top < b.bottom && r.bottom > b.top,
            )
            return [
              {
                type: card.getAttribute('data-card-type'),
                columns: Number(card.style.getPropertyValue('--card-width')),
                overlap,
                removeHit,
              },
            ]
          })
        })()`)) as Array<{
          type: string
          columns: number
          overlap: boolean
          removeHit: boolean
        }>
        if (columns !== null) {
          for (const type of threeColumnPlainLabels) {
            const card = labels.find((each) => each.type === type)
            if (!card || card.columns !== columns) {
              throw new Error(
                `In ${where} the ${type} card is ${card?.columns ?? 'missing'} columns wide`,
              )
            }
          }
        }
        const colliding = labels.filter((card) => card.overlap || !card.removeHit)
        if (colliding.length > 0) {
          throw new Error(
            `In ${where} a card label runs under its remove control: ${JSON.stringify(colliding)}`,
          )
        }
      }
      for (const [width, size, preferences] of [
        [1440, wideAt(1440), null],
        [900, wideAt(900), { sidebarOpen: false }],
        [1024, wideAt(1024), null],
        [960, wideAt(960), { layout: everythingThreeColumnNotes }],
        [1024, wideAt(1024), { layout: everythingThreeColumnNotes }],
      ] as const) {
        const layout = preferences !== null && 'layout' in preferences
        const cards = layout
          ? ' with 3-column cards'
          : preferences
            ? ' beside the collapsed sidebar'
            : ''
        await walk(
          `state: a card's info button and remove control apart in edit mode at ${width}px${cards}`,
          () =>
            withFlags({}, async () => {
              const where = `light mode at ${width}px${cards} in edit mode`
              await send('Emulation.setDeviceMetricsOverride', { ...size, mobile: false })
              try {
                if (preferences) await preferencesCall('PUT', preferences)
                await goTo({ path: '/app/', page: false })
                await editModeIn(where)
                await infoAndRemoveApart(where, layout ? 3 : null)
              } finally {
                if (preferences) {
                  await preferencesCall('DELETE')
                  if (Object.keys(saved).length > 0) await preferencesCall('PUT', saved)
                }
              }
            }),
        )
      }

      // stillstats#194: "Edit layout" is in the dialog only where the summary's grid has its 12
      // columns: at 1280px and 960px beside the open sidebar and at 768px beside the collapsed one,
      // not at 900px and 768px beside the open one. stillstats#193: in edit mode the 12 columns show
      // behind the cards, in light and dark mode, read off the screen as Chrome paints it in the empty
      // cells beside the Subscribers card: each column's middle is told from the gap after it, and
      // outside edit mode none is.
      await walk('state: edit mode only on the 12-column grid, whose columns show', () =>
        withFlags({}, async () => {
          const problems: string[] = []
          /** How far each empty column's middle is from the gap beside it, over the three channels. */
          const columnSteps = async (): Promise<number[]> => {
            const strip = (await evaluate(`(() => {
              const grid = document.querySelector('.summary-grid')
              const card = grid.querySelector(':scope > [data-card-type="subscribers"]')
              card.scrollIntoView({ block: 'center', behavior: 'instant' })
              const [box, row] = [grid.getBoundingClientRect(), card.getBoundingClientRect()]
              return { x: box.left + scrollX, y: row.top + 16 + scrollY, width: box.width, height: row.height - 32, scale: 1 }
            })()`)) as { x: number; y: number; width: number; height: number; scale: number }
            const { data } = (await send('Page.captureScreenshot', {
              format: 'png',
              clip: strip,
            })) as { data: string }
            return (await evaluate(`(async () => {
              const image = new Image()
              image.src = 'data:image/png;base64,${data}'
              await image.decode()
              const canvas = document.createElement('canvas')
              canvas.width = image.naturalWidth
              canvas.height = image.naturalHeight
              const paint = canvas.getContext('2d')
              paint.drawImage(image, 0, 0)
              const pitch = (${strip.width} + 16) / 12
              // The mean color of a 10px wide piece at \`x\`, as the page's background has a grain.
              const at = (x) => {
                const { data } = paint.getImageData(Math.round(x) - 5, 0, 10, image.naturalHeight)
                return [0, 1, 2].map((channel) => {
                  let sum = 0
                  for (let i = channel; i < data.length; i += 4) sum += data[i]
                  return sum / (data.length / 4)
                })
              }
              // The Subscribers card takes columns 1 to 4, and column 12 has no gap after it.
              return [4, 5, 6, 7, 8, 9, 10].map((column) => {
                const middle = at(column * pitch + (pitch - 16) / 2)
                const gap = at((column + 1) * pitch - 8)
                const step = middle.reduce((sum, value, i) => sum + Math.abs(value - gap[i]), 0)
                return Math.round(step * 10) / 10
              })
            })()`)) as number[]
          }
          try {
            for (const [width, sidebarOpen, offered] of [
              [1280, true, true],
              [960, true, true],
              [900, true, false],
              [768, true, false],
              [768, false, true],
            ] as const) {
              const where = `light mode at ${width}px beside the ${sidebarOpen ? 'open' : 'collapsed'} sidebar`
              await send('Emulation.setDeviceMetricsOverride', { ...wideAt(width), mobile: false })
              await everythingFrom({ ...saved, sidebarOpen }, where)
              const columns = (await evaluate(
                `getComputedStyle(document.querySelector('.summary-grid')).gridTemplateColumns.split(' ').length`,
              )) as number
              if ((columns === 12) !== offered) {
                problems.push(`in ${where} the grid has ${columns} columns`)
              }
              if (offered) {
                await editModeIn(where)
                continue
              }
              await openLayoutDialog(false, where)
              await controlOnceShown('button', 'Revenue only')
              const shown = await evaluate(
                `[...document.querySelectorAll('button')].some((each) => each.textContent.trim() === 'Edit layout')`,
              )
              if (shown)
                problems.push(`in ${where} "Edit layout" is offered on ${columns} column(s)`)
            }
            await send('Emulation.setDeviceMetricsOverride', { ...wideAt(1280), mobile: false })
            for (const scheme of ['light', 'dark'] as const) {
              const where = `${scheme} mode at 1280px`
              await send('Emulation.setEmulatedMedia', {
                features: [{ name: 'prefers-color-scheme', value: scheme }],
              })
              await everythingFrom(saved, where)
              const outside = await columnSteps()
              await editModeIn(where)
              const inside = await columnSteps()
              if (outside.some((step) => step > 3) || inside.some((step) => step < 6)) {
                problems.push(
                  `in ${where} the empty columns stand ${JSON.stringify(inside)} from their gaps in edit mode and ${JSON.stringify(outside)} outside it`,
                )
              }
            }
          } finally {
            await send('Emulation.setEmulatedMedia', {
              features: [{ name: 'prefers-color-scheme', value: 'light' }],
            })
            await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
          }
          if (problems.length > 0) throw new Error(problems.join('; '))
        }),
      )

      await walk('state: outside edit mode a drag moves nothing', async () => {
        const where = 'light mode at 1280px outside edit mode'
        await everythingFrom(saved, where)
        const before = await storedCards()
        const cardCentreOf = async (type: string) =>
          (await evaluate(`(() => {
            const box = document.querySelector('.summary-grid > [data-card-type="${type}"]')?.getBoundingClientRect()
            return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null
          })()`)) as Point | null
        const engagedAt = await cardCentreOf('engagedViews')
        const revenueAt = await cardCentreOf('revenue')
        if (!engagedAt || !revenueAt)
          throw new Error(`In ${where} no engaged views or revenue card`)
        await mouseDrag(engagedAt, revenueAt)
        await delay(300)
        const problems = await gridOrderProblems(everythingCards, false)
        if (problems.length > 0) throw new Error(`In ${where} after a drag: ${problems.join('; ')}`)
        const after = await storedCards()
        if (JSON.stringify(after) !== JSON.stringify(before)) {
          throw new Error(`In ${where} a drag saved the cards ${JSON.stringify(after)}`)
        }
        const parts = (await evaluate(
          `document.querySelectorAll('[data-edit-drag]').length`,
        )) as number
        if (parts !== 0)
          throw new Error(`In ${where} the page holds ${parts} drag handles and edges`)
      })

      await walk("state: a drag on a card's handle moves it in edit mode", async () => {
        const where = 'light mode at 1280px in edit mode'
        await everythingFrom(saved, where)
        const before = await storedCards()
        await editModeIn(where)
        const engaged = await controlOnceShown('group', 'Engaged views, place 1 of 13')
        const revenue = await control('group', 'Estimated revenue, place 3 of 13')
        await mouseDrag(await dragPartCentreOf(engaged, 'move'), await centreOf(revenue))
        const moved = [
          'watchTime',
          'revenue',
          'engagedViews',
          'views',
          'subscribersGained',
          'averageViewDuration',
          'averageViewPercentage',
          'impressions',
          'ctr',
          'subscribers',
          'getMoreViews',
          'charts',
          'numbersTable',
        ]
        let problems = await gridOrderProblems(moved, false)
        for (let attempt = 0; attempt < 30 && problems.length > 0; attempt++) {
          await delay(100)
          problems = await gridOrderProblems(moved, false)
        }
        if (problems.length > 0)
          throw new Error(`In ${where} after the drag: ${problems.join('; ')}`)
        const focused = await focusedRoleAndName()
        if (focused !== 'group Engaged views, place 3 of 13') {
          throw new Error(`In ${where} after the drag focus is on ${focused}, not the moved card`)
        }
        const said = await evaluate(editAnnouncement)
        if (said !== 'Engaged views, place 3 of 13, 4 of 12 columns wide.') {
          throw new Error(`In ${where} after the drag the live region says ${JSON.stringify(said)}`)
        }
        const after = await doneSaving(before, where)
        const order = after?.map(({ type }) => type)
        if (JSON.stringify(order) !== JSON.stringify(moved)) {
          throw new Error(`In ${where} "Done" saved the cards ${JSON.stringify(order)}`)
        }
        problems = await gridOrderProblems(moved, false)
        if (problems.length > 0) throw new Error(`In ${where} after "Done": ${problems.join('; ')}`)
      })

      for (const [width, size] of [
        [1280, viewport],
        [1920, wideAt(1920)],
      ] as const) {
        const atWidth = width === 1280 ? '' : ` at ${width}px`
        await walk(
          `state: a drag on a card's edge snaps to columns, its minimum and the full row${atWidth}`,
          async () => {
            const where = `light mode at ${width}px in edit mode`
            await send('Emulation.setDeviceMetricsOverride', { ...size, mobile: false })
            await everythingFrom(saved, where)
            const before = await storedCards()
            await editModeIn(where)
            const engaged = await controlOnceShown('group', 'Engaged views, place 1 of 13')
            const grid = (await evaluate(`(() => {
            const grid = document.querySelector('.summary-grid')
            return { width: grid.getBoundingClientRect().width, gap: parseFloat(getComputedStyle(grid).columnGap) }
          })()`)) as { width: number; gap: number }
            const pitch = (grid.width + grid.gap) / 12
            const column = (grid.width - 11 * grid.gap) / 12
            for (const [travel, columns] of [
              [2.4, 6],
              [-5, 3],
              [20, 12],
            ] as const) {
              const from = await dragPartCentreOf(engaged, 'resize')
              await mouseDrag(from, { x: from.x + travel * pitch, y: from.y })
              const boxWidth = (await on(
                engaged,
                'function () { return this.getBoundingClientRect().width }',
              )) as number
              const expected = columns * column + (columns - 1) * grid.gap
              if (Math.abs(boxWidth - expected) > 1) {
                throw new Error(
                  `In ${where} a drag of ${travel} columns left the card ${px(boxWidth)} wide, not ${columns} columns, ${px(expected)}`,
                )
              }
              const said = await evaluate(editAnnouncement)
              if (said !== `Engaged views, place 1 of 13, ${columns} of 12 columns wide.`) {
                throw new Error(
                  `In ${where} a drag of ${travel} columns has the live region say ${JSON.stringify(said)}`,
                )
              }
            }
            const after = await doneSaving(before, where)
            const stored = after?.find(({ type }) => type === 'engagedViews')?.width
            if (stored !== 12) {
              throw new Error(
                `In ${where} "Done" saved the engaged views card ${String(stored)} wide`,
              )
            }
          },
        )
      }

      // stillstats#384: "Add card" is a page popup's button. At 1280px in edit mode the page
      // scrolls until the edit bar's "Add card" sits under the stuck controls bar, where Tab can
      // still reach it, and a real Enter on it opens the menu at its button. Neither the menu nor
      // its button paints over the bar.
      await walk(
        'state: the Add card menu opened under the stuck controls bar stays under it',
        async () => {
          const mode = 'light mode at 1280px in edit mode'
          const where = `In ${mode}, "Add card":`
          // The resize steps above leave the window at 1920px.
          await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
          await everythingFrom(saved, mode)
          await editModeIn(mode)
          const addCard = await control('button', 'Add card')
          const { y } = await centreOf(addCard)
          await scrollBy(y - (await barBox()).height / 2)
          const bar = await barBox()
          const { y: under } = await centreOf(addCard)
          if (!(bar.stuck && under > bar.top && under < bar.bottom)) {
            throw new Error(`${where} its centre at ${under}px is not under the stuck bar`)
          }
          await on(addCard, 'function () { this.focus({ preventScroll: true }) }')
          await pressKey('Enter', 13, { text: '\r' })
          await waitFor(menuOpen, `${where} Enter opened no menu`, 30)
          const failures = await paintedOverTheBar(
            addCard,
            `document.querySelector('[role="menu"]')`,
            where,
          )
          await pressKey('Escape', 27)
          await waitFor(menuClosed, `${where} Escape left the menu open`, 30)
          await goTo({ path: '/app/', page: false })
          if (failures.length > 0) throw new Error(failures.join('; '))
        },
      )
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await themeBackTo(saved)
    }
  }

  // stillstats#105: Revenue only, applied by a real press on the sidebar's "Layout" and then on
  // "Revenue only" in the layout dialog, its confirmation accepted (stillstats#128), then the
  // channel summary and the video list, a video's detail screen and Settings in it, in each of the
  // walk's modes, each visit's step naming Revenue only and its mode. Settings fails when a "View"
  // select shows, as the switch left it for the layout dialog. A visit fails on a sideways scroll,
  // a card, chart, scroll box or detail head outside the window, a number Revenue only hides shown
  // or the revenue it keeps missing, and, through the walk's report, on any policy violation. The
  // revenue sources are set off first, so the list's columns are known. The stub's preferences go
  // back to the ones read on entry after it, so the replay after it walks Everything. The strings
  // are restated from apps/web/src (layout-dialog.ts, sidebar.ts, cards.ts, VideoDetail.tsx), which
  // the walk's tsconfig does not compile.
  const revenueOnlyNav = [
    'Videos',
    'Year report',
    "What's new",
    'Thumbnail preview',
    'Get more views',
  ]
  const revenueOnlyDetail = `/app/videos/${encodeURIComponent(newestVideo.id)}`
  /**
   * What the screen at `path` shows in Revenue only that it should not, or lacks that it should,
   * and how its layout breaks, as one line each. Empty when the screen is as Revenue only draws it.
   */
  async function revenueOnlyProblems(path: string, phone: boolean): Promise<string[]> {
    const read = (await evaluate(`(() => {
      const texts = (selector) =>
        [...document.querySelectorAll(selector)].map((each) => (each.textContent ?? '').replace(/[↑↓]/g, '').trim())
      const width = document.documentElement.clientWidth
      const viewSelect = [...document.querySelectorAll('label')].some((label) => label.firstChild?.textContent === 'View' && label.querySelector('select'))
      return {
        scrollWidth: document.documentElement.scrollWidth,
        width,
        outside: [...document.querySelectorAll('.cards, .summary-grid, .metric-chart, .numbers-table, .video-list-scroll, .video-detail-head')]
          .map((each) => ({ name: each.className, box: each.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 0 && (box.left < -0.5 || box.right > width + 0.5))
          .map(({ name, box }) => name + ' from ' + Math.round(box.left) + 'px to ' + Math.round(box.right) + 'px'),
        nav: texts('nav[aria-label="Channel screens"] a'),
        // A card's smaller line other than its Change line (stillstats#277), which the summary's
        // own steps check.
        cards: [...document.querySelectorAll('.summary-grid .card, .cards > div')].map((card) => ({
          label: card.querySelector('dt')?.textContent ?? null,
          detail: card.querySelector('.card-detail:not(.card-change)')?.textContent ?? null,
        })),
        charts: texts('.metric-chart h2'),
        table: texts('.numbers-table thead th'),
        list: texts('.video-list-rows thead th'),
        columns: document.querySelector('.column-switches') !== null,
        headLinks: texts('.video-detail-links a'),
        shortCards: document.querySelectorAll('a.short-card').length,
        player: document.querySelector('.video-player, iframe') !== null,
        viewSelect,
      }
    })()`)) as {
      scrollWidth: number
      width: number
      outside: string[]
      nav: string[]
      cards: { label: string | null; detail: string | null }[]
      charts: string[]
      table: string[]
      list: string[]
      columns: boolean
      headLinks: string[]
      shortCards: number
      player: boolean
      viewSelect: boolean
    }
    const problems: string[] = []
    const expect = (what: string, actual: unknown, expected: unknown) => {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        problems.push(`${what} ${JSON.stringify(actual)}, not ${JSON.stringify(expected)}`)
      }
    }
    if (read.scrollWidth > read.width) {
      problems.push(`the page scrolls sideways, ${read.scrollWidth}px in a ${read.width}px window`)
    }
    if (read.outside.length > 0) {
      problems.push(`these sit outside the window: ${read.outside.join('; ')}`)
    }
    // At 375px the nav is in the header's closed Menu; the 1280px visits check it.
    if (!phone) expect('the "Channel screens" nav lists', read.nav, revenueOnlyNav)
    if (path === '/app/') {
      expect('the cards are', read.cards, [{ label: 'Estimated revenue', detail: null }])
      problems.push(...(await summaryCardsProblems(revenueOnlyCards, phone)))
      expect('the charts are', read.charts, ['Estimated revenue'])
      expect("the numbers table's columns are", read.table, ['Date', 'Estimated revenue'])
      expect("the video list's columns are", read.list, ['Video', 'Published', 'Revenue'])
      expect('a "Columns" group shows:', read.columns, false)
    } else if (path === revenueOnlyDetail) {
      expect("the head's links are", read.headLinks, ['Watch on YouTube', 'Edit in YouTube Studio'])
      expect('the cards are', read.cards, [{ label: 'Estimated revenue', detail: null }])
      expect('the short cards are', read.shortCards, 0)
      problems.push(...(await loneCardProblems(phone)))
      expect('the charts are', read.charts, ['Estimated revenue'])
      expect("the numbers table's columns are", read.table, ['Date', 'Estimated revenue'])
      expect('a YouTube player shows:', read.player, false)
    } else {
      expect('a "View" select shows:', read.viewSelect, false)
    }
    return problems
  }
  /** Fails when the screen at `path` is not as Revenue only draws it within about three seconds. */
  async function revenueOnlyDrawn(path: string, phone: boolean): Promise<void> {
    let problems = await revenueOnlyProblems(path, phone)
    for (let attempt = 0; attempt < 30 && problems.length > 0; attempt++) {
      await delay(100)
      problems = await revenueOnlyProblems(path, phone)
    }
    if (problems.length > 0) throw new Error(`In Revenue only, ${path}: ${problems.join('; ')}`)
  }
  {
    const saved = (await preferencesCall('GET')) as object
    try {
      await walk('state: Revenue only applied in the layout dialog', async () => {
        await preferencesCall('PUT', { revenueSources: false })
        await send('Page.navigate', { url: `${stub.origin}/app/` })
        await ready()
        await openLayoutDialog(false, 'light mode at 1280px')
        acceptDialogs = true
        let view: unknown
        try {
          const choiceAt = await centreOf(await controlOnceShown('button', 'Revenue only'))
          await pressAt(choiceAt.x, choiceAt.y)
          for (let attempt = 0; attempt < 30 && view !== 'revenue'; attempt++) {
            view = ((await preferencesCall('GET')) as { view?: unknown }).view
            if (view !== 'revenue') await delay(100)
          }
        } finally {
          acceptDialogs = false
        }
        if (view !== 'revenue') {
          throw new Error(`After a press on Revenue only, the stub saved the view ${String(view)}`)
        }
        await waitFor(
          `!(${layoutDialog})`,
          'After a confirmed Revenue only the layout dialog stayed open',
          30,
        )
      })
      for (const mode of walkModes) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
        })
        await send('Emulation.setDeviceMetricsOverride', {
          ...(mode.phone ? narrow : viewport),
          mobile: false,
        })
        for (const path of ['/app/', revenueOnlyDetail, '/app/settings']) {
          await walk(routeStep(path, mode, 'revenue'), async () => {
            await goTo({ path, page: false })
            await revenueOnlyDrawn(path, mode.phone)
          })
        }
      }
    } finally {
      await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
      await themeBackTo(saved)
    }
  }

  // creator-analytics#382: every route the first pass visited, again in each other mode, so a style
  // injected only under `prefers-color-scheme: dark` or a narrow `max-width` query raises its
  // violation under a step that names the mode. Last, so no step before it leaves its light 1280px.
  try {
    for (const mode of walkModes.slice(1)) {
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: mode.colorScheme }],
      })
      await send('Emulation.setDeviceMetricsOverride', {
        ...(mode.phone ? narrow : viewport),
        mobile: false,
      })
      for (const route of routesWalked) {
        await walk(routeStep(route.path, mode), () => goTo(route))
      }
    }
  } finally {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false })
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }],
    })
  }

  browser.close()
} finally {
  chrome.kill()
  result.unanswered = [...stub.unanswered]
  await stub.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}

const { passed, text } = reportOf(result)
console.log(text)
if (!passed) process.exitCode = 1
