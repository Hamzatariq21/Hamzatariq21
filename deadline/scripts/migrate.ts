// DATABASE_URL=... npm run migrate. Safe to run again: each file is applied once.
import { readFileSync, readdirSync } from 'node:fs';
import { db } from '@/lib/db/client';
const sql = db();
await sql`create schema if not exists deadline`;
await sql`create table if not exists deadline.migrations (name text primary key, applied_at timestamptz not null default now())`;
await sql`alter table deadline.migrations enable row level security`;
const dir = new URL('../migrations/', import.meta.url);
for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  await sql.begin(async (tx) => {
    const [seen] = await tx`select 1 from deadline.migrations where name = ${name}`;
    if (seen) return;
    await tx.unsafe(readFileSync(new URL(name, dir), 'utf8'));
    await tx`insert into deadline.migrations (name) values (${name})`;
    console.log(`Applied ${name}`);
  });
}
await sql.end();
