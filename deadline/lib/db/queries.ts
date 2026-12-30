import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, validSession } from '@/lib/auth';
import type { PlayerRow, Ticker } from '@/lib/players';
import { db } from './client';

/** Every read goes through this, so data is never served without a login. */
const requireLogin = cache(async () => { if (!validSession((await cookies()).get(COOKIE)?.value)) redirect('/login'); });

export const getStatus = cache(async () => {
  await requireLogin();
  const sql = db();
  const [[next], [ok], [last]] = await Promise.all([
    sql`select id, deadline from deadline.gameweeks where deadline > now() order by deadline limit 1`,
    sql`select max(data_at) as at from deadline.job_runs where status = 'ok'`,
    sql`select status from deadline.job_runs where status in ('ok', 'failed') order by started_at desc limit 1`,
  ]);
  return {
    next: next ? { id: next.id as number, deadline: (next.deadline as Date).toISOString() } : null,
    updatedAt: ok.at ? (ok.at as Date).toISOString() : null, lastFailed: last?.status === 'failed',
  };
});

export async function getPlayers() {
  await requireLogin();
  const sql = db();
  const [snap] = await sql`select id, gameweek_id from deadline.snapshots order by created_at desc, id desc limit 1`;
  if (!snap) return null;
  const [rows, fixtures] = await Promise.all([
    sql`select p.*, t.short_name as team, x.next, x.total, x.weeks from deadline.players p join deadline.teams t on t.id = p.team_id
      join (select player_id, sum(xpts) as total, sum(xpts) filter (where gameweek_id = ${snap.gameweek_id}) as next, count(*)::int as weeks
            from deadline.predictions where snapshot_id = ${snap.id} group by player_id) x on x.player_id = p.id
      where not p.removed and p.minutes >= 90 order by x.total desc`,
    sql`select f.gameweek_id as gw, h.short_name as home, a.short_name as away, f.home_difficulty as hd, f.away_difficulty as ad from deadline.fixtures f
      join deadline.teams h on h.id = f.home_id join deadline.teams a on a.id = f.away_id
      where f.gameweek_id between ${snap.gameweek_id} and ${snap.gameweek_id + 4} order by f.gameweek_id, f.kickoff`,
  ]);
  const weeks: number = rows[0]?.weeks ?? 0;
  const ticker: Ticker = {};
  const slot = (team: string, gw: number) => ((ticker[team] ??= Array.from({ length: weeks }, () => []))[gw - snap.gameweek_id]);
  for (const f of fixtures) {
    slot(f.home, f.gw)?.push({ t: f.away, d: f.hd });
    slot(f.away, f.gw)?.push({ t: f.home.toLowerCase(), d: f.ad });
  }
  const players: PlayerRow[] = rows.map((r) => ({
    id: r.id, name: r.name, fullName: r.full_name, team: r.team, pos: r.position, price: r.price / 10, points: r.points, form: r.form, x1: r.next, x5: r.total,
    goals: r.goals, xg: r.xg, assists: r.assists, xa: r.xa, minutes: r.minutes, cleanSheets: r.clean_sheets, defensive: r.defensive, bonus: r.bonus, owned: r.owned,
    status: r.status, news: r.news, chance: r.chance_next, starts: r.starts, conceded: r.conceded, saves: r.saves, yellows: r.yellows, reds: r.reds, ppg: r.points_per_game, fplNext: r.fpl_next,
  }));
  return { players, ticker, gameweek: snap.gameweek_id as number, weeks };
}
