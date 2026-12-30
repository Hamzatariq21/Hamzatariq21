import postgres from 'postgres';

export type Sql = postgres.Sql;
const store = globalThis as unknown as { deadlineSql?: Sql };

/** Server only. DATABASE_URL must never reach the browser. */
export function db(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  // prepare: false is needed for Supabase's transaction pooler.
  return (store.deadlineSql ??= postgres(url, { prepare: false, max: 4, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} }));
}
