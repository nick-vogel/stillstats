# youtube.com page fixtures

Ten youtube.com pages, eight from Nick's own signed-in Chrome (creator-analytics#136 for seven, #521 for the Live tab) and two public ones from a fresh, signed-out Chrome (stillstats#761), for the public page surfaces' "youtube.com page in, pill out" tests (#120). Each file is the page as Chrome drew it (`document.documentElement.outerHTML`), not the HTML YouTube first sends, which holds none of the tiles. The first line of each file records its URL and save time.

| File | Page | Saved |
|---|---|---|
| `channel-videos.html` | The channel's Videos tab | 2026-11-06 |
| `channel-home.html` | The channel's Home tab | 2026-11-06 |
| `channel-shorts.html` | The channel's Shorts tab | 2026-11-06 |
| `channel-streams.html` | The channel's Live tab, 30 past streams, three of them members-only | 2026-11-08 |
| `watch.html` | The watch page of `ownvideo001`, with the sidebar drawn | 2026-11-06 |
| `home-feed.html` | The home feed, first rows | 2026-11-06 |
| `search.html` | Search results for "sample local search query for the saved results", which hold `ownvideo002` | 2026-11-06 |
| `shorts-player.html` | The Shorts player on `ownshort001` | 2026-11-06 |
| `playlist.html` | A public playlist's page, signed out, 29 videos | 2026-12-26 |
| `hashtag.html` | A hashtag's page on its tab of videos, signed out, 29 videos | 2026-12-26 |

The channel is the sample `UCsampleOwnChannel00001x` (`@sample_creator`, "Sample Creator"), the same channel as the Studio fixtures.

**The home feed holds none of Nick's videos.** YouTube does not serve a creator their own uploads in the home feed, so the save holds other channels' tiles only. The feed surface (#140) matches a tile's video id against the creator's uploads in the browser, so a feed test answers some of the feed's ids as the creator's uploads. The same file covers a feed with none of the creator's videos, which is `placed` and sends no missing event.

**What was removed.** Every `script`, `noscript`, `style`, `iframe`, `link` and `meta` element except the charset, so no session token or YouTube configuration is in the repo, and every inline event handler. The comments section on the watch page and the Shorts player, which names other people. Every playback address (`googlevideo.com` and `blob:`), which carried the IP address and a signed session for the video stream. The signatures on thumbnail addresses (`sqp` and `rs` on `i.ytimg.com`). The ad conversion pixel (`/pagead/`). The `redir_token` on every description link through `youtube.com/redirect`, and the affiliate id (`id`, `data1`) in a sponsored video's description link. Without styles, a fixture opens in a browser as unstyled text, which still shows each surface.

**What was trimmed.** Each page keeps the markup its parsers and tests read. The eight signed-in pages lose YouTube's shared icon definitions, the masthead and the side menus, and `watch.html` also loses the contents of three closed panels. On `playlist.html` and `hashtag.html` only the page on screen was kept, so the pages YouTube keeps hidden are gone too. A signed-in creator may see more on those two pages than a signed-out save shows, such as the menus on a playlist of their own.

**Every page holds sample values, each in YouTube's own format.** When a page is saved again, give the new save the same swaps:

| Kind | Sample |
|---|---|
| Video ids | `ownvideo001` and `ownshort001` for the channel's own videos and Shorts, `homefeed001`, `searchvd001`, `sidebarv001` and `shortsvd001` for other channels' videos on the home feed, the search page, the watch page and the Shorts player, `playlist001` and `hashtagv001` on those two pages. An id that holds a hyphen or an underscore keeps one, as in `own-vid-012` and `own_vid_013`, so a parser still meets both. At least one video, one Short and one row on the Content list has a mixed-case id that starts with a digit, `7wnVideo031`, `8wnShort002` and `9wnVideo008`, so a parser meets an id with no letter first |
| Channel ids, handles and names | `UCsampleOwnChannel00001x`, `@sample_creator` and "Sample Creator" for the channel, `@samplechannel01` and "Sample channel 1" for the others |
| Playlist, mix and playable ids | `PLsamplePlaylist…`, `RD` and the sample video id, `UgksamplePlayable…` |
| Titles, descriptions, chapters, topics, games and the search query | "Sample video 1", "Sample text 1", "Sample chapter 1", "Sample topic 1", "Sample game 1", and a hashtag as `#sample` |
| View, like, comment, subscriber, upload, play and watching counts | Another count of the same length and unit, the same one everywhere the page repeats it |
| Lengths, start times, ages and publish dates | Another of the same form, with the tile's text and its `aria-label` in step |
| Pronouns, watched-progress bars and the hype rank | One fixed sample each |
| Image addresses, links out and tracking parameters | `sample-image-001`, `https://example.com/sample-link-1`, `sampleParam001` |
| The URL on each first line | The sample channel, video or query it names |

One value maps to one sample across all the pages and the Studio pages, so a video in two saves is the same video in both. The class names that carry a video id (`content-id-…`) hold the same sample as the tile's link. The marks that other browser extensions left on the page are removed.

Biome skips this folder, as it skips the Studio fixtures.
