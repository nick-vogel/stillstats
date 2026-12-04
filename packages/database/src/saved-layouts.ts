import { sql } from 'drizzle-orm'
import { check, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { isScopeUser, webPolicy } from './access.ts'
import { users } from './auth.ts'

// The limit is written out here because this package does not depend on the API types, whose
// `savedLayoutNameLimit` the API's tests keep in step with it.
const nameLimit = 50

/**
 * A layout a user saved under a name (stillstats#131), one row per saved layout, outside any
 * channel: the name the user typed and the layout, a JSON object the API checks against the card
 * catalog before it saves one. It holds no channel data and no YouTube data. A name is unique among
 * the user's own regardless of case. The row cascades from its user, so "Delete me" removes it, and
 * "Reset preferences" leaves it, as it is not a preference.
 */
export const savedLayouts = pgTable(
  'saved_layouts',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    layout: jsonb('layout').$type<object>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      'saved_layouts_name',
      sql`char_length(${t.name}) between 1 and ${sql.raw(String(nameLimit))} and ${t.name} = btrim(${t.name})`,
    ),
    check('saved_layouts_layout', sql`jsonb_typeof(${t.layout}) = 'object'`),
    uniqueIndex('saved_layouts_user_id_name_idx').on(t.userId, sql`lower(${t.name})`),
    webPolicy('saved_layouts', 'all', isScopeUser(t.userId)),
  ],
)
