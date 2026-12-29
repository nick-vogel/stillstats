/**
 * Every role the test setup drops before a run: its own login roles, and each role a migration
 * creates (`roles.test.ts`). A role belongs to the server, not to a database, so one the setup
 * leaves behind fails the next run's migrations on the same server.
 */
export const droppedRoles = [
  'app_test',
  'bypass_test',
  'app_web',
  'app_worker',
  'app_claim',
  'app_roster',
  'app_feedback_count',
  'app_billing',
  'app_pro_state',
  'app_pro_pick',
  'app_pro_grant',
  'app_free_period',
  'app_migrator',
]
