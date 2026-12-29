import { expect } from 'vitest'
import { test } from './harness.ts'
import { droppedRoles } from './roles.ts'

// Postgres makes the role that creates another a member of it with ADMIN OPTION, so app_migrator's
// memberships name every role the migrations created, however a migration wrote it.
test('the setup drops every role a migration creates', async ({ pool }) => {
  const { rows } = await pool.query<{ role: string }>(`
    select distinct r.rolname as role
    from pg_auth_members m
    join pg_roles r on r.oid = m.roleid
    where m.member = 'app_migrator'::regrole and m.admin_option
    order by role`)
  const created = rows.map(({ role }) => role)

  expect(created).toEqual(expect.arrayContaining(['app_web', 'app_worker', 'app_roster']))
  expect(created.filter((role) => !droppedRoles.includes(role))).toEqual([])
})
