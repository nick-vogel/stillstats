# The uploads list answers stale for up to 23 hours while it refreshes

Amended 2026-12-28 (stillstats#881): five Analytics reads kept a 24-hour window, so an expired row could stay up to an hour past the 24 until the next sweep. `earlierChannelTotals`, `earlierChannelDailySeries`, `earlierChannelRevenue`, `earlierChannelDailyRevenue` and `endedYearTotals` now expire after 23 hours too, for the reason below, and wait on Google past them. So reads are cached for at most six hours except the uploads list and these five, not the uploads list alone.

The uploads read stays fresh for 6 hours, as before, and now stays in the read cache for 23. A read past its 6 hours answers the kept list at once, and one read in the background replaces it. Every other read keeps its window and still waits on Google past it.

The reason is the baseline of creator-analytics#1037 (`docs/performance/baseline.md`, cause 1). A cold Google read is 33% of the wait a creator feels, and the uploads read is the largest one: 5.0 s of Google time for a channel of a few hundred uploads, 89% of a cold video list. Every video list, channel summary, video detail and retention comparison waits on it, because each one reads the uploads before the reads that batch by them. Google gives no way to read the list faster: its playlist pages come one after another, each one naming the next.

The list is the one read where a stale answer shows nothing wrong. It names the uploads, their titles, thumbnails, lengths and privacy, never a number. A new upload could already be missing from the list for 6 hours, and its analytics lag Google's processing by 48 to 72 hours anyway (the data model page, cited in ADR 0017). A kept list misses a new upload for one more load at most: the load that finds it stale starts the refresh, and the next load reads the new list. ADR 0017 still holds. The answer's `fetchedAt` is that of its oldest read, so a kept list gives the answer its own age.

ADR 0006 holds. 24 hours is the free tier's retention window, and the read cache's constraint refuses a row whose expiry would pass it. The list expires 23 hours after its read, not 24, because the sweep that deletes an expired row runs once an hour: expiry plus one sweep stays inside the 24 hours. A revoked connection still gets nothing from the cache, and a channel's deletion takes its rows with it.

A refresh costs no more Data API quota than the miss it replaces: it reads once per stale load, and a refresh already running is joined, not repeated. When the list changed while it was kept, the reads batched by its video ids are read once for the kept list and once more for the new one, so that visit and the next cost one more round of per-video Analytics queries than a miss did. Nick accepted that cost on 2026-12-04: a new upload is the one change that moves the batches, and its analytics lag days behind it anyway. A refresh Google refuses or does not answer is logged, and the next stale load tries again. A refresh that fails in the database is reported to GlitchTip. Once the 23 hours pass, the read misses and waits on Google, as it did before.

Two other ways to the same end were weighed and rejected:

- A worker that refreshes each channel's list before its 6 hours end. The list is always current, but it spends quota on channels no one is looking at, against the epic's rule that no read costs more quota than before.
- Reading only the uploads added since the kept list. It costs the least quota, but a title, privacy or schedule change to an older upload would wait for a full read, and the read would hold a merge rule the gateway has no other use for.

Only a read through `readManyScoped` answers stale, since only it can refresh in the background. A read on a caller's transaction, such as the worker's retention curve refresh, treats a value past its window as a miss, as before. The cache-only `readCached` answers whatever the cache holds, as it always has, and no caller reads the uploads through it.

The submitted text of the OAuth verification says reads are cached for at most six hours (`docs/oauth-verification.md`). That stays true of every read but the uploads list, and the next verification states the uploads' longer keep, at most 24 hours.

The `Server-Timing` header and the API's request line name a read answered this way `stale`. A trace counts it as a hit, since it waited on no Google call (ADR 0023).
