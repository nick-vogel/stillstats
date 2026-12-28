import pg from 'pg'

/** The URL of the database `name` on the server `url` names, as `role` when one is given. */
export function urlOf(url: string, name: string, role?: string): string {
  const next = new URL(url)
  next.pathname = `/${name}`
  if (role) {
    next.username = role
    next.password = role
  }
  return next.toString()
}

export async function withPool<T>(url: string, work: (pool: pg.Pool) => Promise<T>): Promise<T> {
  const pool = new pg.Pool({ connectionString: url })
  try {
    return await work(pool)
  } finally {
    await pool.end()
  }
}
