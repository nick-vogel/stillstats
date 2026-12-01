# Audit application

What Stillstats submits to Google in the YouTube API Services Audit and Quota Extension Form: the text for every field, section by section, in the form's own order and with its own field labels, as I pasted it in. The application asks for quota above the default and opts in to the derived-metrics policy, and it carries the policy questions in a PDF. I submitted it on 2026-12-01, and this document keeps exactly what Google received, so I can quote it when Google answers or asks for more. Where the live form made me change a field, the field below holds what I submitted, and the Submission section lists each change.

`docs/oauth-verification.md` is the same kind of record for OAuth verification, and the two describe one Cloud project. When a scope, an endpoint or the legal name changes, both change.

Google's own pages set every field below. Each was read on 2026-11-23:

- [The YouTube API Services Audit and Quota Extension Form](https://support.google.com/youtube/contact/yt_api_form), for every section, field label, option and attestation.
- [The YouTube API Services Developer Policies](https://developers.google.com/youtube/terms/developer-policies), marked "Last updated 2026-11-06 UTC".
- [Additional policies for derived metrics and data storage](https://developers.google.com/youtube/terms/derived-metrics-policy), marked "Last updated 2026-09-14 UTC".

My legal name, the LLC's street address, the contact email and the Cloud project number went on the form, and they stay out of this public repository. Each row that held one says so.

## Section 1: Request Type

| Field | Answer |
|---|---|
| Select the reason for your request | Complete a compliance audit to request for additional quota |

## Section 2: Organization and Contact Information

The applicant is the LLC under its legal name, MIDLO WEB DESIGN, LLC, the name the privacy policy (`apps/site/privacy.html`) and the terms (`apps/site/terms.html`) give, so the reviewer sees one applicant everywhere. I'm the primary, the technical and the business contact, so every message from Google reaches me. Google writes to the Cloud Console account's email (Developer Policies III.D.5), so the primary contact email is that one.

| Field | Answer |
|---|---|
| Are you applying | As an organization or on behalf of an organization or registered entity such as a business, enterprise, non-profit etc. |
| Your Full Legal Name | Given on the form, and kept out of this public repository |
| Your Organization's Legal Name | MIDLO WEB DESIGN, LLC |
| Parent Company Name (if applicable) | Left empty |
| Your Organization's Primary Website | `https://stillstats.com` |
| Country | United States |
| Street Address | Given on the form, and kept out of this public repository |
| City | Given on the form, and kept out of this public repository |
| State/Province | Given on the form, and kept out of this public repository |
| Postal Code | Given on the form, and kept out of this public repository |
| Category | Creator Tools and Services |
| Organization Size / Type | Startup (fewer than 10 employees) |
| Primary Contact Information, Name | Given on the form, and kept out of this public repository |
| Primary Contact Information, Email | The email of the Cloud Console account that owns `creator-analytics-510701`. Given on the form, and kept out of this public repository |
| Primary Technical Contact | Same as Primary Contact (Name and Email) |
| Primary Business Contact | Same as Primary Contact (Name and Email) |

## Section 3: Business Model and Google Contacts

### Describe your organization's work as it relates to YouTube

The form takes 100 to 5,000 characters. The text to paste:

```
Stillstats (https://stillstats.com) is a read-only analytics app for YouTube creators. A creator signs in with Google, connects their own channel through OAuth, and sees that channel's engaged views and views, watch hours, audience, traffic sources and audience retention, and its estimated revenue after a separate, optional consent. A creator sees only the channels they connected themselves, never another creator's data.

Every YouTube call goes through one server-side module, which uses only the official YouTube Data API, YouTube Analytics API and YouTube Reporting API with the creator's own OAuth grant. Stillstats calls no private or undocumented endpoint, scrapes nothing, and never writes to a channel. The free Stillstats extension for Chrome and Firefox shows a creator's own engaged views in YouTube Studio, beside Studio's own figures, and, if the creator turns it on, beside the view counts of their own videos on www.youtube.com. It reads every number from Stillstats, never from the page.

The value is plain numbers about a creator's own channel, with no grades, streaks or growth promises, and with engaged views kept apart, since YouTube changed how it counts a view in August 2026. Stillstats doesn't sell data, and shares it only with the services its privacy policy names. It loads no ad pixel and no script from another company except YouTube's own player, its product analytics run on a server it operates itself, and it sends no channel data to an AI service. Each kind of data has a published time limit, and disconnecting a channel or deleting the account deletes its data within 24 hours.

Stillstats makes money two ways. Pro is a subscription, $7 a month or $70 a year for each block of up to 4 channels, that adds stored history to the channels the creator picks, such as impressions and click-through rate from the creator's own YouTube Reporting API reports. Stillstats keeps a channel's history while the channel is Pro and for 30 days after it leaves Pro, then deletes it. A creator can also leave a one-time tip, which unlocks nothing. Both are paid on Stripe's hosted pages. There's no advertising. Stillstats is operated by MIDLO WEB DESIGN, LLC.

An end-to-end screencast of the web app and the Studio extension on my own channel is at https://youtu.be/vAYKAnL71Sc.
```

The last paragraph was added on the form at submission, because the live form hides "Special Instructions for Access" for a publicly accessible client (Section 4). Without it the text is 2,187 characters, the line breaks included, counted with `node -e` on the text between the fences.

### The other fields

| Field | Answer |
|---|---|
| Who is your target audience? | Individual Content Creators (YouTubers, influencers) |
| How does your API Client monetize or generate revenue? | Recurring Subscriptions (users pay monthly/yearly); Freemium (free version with paid upgrades); Other (please specify): "One-time tips on a Stripe hosted page, which unlock no features" |
| Do you sell advertisements or sponsorships ON or WITHIN YouTube video content or the embedded YouTube player itself? | Not shown on the live form for these revenue answers, so not answered |
| If you answered yes, have you obtained prior written approval from YouTube for this commercial use? | Not shown, so not answered |
| Do you currently have a designated Google Partner Manager or YouTube Partner Manager? | No, I do not have a Google representative |
| How did you first learn about the YouTube Data API? | Online Search (Google, Stack Overflow, etc.) |
| Content Owner ID(s) | Left empty, since the field takes an ID. No channel Stillstats reads is managed through the Content Manager system. |
| Google Ads Customer ID(s) | Left empty, since the field takes an ID. Stillstats manages no ad campaigns. |

## Section 4: API Client Overview and Access Information

| Field | Answer |
|---|---|
| API Client Name | Stillstats |
| Does this API Client name contain the word "YouTube"? | No, the name does not contain "YouTube" |
| Primary Access URL | `https://stillstats.com` |
| Privacy Policy URL | `https://stillstats.com/privacy` |
| Terms of Service URL (Optional) | `https://stillstats.com/terms` |
| Is your API Client publicly accessible? | Yes |
| Demo Account Username or Email | Not shown |
| Demo Account Password | Not shown |
| Login URL (if different from primary URL) | Not shown |
| Acknowledgment Required | Not shown |
| Special Instructions for Access (if any) | Not shown |

The live form shows the demo account fields, the login URL, the acknowledgment and "Special Instructions for Access" only when the client isn't publicly accessible, and Stillstats is. So the screencast link went at the end of the Section 3 description instead, and the policy questions PDF stands on its own upload in Section 6.

The text drafted for "Special Instructions for Access (if any)", which Google didn't receive:

```
Stillstats signs in with Google only, so there are no demo credentials. An end-to-end screencast of the web app and the Studio extension on my own channel, with Pro on, replaces them. It's at https://youtu.be/vAYKAnL71Sc. A test account is available on request. My policy questions for the API Services team are in the attached PDF, "Policy questions for the API Services team".
```

## Section 5: Use Cases and Quota Extension Details

One Cloud project, `creator-analytics-510701`, the project OAuth verification approved on 2026-10-26. The form asks for the project number, not the project ID. The number sits beside the ID on the Cloud Console dashboard's "Welcome" card.

| Field | Answer |
|---|---|
| How many project numbers are you adding? | 1 |
| Google Cloud Project Number | The number of `creator-analytics-510701`, from the Cloud Console "Welcome" card. Given on the form, and kept out of this public repository |
| Use Case Category (or Categories) | Analytics & Reporting, and nothing else |
| Does this API Client require users to sign in with their Google Account (OAuth 2.0)? | Yes |
| Expected API Usage Volume | 10,000 to 100,000 requests per day (the measurement is in creator-analytics#972) |

### The derived-metrics opt-in

Chosen. The form's "Required agreement and acknowledgement" reads, and I tick it:

> I acknowledge that the following terms modify the Developer Policies with respect to my access to, and use of, YouTube Data API service:
>
> 1. Sections III E.2.a and E.4.h are amended to allow you to create derived metrics for limited purposes on the condition that you clearly and prominently label these metrics as generated independently by you and not sourced directly from YouTube’s API. Google reserves the right to update and/or modify its developer policies, including prohibited behaviors, at any time and without notice to developers.
> 2. Section III E.4.b, E.4.c, and E.4.d are amended by allowing you to store publicly available stats (e.g., views, likes, comment counts) for up to 36 calendar months. Derived metrics (e.g., custom scores using views, likes, etc.) that are based on retrieved data may also be stored for up to 36 calendar months. Other data (e.g., video titles, creator names, comment text) still must follow the 30-day refresh and deletion policy in Section III(4).
>
> I have read and agree to abide by the additional policies for derived metrics and data storage. I acknowledge that all other Data API policies will continue to apply to my access to, and use of, YouTube API Service(s)

Accepting it amends III.E.2.a and III.E.4.h for Stillstats. III.E.4.h reads:

> Your API Clients must not (i) replace API Data with similar, independently calculated data, or (ii) access or use API Data to create new or derived data or metrics. To the extent your API Clients display any information, data or metrics not based on API Data alongside API Data, your API Clients must include a clear and prominent disclosure there that such information, data and metrics are not from YouTube and are part of your own product.

Two decisions rest on the clauses as they stand. ADR 0004 holds the outlier engine until acceptance, and ADR 0013 draws the line between simple arithmetic on a channel's own numbers and a derived metric. Neither changes before Google answers. Google decides whether the use case qualifies: "Based on the information provided by you we will make a determination if your use case qualifies for these additional policies for derived metrics and data storage."

### Required evidence for Project #1

| Field | Answer |
|---|---|
| Privacy Policy Screenshots (Showing YouTube sections, Google Privacy Policy link, deletion policies, etc.) | `stillstats-privacy-policy.jpg`: `https://stillstats.com/privacy` from top to bottom, its 19 screens joined in one image 1920 by 22,800 pixels, the YouTube API Services section and its Google Privacy Policy link in the first screen. The field takes a JPEG or PNG only |
| Homepage Screenshot | `stillstats-homepage.jpg`: the top of `https://stillstats.com`, and its foot with the Privacy Policy link |
| Terms of Service Documentation | `stillstats-terms-of-service.pdf`: `https://stillstats.com/terms` from top to bottom in 7 screens |
| Conditional evidence, a) OAuth Flow Screenshots and d) Dashboard / Feature Screenshots | `stillstats-oauth-flow-and-dashboard.pdf`, 32 pages, since the form takes one file for a) to d). Pages 1 to 18 are the OAuth flow: the sign-in, connect and revenue consents with each "See access details" and the list of earlier access open, then a disconnect, a deletion, and Google's connections page with no Stillstats. Pages 19 to 32 are the dashboard and features: the channel summary, the video list, Audience, the retention comparison, What's new, the upgrade screen, Settings, a video's screen and its retention, the sponsor report, the extension on Studio's dashboard and Content list, its popup and its first-run page |

b) and c) don't apply: Stillstats uploads nothing and isn't one of the use cases that need player screenshots.

The joined files are `stillstats-privacy-policy.pdf`'s screens and `pdfunite` of `stillstats-oauth-flow.pdf` and `stillstats-dashboard-and-features.pdf`. Each screenshot is a whole Chrome window with its address bar, at least 1920 by 1200 pixels, and each file is under 10MB. The OAuth screens are frames of the screencast's take, so the consents in the file and in the video are the same grant. The files stay out of this repository, because they show my channels' numbers.

### Quota Details for Project #1

The checklist comes from the YouTube gateway, `packages/youtube-gateway`, the one module that calls YouTube (ADR 0003). Lint keeps every other package from calling a YouTube host (`lint/youtube-hosts.grit` and the `noRestrictedImports` rule in `biome.json`, proved by `packages/youtube-gateway/test/boundary.test.ts`), so the gateway's calls are the product's whole set. The form's checklist lists YouTube Data API methods only. These three are ticked:

| Ticked | The gateway code that calls it |
|---|---|
| `youtube.channels.list` | `packages/youtube-gateway/src/youtube-gateway.ts` (`identifyGrant`, `part=id`, `mine=true`), `packages/youtube-gateway/src/reads/channel-snippet.ts`, `packages/youtube-gateway/src/reads/uploads.ts` |
| `youtube.playlistItems.list` | `packages/youtube-gateway/src/reads/uploads.ts` |
| `youtube.videos.list` | `packages/youtube-gateway/src/reads/uploads.ts`, `packages/youtube-gateway/src/youtube-gateway.ts` (`existingVideos`) |

Every other item is unticked, `youtube.search.list` and `youtube.videos.insert` among them. Stillstats searches nothing and uploads nothing.

The gateway also calls the YouTube Analytics API and the YouTube Reporting API, which the checklist has no item for, and the form offers no "Others" item there:

- YouTube Analytics API v2, `reports.query`, for every analytics read under `packages/youtube-gateway/src/reads/`. The call itself is in `channel-metrics.ts`, `channel-breakdowns.ts`, `channel-cities.ts`, `channel-us-states.ts`, `channel-viewer-shares.ts`, `channel-revenue-by-format.ts`, `last-processed-day.ts`, `one-video.ts` and `video-metrics.ts`, which the other reads build on.
- YouTube Reporting API v1, `jobs.list`, `jobs.create` and `jobs.reports.list` in `packages/youtube-gateway/src/reporting-job.ts`, and `media.download` in `packages/youtube-gateway/src/youtube-gateway.ts` (`downloadReachReport`), for Pro's daily reach reports.

The set was checked on 2026-11-23 with `grep -rnoE "api\.[a-zA-Z.]+\(" packages/youtube-gateway/src --include='*.ts' | grep -v test`, which lists `channels.list`, `playlistItems.list`, `videos.list`, `reports.query`, `jobs.list`, `jobs.create`, `jobs.reports.list` and `media.download`, and nothing else. A change to the gateway's calls changes this checklist.

| Field | Answer |
|---|---|
| What is the total quota you are requesting for Project #1? | Above Default quota |
| Total Per Day Quota | 15000 |
| Detailed Justification | The text below |
| youtube.search.list, Total Per Day Quota and Detailed Justification | Left empty |
| youtube.videos.insert, Total Per Day Quota and Detailed Justification | Left empty |

Detailed Justification, which the form takes in a one-line field, so Google received it with each line break as a space:

```
Stillstats reads a creator's own channel through the YouTube Data API, the YouTube Analytics API and the YouTube Reporting API, after the creator connects the channel with OAuth. It never calls search.list or videos.insert.

Cost per channel per day: 54 Data API units. That's the busiest day per channel from November 14 to 27, 2026 (12.85 units), plus the daily read of a channel's uploads for Stillstats Pro, for a channel with 1,000 videos (41 units).
Target: 250 connected channels over the next 12 months.
Total: 54 units x 250 channels = 13,500 units a day, which is 90% of 15,000.

Stillstats' gateway counts every call against the daily quota and keeps the last 10% of it back for data deletion and urgent reads, so routine reads stop before the project reaches Google's limit. 15,000 units leaves the 13,500 for routine reads and 1,500 in reserve.
```

## Section 6: Additional Evidence and Documentation Requirements

The form's evidence standards apply to every upload, here and in Section 5: at least 1280x720 pixels, readable text, the browser address bar in each web screenshot, a descriptive filename, and one file under 10MB a field.

| Field | Answer |
|---|---|
| Architecture Diagram | [`docs/audit-application/stillstats-architecture-diagram.png`](audit-application/stillstats-architecture-diagram.png) |
| User Flow Diagrams | [`docs/audit-application/stillstats-user-flow-diagram.png`](audit-application/stillstats-user-flow-diagram.png) |
| Other Supporting Materials | [`docs/audit-application/policy-questions.pdf`](audit-application/policy-questions.pdf), "Policy questions for the API Services team" |

Each diagram's source is the SVG beside its PNG, and each box and arrow in the SVG names the files it stands for in a `data-code` attribute. After an SVG changes, rerun `node docs/audit-application/build-diagrams.ts`, which fails on a cited file that no longer exists and renders both PNGs again.

The form takes one file a field. Other Supporting Materials takes a file only, no link, and the questions PDF takes its one upload, so the screencast link is at the end of the Section 3 description.

## Section 7: Attestations and Submission

Every checkbox in this section is required, and each is ticked.

Policy Acknowledgment:

- YouTube API Services Terms of Service: I have read and agree to the Terms of Service.
- Google Privacy Policy: I have read and understand Google's Privacy Policy.
- Developer Policies: I acknowledge that it is my responsibility to stay up to date on changes to the Developer Policies that may impact my use of the Data API, and that I will notify YouTube in writing of any changes to my stated use case and seek approval for such changes prior to continued use.
- Termination Understanding: I understand that Google may suspend or terminate access if my API Client is non-compliant.
- Demo Account Terms Waiver (if applicable): If provided, I agree to the waiver terms for Google's review access.

Truthfulness Attestation:

- Accuracy of Information: The information provided in this form is true, complete, and accurate to the best of my knowledge.

Data Usage Consent:

- Use of Submission Data: I consent to Google processing this information (including via automated/LLM-based systems) to evaluate compliance and process requests.
- Support Recording Consent: I understand that support calls/chats related to this submission may be recorded.

## Policy questions

Google gives no field for policy questions and no process for "express permission" under III.D.7, so the questions ride in the application, in one PDF uploaded in Section 6. The text lives once, in [`docs/audit-application/policy-questions.md`](audit-application/policy-questions.md), and [`policy-questions.pdf`](audit-application/policy-questions.pdf) is printed from it, so the two can't drift. After the source changes, rerun `node docs/audit-application/build-policy-questions-pdf.ts`.

The PDF is written for the reviewer, so it names no ADR or issue. The nine, in order, with what each waits on here:

| # | Clause | Question | Waits on it here |
|---|---|---|---|
| 1 | III.E.2.a | An agency's export workbook | ADR 0005, #7 |
| 2 | III.E.2.a | An agency's channels side by side | #7 |
| 3 | III.I.4 | Engaged views in place of a number in Studio or on www.youtube.com | ADR 0013, ADR 0016, #4 |
| 4 | III.D.7 | Realtime engaged views, a request for express permission | ADR 0003, ADR 0008, ADR 0017 |
| 5 | III.C.2 | Playback from a click on the retention chart | ADR 0019, ADR 0020, #637 |
| 6 | III.E.2.a, derived-metrics item 5 | An opt-in comparison with similar channels. Planned, not built. | ADR 0011, #912 |
| 7 | III.E.2.a | Totals across the channels of one Google account. Planned, not built. | #912, #924 |
| 8 | III.E.3.b | A sponsor as an approved agent | #912, #938 |
| 9 | III.E.4.c | Keeping the dates of title and thumbnail changes past 30 days | #935 |

## Screencast shot list

The form asks for an end-to-end screencast when there are no demo credentials, and Section 4 says this screencast replaces them. It's one take in Chrome on my own channels, with Pro on for the main one, uploaded to my channel as Unlisted. The consents, the disconnect and the deletion use a second Google account of mine in a Chrome Guest window, and the tour of the web app and the extension uses my main account and its Pro channel in my own Chrome profile. Google shows the sign-in consent only to an account with no grant to Stillstats, and a disconnect or a deletion of a Pro channel deletes its stored history, so those shots can't run on the Pro channel. The format is the shot list in `docs/oauth-verification.md`, with no captions and no narration: the take is silent, and the zooms are added in the edit.

### Before recording

1. The site is live on `https://stillstats.com`, with `/privacy` and `/terms` published, and `/privacy` names every service in "How Stillstats shares your data". Cloudflare Email Service is one of them once #970 is on production, and the take waits for it.
2. `curl -sf https://stillstats.com/privacy https://stillstats.com/terms | grep -c cdn-cgi` prints 0, and the same command with `grep -c 'mailto:privacy@stillstats.com'` in place of `grep -c cdn-cgi` prints 4, so both pages came back with their addresses as written and load no script of Cloudflare's.
3. Every screen and feature this list shows is live on production, the retention comparison and the Pro video list's sort and filters among them. Check the release notes at `https://stillstats.com/releases/` for any feature released after this list was written, and add a shot for each before the take.
4. My main Google account, in my own Chrome profile, holds at least two connected channels, so the channel picker has a second channel to switch to. One of them is the Pro channel the tour uses: Pro on, from a block granted on the admin screen, in the YouTube Partner Program, revenue consent given, and data in every metric over the last 28 days.
5. The Pro channel holds at least one unlisted and one private upload, at least two uploads with a retention curve Stillstats has read, so the retention comparison draws two curves, and at least one Short. Its newest upload has at least one day Google has processed, so the latest video card shows the comparison row.
6. The currency in Settings is USD and the theme is System on the main account before the take, so the Settings shot shows a change.
7. The Stillstats extension is installed from the Chrome Web Store in my own Chrome profile, with site access to `studio.youtube.com` and `stillstats.com`, and "Show engaged views on youtube.com" off. The same profile is signed in to YouTube Studio with the main account.
8. A second Google account of mine owns a channel that isn't connected to Stillstats, and the account isn't a Stillstats user and holds no grant to it. Remove any earlier grant on the [Google Account connections page](https://myaccount.google.com/connections). Its account language is English, so every Google screen in the take is in English.
9. A Chrome Guest window is open and signed in to the second account at `https://accounts.google.com`, so no password is typed on camera. A Guest window starts with no cookies, so Stillstats there has no session.
10. The Chrome window is at least 1280 by 720 pixels, the size the form's evidence standards ask for, with the address bar on screen in every shot and no other tab open.
11. The main account has never tipped and hasn't hidden the sidebar's "Support Stillstats" item, so the item shows in the sidebar's footer and in the header's Menu (shots 13, 24 and 28). Stillstats shows it only until the account tips or hides it. If it was hidden, "Reset preferences" in Settings shows it again, and the currency and theme are then set as item 6 says. If the account has tipped, the item never shows again: shot 24 opens "Leave a tip" in Settings' "Support Stillstats" section instead, and shots 13 and 28 leave the item out.

### Recording rules

- Nothing is drawn over a Google consent screen's scope list. No caption, overlay or zoom covers it while it holds, and it holds on screen for at least five seconds. The 2026-10-17 OAuth video's caption covered the list.
- On every consent screen, open every expander Google offers before granting: "See access details" under each permission, and "See the N services" or "Show all services" where the screen lists earlier access. Hold each expanded list for at least five seconds.
- Zoom on the address bar in the edit, not in the browser, so the whole URL stays in the source frame. The zoom shows `client_id=` and the `scope` parameter.
- The pace is slow enough to read. Hold each screen for at least three seconds once everything the shot's action names is on it.
- Hold every Studio surface long enough to read Studio's own figure and the extension's figure beside it in one frame.
- No other person's data from Stillstats is on screen. No admin screen appears.
- No payment is made in the take. The tip link opens Stripe's hosted page, and it's closed without paying. No subscribe button is clicked.

### Shot list

The take runs from shot 1 to shot 49 without a cut. Shots 1 to 12 and 46 to 49 are in the Guest window with the second account, and shots 13 to 45 are in my own Chrome profile with the main account. The take has no shot of a video's analytics page in Studio: Studio's new analytics page for a video shows no engaged views yet (#92).

| # | Shot | Action | Zoom |
|---|---|---|---|
| 1 | The homepage | `https://stillstats.com` in the Guest window. Scroll through "Honest numbers, and nothing else.", "See your engaged views inside YouTube Studio", "Privacy is the proof.", "Pricing" with the Free card and the Pro card's "Subscribe", and the footer's "Privacy Policy" and "Terms" links | None |
| 2 | The terms | Click "Terms" in the footer: `https://stillstats.com/terms`, scrolled through the opening paragraph naming MIDLO WEB DESIGN, LLC, "YouTube Terms of Service", "Price" and "Ending your use" | None |
| 3 | Sign-in starts | `https://stillstats.com/app`, signed out. Scroll through "What Stillstats reads" and its closing line, "After you sign in, Google asks you to pick the channel to connect." Click "Sign in with Google" | None |
| 4 | The sign-in consent | Google's consent screen in English, for the second account. Hold the full screen, then grant it | The address bar's `client_id=` and the `scope` parameter with `openid`, `email` and `profile`, then the app name Stillstats |
| 5 | The connect consent starts | With no click after sign-in, Google opens the connect consent at its channel picker. Pick the second account's channel | The address bar's `client_id=`, the `scope` parameter with `youtube.readonly` and `yt-analytics.readonly`, and `login_hint=`, then the app name |
| 6 | The connect consent, expanded | Scroll to "Select what stillstats.com can access". Click "See access details" under "View your YouTube account" and hold for five seconds. Do the same under the YouTube Analytics permission. Every permission and its details are readable on screen. Grant them | After the expanded list has held five seconds with nothing over it, the address bar's `client_id=` and `scope` once more, then each expanded permission's text |
| 7 | Connected | `https://stillstats.com/app?connected=1`, the channel screen for the second account's channel. The account row at the bottom of the sidebar shows "Settings" over the email, and the sidebar shows "Upgrade" | None |
| 8 | Revenue consent starts, in Stillstats | Click the account row, then "Settings". Under "Your channels", the channel, "Free" and "Give revenue consent". Under "Pro", "Subscribe monthly" and "Subscribe yearly". Click "Give revenue consent": Stillstats's own screen, "Show estimated revenue", ending with "Revenue works only for channels in the YouTube Partner Program." Click "Continue to Google" | None. The address bar shows `stillstats.com`, with no `client_id=` yet |
| 9 | The revenue consent | Google's account chooser: pick the second account, then its channel. Google's consent screen in English | The address bar's `client_id=`, the `scope` parameter with `yt-analytics-monetary.readonly`, `include_granted_scopes=true` and `prompt=select_account consent`, then the app name |
| 10 | The revenue consent, expanded | Click "See access details" under "View monetary and non-monetary YouTube Analytics reports for your YouTube content" and hold for five seconds. Click "See the 4 services" in "stillstats.com already has some access" and hold on the full list for five seconds. Grant it | After the lists have held five seconds with nothing over them, the address bar's `client_id=` and `scope` once more, then the expanded permission and the four services |
| 11 | Revenue consent given | `https://stillstats.com/app?revenue_consented=1`. Open "Settings" from the account row: under the channel, "Revenue consent given on" and the date | None |
| 12 | The upgrade screen | Click "Upgrade" in the sidebar: "Upgrade to Pro", the cards Reach, Upload comparisons, Repackaging view, Retention comparison, Your history and More on the way, then the Monthly and Yearly cards and the line under them, "Prices are for every block of 4 channels." Click neither subscribe button | None |
| 13 | My own profile, and the channel picker | Switch to my own Chrome profile, on `https://stillstats.com/app`, signed in with the main account. The Pro channel's screen, the sidebar's "Videos", "Audience", "Retention", "What's new" and "Thumbnail preview", and in its footer "Send feedback" and "Support Stillstats", with no "Upgrade". Open the sidebar's channel picker, pick my other channel, then the Pro channel again | The channel picker, open, with each channel's name |
| 14 | The channel summary | Date range "Last 28 days", Format "All". The cards Engaged views, Views, Watch hours, Estimated revenue with its RPM, Impressions and click-through rate. Click each card in turn to show its chart, hover a day on "Engaged views and views", and switch "Show numbers as" from "Daily" to "Running total" and back. Scroll to the Impressions and Impressions click-through rate charts and their "History starts" marker, then to the note "YouTube has processed data up to" and the date | The note "YouTube has processed data up to" and its date |
| 15 | Upload markers | The markers under the "Engaged views and views" chart. Hover a marker: the video's title and publish day. Click a tile that joins uploads on one day: each video with its date. The faint dashed line on each upload day | None |
| 16 | The date range and the format | Open "Date range": the calendar windows, "Lifetime", "Custom range" and the windows after publish. Pick "Custom range", pick a start and an end day on the calendar, and press "Apply". Pick "Last 28 days" again. Click "Shorts", "Live" and "Videos" under "Format", then "All" | None |
| 17 | The video list | Scroll to the video list: each upload's thumbnail, title, publish date and numbers. Click a column heading to sort, and again to reverse it. Turn the "Views", "Watch hours" and "Revenue" column switches off and on. Click "Show revenue sources", then "Hide revenue sources". Change "Videos per page" and go to page 2. Turn on "Show unlisted and private": the uploads marked "Unlisted" and "Private" join the list. Turn it off | None |
| 18 | Pro in the video list | The "Impressions" and "CTR" columns. Click "CTR" to sort by click-through rate, then "Impressions". Pick one source in "Traffic source", then "All sources". Set "Minimum impressions" and clear it | None |
| 19 | Windows after publish | Pick "First 7 days after publish": the chart "Engaged views in each video's first days", hover a day, and switch "Daily" and "Running total". Under the list, the lines "Your N newest public videos averaged" engaged views and, with Pro, impressions. Pick "Publish day": "Most engaged views on the publish day". Pick "Last 28 days" again | None |
| 20 | The Audience screen | Click "Audience" in the sidebar. Scroll through "Countries (engaged views)", "US states (engaged views)", "Cities (engaged views)", "Age (share of signed-in viewers)", "Gender (share of signed-in viewers)", "Devices (engaged views)", "Operating systems (engaged views)" and "Subscribers and non-subscribers (engaged views)" | None |
| 21 | The retention comparison | Click "Retention" in the sidebar: "Compare retention curves". Pick two videos under "Videos to compare": their curves on one chart. Change "Sort", then click "Clear all picks" | None |
| 22 | What's new | Click "What's new" in the sidebar: each highlight with its title and "Open the screen". If the banner "Stillstats has something new." showed above a screen earlier in the take, its link opens this same screen | None |
| 23 | The feedback form | Click "Send feedback" in the sidebar's footer: "What is it about?", "Your message" and "Reply address". Send nothing, and go back with "Videos" | None |
| 24 | Support Stillstats | Click "Support Stillstats" in the sidebar's footer: Stripe's hosted tip page opens in a new tab. Close the tab without paying | The address bar of the Stripe tab |
| 25 | Settings, the channels and Pro | Open "Settings" from the account row. Under "Your channels", each channel by name with "Revenue consent given on" and the date, "Disconnect", "Pro" or "Free", and "Take out of Pro" or "Pick for Pro". Under "Pro", the slots line, such as "2 of 4 slots in use", and the line on the granted block. Click nothing | The Pro section |
| 26 | Settings, the account | Under "Account", change "Currency" from USD to EUR: the notice "Your currency is saved.", and the channel summary and the video list show euros. Change it back to USD. Click "Light", "Dark" and "System" under "Theme". Turn "Count only ads and YouTube Premium in RPM" on and off. Click "Connect a channel": Stillstats's screen "Connect your channel". Click "Cancel" | None |
| 27 | The account menu and the sidebar | Click the account row: "Settings", "Free tools from the maker of Stillstats" with Mid-Roll Manager, the theme, "Sign out" and the version line. Close the menu. Click "Collapse sidebar": the column of icons. Click "Expand sidebar" | None |
| 28 | The header's Menu | Narrow the window to a phone's width: the header shows "Menu". Click it: the screens, "Send feedback" and "Support Stillstats". Close it and widen the window again | None |
| 29 | A video's detail screen | Click a long-form video's title in the list: the thumbnail, the title, "Watch on YouTube", "Sponsor report", and the cards and charts for the window. Scroll through "Since publish", "Traffic sources (engaged views)" with the Pro table "Impressions and click-through rate", "Subscribers and non-subscribers (engaged views)", and the note "YouTube has processed data up to" and its date | The note "YouTube has processed data up to" and its date |
| 30 | The player, cued | Scroll to "Audience retention" and "Relative retention", with YouTube's embedded player beside them, cued and not started. Click the "Audience retention" chart at a moment about halfway through: the player is cued at that moment and doesn't start, with YouTube's play button still showing | YouTube's play button on the cued player after the click |
| 31 | Playback from YouTube's button | Press the play button inside YouTube's player: the video plays from that moment, and a line on both retention charts follows it | YouTube's play button, then the line on the charts |
| 32 | A click while it plays | While the video plays, click the "Relative retention" chart at another moment: the player moves there and keeps playing. Pause it with YouTube's own button | The player's time and its playing state after the click |
| 33 | The stepper and a Short | Click "Older video", then "Newer video", at the top of the screen. Go back to the list, pick "Shorts" under "Format", and open a Short: its player in a tall 9:16 frame. Pick "All" again | None |
| 34 | The sponsor report | Open the long-form video's detail screen again and click "Sponsor report": the channel's name, the thumbnail, the figures, and "Figures from YouTube, through Stillstats." Untick one figure under "Figures to include", with Impressions and CTR among the choices. Click "Save as PDF": the browser's print dialog, with no sidebar, no checklist and no link. Save the PDF. Click "Back to video" | The print dialog's preview |
| 35 | The extension's popup | Click the Stillstats icon in Chrome's toolbar: "Signed in to Stillstats", "Your channels", "Open Stillstats", "Send feedback", and "Show engaged views on youtube.com", off, with the line under it | The popup |
| 36 | The first-run page | Open `chrome-extension://dmfiepibjgpmholeacigjgejjgohdnhm/first-run.html` in a new tab: "Stillstats in YouTube Studio", each line, and "Read the privacy policy" | None |
| 37 | The latest video card | Open `https://studio.youtube.com` for the Pro channel. On the dashboard's latest video card, Studio's views figure with the extension's engaged views beside it, and Studio's "Ranking by views" row with the extension's comparison row beside it, such as "3 of 10 Videos by engaged views" over "First 3 days" | Each pair in one frame: Studio's views and the engaged views, then Studio's "Ranking by views" row and the comparison row |
| 38 | The Content list | Click "Content" in Studio's menu. The line under "Channel content", the Stillstats mark and "Data from Stillstats as of" the day. The pill under "Views" in the column heading, and each row's engaged views under Studio's views. Click the pill: the column sorts as Studio's heading does. Open the "Shorts" tab, then "Videos" | The line under the title, then one row's views cell with Studio's views and the engaged views |
| 39 | YouTube access on | Click the Stillstats icon and turn on "Show engaged views on youtube.com": Chrome asks for access to www.youtube.com. Allow it | Chrome's request and the site it names |
| 40 | My channel's tabs | Open my channel on `https://www.youtube.com`: the "Home" and "Videos" tabs, and "Live" when the channel has a live stream, with an engaged views pill next to YouTube's view count on each of my videos. Hover a pill: the full figure and the day it runs through | One video's view count and its pill, then the hover |
| 41 | A watch page | Open one of my videos: the pill next to the view count under the title, and pills on my own videos in the sidebar. A video from another channel in the sidebar shows none | The view count under the title and its pill |
| 42 | The home feed and search | Click YouTube's logo: my videos in the home feed with their pills. Search for my channel's name: my videos in the results with their pills | One of my videos in the results and its pill |
| 43 | Shorts | Open my channel's "Shorts" tab: the pills. Open a Short: the pill under my channel name in the Shorts player. Click the Stillstats icon and turn "Show engaged views on youtube.com" off | The pill under my channel name in the Shorts player |
| 44 | The privacy policy | Open `https://stillstats.com/privacy`. Scroll through "YouTube API Services and Google" with its links to YouTube's Terms of Service and Google's Privacy Policy, "What Stillstats accesses", "The Studio extension", "How Stillstats shares your data" with each service named, "How long Stillstats keeps your data" and "Deleting your data and revoking access" | The list of services in "How Stillstats shares your data" |
| 45 | Sign out | Open `https://stillstats.com/app`, click the account row, then "Sign out": the signed-out screen | None |
| 46 | Reset preferences | Back in the Guest window, open "Settings" from the account row. Click "Reset preferences", confirm, and the notice "Your preferences are reset." | None |
| 47 | Disconnect | Click "Disconnect" under the channel. The confirmation, "Disconnect this channel? The product revokes its access and deletes all of its data within 24 hours." Confirm it: "The channel is disconnected. Its data is deleted within 24 hours.", then "No channel is connected." and "Connect a channel" | The confirmation's text |
| 48 | Delete me | Click "Delete me" under "Account". The confirmation, "Delete yourself from the product? It signs you out, revokes its access to each of your channels and deletes all of their data within 24 hours." Confirm it: the signed-out screen and its notice | The confirmation's text |
| 49 | Google's connections page | Open `https://myaccount.google.com/connections` in the Guest window. If Stillstats is still listed, open it and remove its access | The list of connections |

The take shows no refusal and no line state. A refused consent, an expired session, and the extension's sign-in line, connect prompt, refusal line and access line are error and setup states, and staging each one on production means breaking a session or a grant. Every scope is read-only, so no shot shows a change in the creator's YouTube channel.

### What each policy question shows

| # | Question | Shots |
|---|---|---|
| 1 | An agency's export workbook | None. Planned, and the agency workspace isn't built yet |
| 2 | An agency's channels side by side | None. Planned, and the agency workspace isn't built yet |
| 3 | Engaged views in place of a number in Studio or on www.youtube.com | 37, with Studio's views figure and ranking row unchanged beside the extension's, then 39 to 43, where the pills on www.youtube.com stay off until I turn them on, and show only on my own videos, with YouTube's view counts unchanged beside them |
| 4 | Realtime engaged views | 14, 29 and 38, each giving the last day YouTube has processed, with no realtime figure anywhere |
| 5 | Playback from a click on the retention chart | 30, 31 and 32 |
| 6 | An opt-in comparison with similar channels | None. Not built |
| 7 | Totals across the channels of one Google account | 13, where each channel is viewed on its own |
| 8 | A sponsor as an approved agent | 34, saved as a PDF, with no share link |
| 9 | Keeping the dates of title and thumbnail changes past 30 days | None. Planned |

### After recording

1. Upload the video to my channel in YouTube Studio with Unlisted visibility.
2. Paste its link into Section 4's "Special Instructions for Access", in place of the #975 gap marker there.
3. Sign back in to `https://stillstats.com/app` in my own Chrome profile, since shot 45 signed out.

## Submission

Submitted on 2026-12-01 from the support form, signed in to Google as the Cloud Console account that owns `creator-analytics-510701`.

Google gave no case number. Its confirmation came as an email from the YouTube API Services Team, which reads:

> Thank you for submitting your YouTube API Services request.
>
> Uploading videos or seeing videos set to Private? You may not need an audit or extra quota:
>
> 100 uploads/day included by default: Video uploads (videos.insert) cost 1 unit per upload in a separate 100/day bucket—not the old 1,600 units/upload.
> No audit needed for public uploads: Check your code for "privacyStatus": "private" and change it to "public" (or remove it), and check YouTube Studio → Settings → Upload defaults.
> Seeing "Locked as private" in Studio? This may be a channel/content restriction, not an API limit—use the Appeal option in YouTube Studio (https://support.google.com/youtube/answer/157177).
> If this solves your issue, reply "Withdraw" so we can close your request. Otherwise, no action is needed and we will review your submission.

None of it applies, so I sent no reply, and Google reviews the submission.

The live form differed from the draft above, read on 2026-11-23, in these places, and each field above now holds what I submitted:

1. A publicly accessible client gets no demo account fields, login URL, acknowledgment or "Special Instructions for Access". The screencast link went at the end of the Section 3 description.
2. The privacy policy evidence takes a JPEG or PNG only, so its 19 screens went as one image.
3. The conditional evidence takes one file for a) to d), so the OAuth flow and the dashboard went as one 32-page PDF.
4. The Detailed Justification is a one-line field, so its line breaks became spaces.
5. The Content Owner and Google Ads fields take IDs, so they were left empty.
6. The advertising questions in Section 3 didn't show for these revenue answers.
7. "How did you first learn about the YouTube Data API?" is a list, and the answer is "Online Search (Google, Stack Overflow, etc.)".
