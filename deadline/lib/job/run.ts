// The scheduled job. Checks what is due and does only that, so running it twice is harmless.
import type { Sql } from '@/lib/db/client';
import type { Bootstrap, Fpl, FplFixture, FplHistory } from '@/lib/fpl';
import { POSITIONS, type Position } from '@/lib/seasons/2026-27';
import { points } from '@/lib/scoring';
import { forecast, MODEL_VERSION } from '@/lib/forecast';
import { refreshDue } from './due';

export type JobResult = { status: 'ok' | 'skipped' | 'failed'; detail: Record<string, unknown>; error?: string };
const WEEKS = 5;

export async function runJob(sql: Sql, fpl: Fpl, opts: { source: string; force?: boolean }): Promise<JobResult> {
  // Claim the job. A run that died is ignored after 15 minutes.
  const [run] = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('deadline-job'))`;
    return tx`insert into deadline.job_runs (source) select ${opts.source}
      where not exists (select 1 from deadline.job_runs where status = 'running' and started_at > now() - interval '15 minutes') returning id`;
  });
  if (!run) return { status: 'skipped', detail: { reason: 'Another run is in progress' } };

  const finish = async (r: JobResult, dataAt: Date | null = null) => {
    await sql`update deadline.job_runs set status = ${r.status}, finished_at = now(), data_at = ${dataAt}, detail = ${sql.json(r.detail as never)}, error = ${r.error ?? null} where id = ${run.id}`;
    return r;
  };
  try {
    const detail: Record<string, unknown> = { locked: await lockFinal(sql) };
    const [last] = await sql`select max(data_at) as at from deadline.job_runs where status = 'ok'`;
    const [next] = await sql`select deadline from deadline.gameweeks where is_next`;
    if (!opts.force && !refreshDue(new Date(), last.at, next?.deadline ?? null)) return await finish({ status: 'skipped', detail: { ...detail, reason: 'Nothing is due yet' } });

    const dataAt = new Date();
    const boot = await fpl.bootstrap();
    const fixtures = await fpl.fixtures();
    await saveReference(sql, boot, fixtures);
    detail.players = boot.elements.length;
    detail.results = await saveResults(sql, fpl, boot, fixtures);
    detail.snapshot = await saveForecast(sql, boot, dataAt);
    detail.locked = [...(detail.locked as number[]), ...(await lockFinal(sql))];
    detail.pruned = await prune(sql);
    return await finish({ status: 'ok', detail }, dataAt);
  } catch (e) {
    return finish({ status: 'failed', detail: {}, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Locks the last forecast saved before each deadline that has passed. */
async function lockFinal(sql: Sql): Promise<number[]> {
  const rows = await sql`
    update deadline.snapshots set locked = true where id in (
      select distinct on (s.gameweek_id) s.id from deadline.snapshots s join deadline.gameweeks g on g.id = s.gameweek_id
      where g.deadline <= now() and s.created_at < g.deadline
        and not exists (select 1 from deadline.snapshots l where l.gameweek_id = s.gameweek_id and l.locked)
      order by s.gameweek_id, s.created_at desc, s.id desc)
    returning gameweek_id`;
  return rows.map((r) => r.gameweek_id);
}

/** Drops draft forecasts older than 3 days that a later one replaced. Final ones always stay. */
async function prune(sql: Sql): Promise<number> {
  const rows = await sql`delete from deadline.snapshots s where not s.locked and s.created_at < now() - interval '3 days'
    and exists (select 1 from deadline.snapshots n where n.gameweek_id = s.gameweek_id and n.created_at > s.created_at) returning id`;
  return rows.length;
}

const cols = (rows: object[]) => Object.keys(rows[0]);
async function upsert(tx: Sql, table: string, key: string[], rows: object[]) {
  if (!rows.length) return;
  const all = cols(rows), set = all.filter((c) => !key.includes(c));
  for (let i = 0; i < rows.length; i += 1000) {
    await tx`insert into deadline.${tx(table)} ${tx(rows.slice(i, i + 1000) as never)} on conflict (${tx(key as never)}) do update set ${set.map((c, j) => tx`${j ? tx`,` : tx``} ${tx(c)} = excluded.${tx(c)}`)}`;
  }
}

async function saveReference(sql: Sql, boot: Bootstrap, fixtures: FplFixture[]) {
  await sql.begin(async (t) => {
    const tx = t as unknown as Sql;
    await upsert(tx, 'teams', ['id'], boot.teams.map((x) => ({ id: x.id, name: x.name, short_name: x.short_name })));
    await upsert(tx, 'gameweeks', ['id'], boot.events.map((e) => ({ id: e.id, name: e.name, deadline: e.deadline_time, is_current: e.is_current, is_next: e.is_next, finished: e.finished, data_checked: e.data_checked })));
    await upsert(tx, 'fixtures', ['id'], fixtures.map((f) => ({
      id: f.id, gameweek_id: f.event, kickoff: f.kickoff_time, home_id: f.team_h, away_id: f.team_a, home_difficulty: f.team_h_difficulty, away_difficulty: f.team_a_difficulty,
      home_score: f.team_h_score, away_score: f.team_a_score, finished: f.finished_provisional || f.finished,
    })));
    await upsert(tx, 'players', ['id'], boot.elements.map((e) => ({
      id: e.id, name: e.web_name, full_name: `${e.first_name} ${e.second_name}`, team_id: e.team, position: POSITIONS[e.element_type - 1],
      price: e.now_cost, start_price: e.now_cost - e.cost_change_start, status: e.status, chance_next: e.chance_of_playing_next_round, news: e.news,
      points: e.total_points, form: +e.form, points_per_game: +e.points_per_game, fpl_next: e.ep_next == null ? null : +e.ep_next, owned: +e.selected_by_percent,
      minutes: e.minutes, starts: e.starts, goals: e.goals_scored, xg: +e.expected_goals, assists: e.assists, xa: +e.expected_assists, clean_sheets: e.clean_sheets,
      conceded: e.goals_conceded, saves: e.saves, defensive: e.defensive_contribution, bonus: e.bonus, yellows: e.yellow_cards, reds: e.red_cards, removed: false, updated_at: new Date(),
    })));
    await tx`update deadline.players set removed = true where not (id = any(${boot.elements.map((e) => e.id)}))`;
  });
}

/** Saves results for finished gameweeks, once when provisional and again when FPL marks them as checked. */
async function saveResults(sql: Sql, fpl: Fpl, boot: Bootstrap, fixtures: FplFixture[]) {
  const state = new Map((await sql`select id, results from deadline.gameweeks`).map((g) => [g.id as number, g.results as string | null]));
  const done = new Map<number, 'provisional' | 'final'>();
  for (const e of boot.events) {
    const games = fixtures.filter((f) => f.event === e.id);
    if (new Date(e.deadline_time) < new Date() && games.every((f) => f.finished || f.finished_provisional)) done.set(e.id, e.data_checked ? 'final' : 'provisional');
  }
  const changed = [...done].filter(([gw, s]) => state.get(gw) !== s && state.get(gw) !== 'final').map(([gw]) => gw);
  if (!changed.length) return { saved: [] as number[] };

  const byId = new Map(fixtures.map((f) => [f.id, f]));
  const pos = new Map(boot.elements.map((e) => [e.id, POSITIONS[e.element_type - 1] as Position]));
  const ids = boot.elements.filter((e) => e.minutes > 0).map((e) => e.id); // no minutes means no stats to save
  const history: FplHistory[] = [];
  const queue = [...ids];
  await Promise.all([1, 2, 3].map(async () => { for (let id = queue.shift(); id != null; id = queue.shift()) history.push(...(await fpl.history(id))); }));

  // A postponed match can move to another gameweek, so use the fixture list's gameweek.
  const rows = history.filter((h) => { const f = byId.get(h.fixture); return f?.event != null && changed.includes(f.event); }).map((h) => {
    const f = byId.get(h.fixture)!;
    return {
      player_id: h.element, fixture_id: h.fixture, gameweek_id: f.event!, team_id: h.was_home ? f.team_h : f.team_a, opponent_id: h.opponent_team,
      points: h.total_points, minutes: h.minutes, starts: h.starts, goals: h.goals_scored, assists: h.assists, xg: +h.expected_goals, xa: +h.expected_assists,
      clean_sheets: h.clean_sheets, conceded: h.goals_conceded, saves: h.saves, defensive: h.defensive_contribution, bonus: h.bonus,
      yellows: h.yellow_cards, reds: h.red_cards, own_goals: h.own_goals, pens_saved: h.penalties_saved, pens_missed: h.penalties_missed, price: h.value,
    };
  });
  // Our scoring rules should always agree with FPL. If not, the rules have changed and we want to know.
  const mismatches = rows.filter((r) => points(pos.get(r.player_id)!, { ...r, cleanSheets: r.clean_sheets, ownGoals: r.own_goals, pensSaved: r.pens_saved, pensMissed: r.pens_missed }) !== r.points).length;
  await sql.begin(async (t) => {
    const tx = t as unknown as Sql;
    await upsert(tx, 'player_gameweeks', ['player_id', 'fixture_id'], rows);
    for (const gw of changed) await tx`update deadline.gameweeks set results = ${done.get(gw)!} where id = ${gw}`;
  });
  return { saved: changed, rows: rows.length, scoringMismatches: mismatches };
}

async function saveForecast(sql: Sql, boot: Bootstrap, dataAt: Date) {
  const next = boot.events.find((e) => e.is_next);
  if (!next) return null; // season over
  const [{ through }] = await sql`select coalesce(max(id), 0)::int as through from deadline.gameweeks where results is not null and id < ${next.id}`;
  const rows = await sql`select player_id, gameweek_id, fixture_id, team_id, opponent_id, minutes, starts, xg, xa, bonus, saves, defensive, yellows from deadline.player_gameweeks where gameweek_id <= ${through}`;
  const fixtures = await sql`select id, gameweek_id, home_id, away_id from deadline.fixtures`;
  const weeks = Math.min(WEEKS, 38 - next.id + 1);
  const out = forecast({
    players: boot.elements.map((e) => ({ id: e.id, teamId: e.team, pos: POSITIONS[e.element_type - 1], price: e.now_cost, status: e.status, chanceNext: e.chance_of_playing_next_round })),
    rows: rows.map((r) => ({ playerId: r.player_id, gw: r.gameweek_id, fixtureId: r.fixture_id, teamId: r.team_id, opponentId: r.opponent_id, minutes: r.minutes, starts: r.starts, xg: r.xg, xa: r.xa, bonus: r.bonus, saves: r.saves, defensive: r.defensive, yellows: r.yellows })),
    fixtures: fixtures.map((f) => ({ id: f.id, gw: f.gameweek_id, homeId: f.home_id, awayId: f.away_id })),
    throughGw: through, fromGw: next.id, weeks, useAvailability: true,
  });
  const predictions = boot.elements.flatMap((e) => out.get(e.id)!.map((xpts, i) => ({
    player_id: e.id, gameweek_id: next.id + i, xpts, fpl_xpts: i === 0 && e.ep_next != null ? +e.ep_next : null, price: e.now_cost, status: e.status, chance_next: e.chance_of_playing_next_round,
  })));
  if (predictions.some((p) => !Number.isFinite(p.xpts))) throw new Error('The forecast produced an invalid number, so it was not saved');
  // One transaction: a forecast is saved whole, before the deadline, or not at all.
  return sql.begin(async (t) => {
    const tx = t as unknown as Sql;
    const [s] = await tx`insert into deadline.snapshots (gameweek_id, data_at, through_gameweek, model_version) values (${next.id}, ${dataAt}, ${through}, ${MODEL_VERSION}) returning id`;
    for (let i = 0; i < predictions.length; i += 1000) await tx`insert into deadline.predictions ${tx(predictions.slice(i, i + 1000).map((p) => ({ snapshot_id: s.id, ...p })))}`;
    return { id: Number(s.id), gameweek: next.id, through, rows: predictions.length };
  });
}
