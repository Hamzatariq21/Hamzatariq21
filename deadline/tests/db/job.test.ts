// Needs a throwaway database: TEST_DATABASE_URL=postgres://... npm test
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { Bootstrap, Fpl, FplFixture, FplHistory } from '@/lib/fpl';
import { runJob } from '@/lib/job/run';
import { golden, merged, raw } from '../unit/reference';

const url = process.env.TEST_DATABASE_URL;
const load = (n: string) => JSON.parse(readFileSync(new URL(`../fixtures/fpl/${n}.json`, import.meta.url), 'utf8'));
const DAY = 86_400_000;

/** FPL as it stood after Gameweek 10, with deadlines moved so Gameweek 11 closes tomorrow. */
function fplAfterGw10(checked = true) {
  const boot = load('bootstrap-static') as Bootstrap, fixtures = load('fixtures') as FplFixture[];
  boot.events.forEach((e) => Object.assign(e, { deadline_time: new Date(Date.now() + (e.id - 10) * DAY).toISOString(), is_current: e.id === 10, is_next: e.id === 11, finished: e.id <= 10, data_checked: e.id < 10 || (e.id === 10 && checked) }));
  boot.events[9].deadline_time = new Date(Date.now() - 3600_000).toISOString();
  const old = new Map(raw.map((p) => [+p.id, p])), price = new Map(merged.map((r) => [+r.element, +r.value]));
  boot.elements = boot.elements.filter((e) => old.has(e.id)).map((e) => {
    const p = old.get(e.id)!;
    return { ...e, team: +p.team, element_type: +p.element_type, now_cost: price.get(e.id) ?? +p.now_cost, status: p.status, minutes: +p.minutes, chance_of_playing_next_round: ['', 'None'].includes(p.chance_of_playing_next_round) ? null : +p.chance_of_playing_next_round };
  });
  // Fixtures as listed at the time, in case any have moved since.
  const csv = new Map(readFileSync(new URL('../../reference/data/fixtures.csv', import.meta.url), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split(',')).map((c) => [+c[4], +c[1]]));
  fixtures.forEach((f) => { f.event = csv.get(f.id) ?? f.event; f.finished = f.finished_provisional = f.event! <= 10; });
  const calls = { history: 0 };
  const fpl: Fpl = {
    bootstrap: async () => boot, fixtures: async () => fixtures,
    history: async (id) => { calls.history++; return merged.filter((r) => +r.element === id).map((r) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)])), was_home: r.was_home === 'True' }) as unknown as FplHistory); },
  };
  return { fpl, boot, calls };
}

describe.skipIf(!url)('the scheduled job', () => {
  const sql = postgres(url ?? '', { onnotice: () => {} });
  const force = { source: 'test', force: true };
  beforeAll(async () => {
    if (!new URL(url!).pathname.includes('test')) throw new Error('Refusing to wipe a database without "test" in its name');
    await sql`drop schema if exists deadline cascade`;
    await sql.unsafe(readFileSync(new URL('../../migrations/001_foundations.sql', import.meta.url), 'utf8'));
  });
  afterAll(() => sql.end());

  test('saves results and a forecast that matches the prototype', async () => {
    const { fpl } = fplAfterGw10(false);
    const r = await runJob(sql, fpl, { source: 'test' });
    expect(r).toMatchObject({ status: 'ok', detail: { results: { saved: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], scoringMismatches: 0 }, snapshot: { gameweek: 11, through: 10 } } });
    const saved = new Map((await sql`select player_id, gameweek_id, xpts from deadline.predictions`).map((p) => [`${p.player_id}:${p.gameweek_id}`, p.xpts]));
    let checked = 0;
    for (const p of golden.forecasts) for (const gw of Object.keys(p.gw)) if (saved.has(`${p.id}:${gw}`)) { expect(Math.abs(saved.get(`${p.id}:${gw}`) - p.gw[gw])).toBeLessThan(0.1); checked++; }
    expect(checked).toBe(golden.forecasts.length * 5);
  });

  test('a second run straight after does nothing', async () => {
    const { fpl, calls } = fplAfterGw10(false);
    expect((await runJob(sql, fpl, { source: 'test' })).status).toBe('skipped');
    expect(calls.history).toBe(0);
    expect((await sql`select 1 from deadline.snapshots`).length).toBe(1);
  });

  test('two runs at the same moment do not clash', async () => {
    const { fpl } = fplAfterGw10(false);
    const both = await Promise.all([runJob(sql, fpl, force), runJob(sql, fpl, force)]);
    expect(both.map((r) => r.status).sort()).toEqual(['ok', 'skipped']);
  });

  test('refreshes results once when FPL marks them final', async () => {
    const { fpl, calls } = fplAfterGw10(true);
    expect((await runJob(sql, fpl, force)).detail).toMatchObject({ results: { saved: [10] } });
    const first = calls.history;
    expect((await runJob(sql, fpl, force)).detail).toMatchObject({ results: { saved: [] } });
    expect(calls.history).toBe(first);
  });

  test('keeps the last good data when FPL fails', async () => {
    const { fpl } = fplAfterGw10();
    const before = await sql`select count(*) from deadline.snapshots`;
    const r = await runJob(sql, { ...fpl, bootstrap: async () => { throw new Error('error 403'); } }, force);
    expect(r).toMatchObject({ status: 'failed', error: 'error 403' });
    expect(await sql`select count(*) from deadline.snapshots`).toEqual(before);
    expect((await sql`select status, error from deadline.job_runs order by id desc limit 1`)[0]).toEqual({ status: 'failed', error: 'error 403' });
  });

  test('locks the last forecast before the deadline, and it can never change', async () => {
    const [last] = await sql`select max(id) as id from deadline.snapshots`;
    await sql`update deadline.gameweeks set deadline = now() + interval '1 millisecond' where id = 11`;
    await sql`select pg_sleep(0.05)`;
    // FPL failing after the deadline must not stop the lock.
    const { fpl } = fplAfterGw10();
    const r = await runJob(sql, { ...fpl, bootstrap: async () => { throw new Error('down'); } }, force);
    expect(r.status).toBe('failed');
    expect(await sql`select id, gameweek_id from deadline.snapshots where locked`).toEqual([{ id: last.id, gameweek_id: 11 }]);
    await expect(sql`update deadline.predictions set xpts = 99 where snapshot_id = ${last.id}`).rejects.toThrow('cannot be edited');
    await expect(sql`delete from deadline.predictions where snapshot_id = ${last.id}`).rejects.toThrow('final');
    await expect(sql`delete from deadline.snapshots where id = ${last.id}`).rejects.toThrow('final');
    await expect(sql`update deadline.snapshots set locked = false where id = ${last.id}`).rejects.toThrow('final');
    await expect(sql`truncate deadline.predictions`).rejects.toThrow('Not allowed');
    await expect(sql`insert into deadline.snapshots (gameweek_id, data_at, through_gameweek, model_version) values (11, now(), 10, 'late')`).rejects.toThrow('deadline has passed');
  });

  test('every table has row level security on', async () => {
    expect(await sql`select relname from pg_class where relnamespace = 'deadline'::regnamespace and relkind = 'r' and not relrowsecurity`).toHaveLength(0);
  });
});
