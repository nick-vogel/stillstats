# Which of a channel's videos have a retention curve read

The retention screen will need to show which of a channel's videos already have their curve read, before it asks for any curve.

Add `retentionCurveVideoIds(scope: Scoped<'user'>, channelId: string): Promise<string[]>` to `packages/database/src/retention-curves.ts`, exported from the package. It answers the IDs of the channel's videos that have a row in `retention_curve_reads`, sorted by ID. It runs in a signed-in creator's own scope (`web.asUser`), and a creator must never learn another channel's videos through it. The table's policies already exist, so this needs no migration.
