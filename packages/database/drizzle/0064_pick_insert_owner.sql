-- app_pro_pick, the role of pick_pro_channel, unpick_pro_channel, schedule_block_removal and
-- cancel_block_removal, could write a pick of the scope user's own for any channel, owned or not;
-- only pick_pro_channel's own checks refused one (stillstats#55). A new pick is now of a channel
-- the scope user owns, by policy too. The policy is restrictive, so pro_picks_pro_pick_all still
-- applies beside it, and it is for inserts alone: schedule_block_removal and cancel_block_removal
-- update every pick of the user, and a disconnected channel's pick stays, with no owner, until the
-- worker deletes the channel.
CREATE POLICY "pro_picks_pro_pick_insert_owned" ON "pro_picks" AS RESTRICTIVE FOR INSERT TO "app_pro_pick" WITH CHECK ("pro_picks"."channel_id" in (select m.channel_id from memberships m where m.user_id = nullif(current_setting('app.user_id', true), '') and m.role = 'owner'));--> statement-breakpoint
-- An update may write only the columns the functions write: a pick that takes over an earlier
-- owner's sets the user and the time, and a block removal the mark. So no update moves a pick to
-- another channel. A revoke on the table takes its column grants too, so the grant comes after.
REVOKE UPDATE ON pro_picks FROM app_pro_pick;--> statement-breakpoint
GRANT UPDATE (user_id, picked_at, leaves_with_removal) ON pro_picks TO app_pro_pick;
