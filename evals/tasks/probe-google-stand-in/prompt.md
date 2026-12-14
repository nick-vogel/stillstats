# The channel snippet carries the uploads playlist

The uploads read makes a `channels.list` call of its own just to find the channel's uploads playlist. I want a later change to take it from the snippet instead, so the snippet needs to carry it first.

Change `channelSnippet` in `packages/youtube-gateway/src/reads/channel-snippet.ts` so its value also answers `uploadsPlaylistId: string | null`: the channel's `contentDetails.relatedPlaylists.uploads`, from the same one `channels.list` call, which still costs 1 unit. It is null when Google answers no channel. Bump the cache key's version, since a snippet cached before this change holds no playlist. Test it against the Google stand-in, in a test file that opens with a `// Limits:` header: what the stand-in cannot show, and the human step that shows it.
