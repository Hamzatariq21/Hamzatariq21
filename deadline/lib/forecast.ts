// Expected points (xPts). A port of reference/draft_model.py, plus blank and double gameweeks.
import { season, type Position, POSITIONS } from './seasons/2026-27';
import { hasDefensivePoints } from './scoring';

export const MODEL_VERSION = 'draft-1';

export type ModelPlayer = {
  id: number; teamId: number; pos: Position; price: number; // price in tenths, 75 = £7.5m
  status: string; chanceNext: number | null;
};
export type ModelRow = {
  playerId: number; gw: number; fixtureId: number; teamId: number; opponentId: number;
  minutes: number; starts: number; xg: number; xa: number; bonus: number; saves: number; defensive: number; yellows: number;
};
export type ModelFixture = { id: number; gw: number | null; homeId: number; awayId: number };

export type ForecastInput = {
  players: ModelPlayer[]; rows: ModelRow[]; fixtures: ModelFixture[];
  /** Only results up to and including this gameweek are used. */
  throughGw: number;
  /** First gameweek to forecast. */
  fromGw: number;
  weeks?: number;
  /** Apply injuries and bans. Off when rebuilding old forecasts, because that news is not known. */
  useAvailability: boolean;
};

const PRIOR_GAMES = 4;      // how many average games each team's strength is blended with
const PRIOR_MINUTES = 360;  // how many average minutes each player is blended with
const RECENT = 4;           // gameweeks used to predict minutes
const HOME = 1.1, AWAY = 0.9;
const RATES = ['xg', 'xa', 'bonus', 'saves', 'dc', 'yellows'] as const;
type Rate = (typeof RATES)[number];
const PRICED: Rate[] = ['xg', 'xa', 'bonus']; // dearer players are assumed to do more of these

const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);

/** How much of a forecast to keep, given FPL's news. `weeksAhead` is 0 for the next gameweek. */
export function availability(p: Pick<ModelPlayer, 'status' | 'chanceNext'>, weeksAhead: number): number {
  switch (p.status) {
    case 'd': return weeksAhead === 0 && p.chanceNext != null ? p.chanceNext / 100 : 1;
    case 's': return weeksAhead < 3 ? 0 : 1;
    case 'i': return [0, 0, 0.25, 0.5][weeksAhead] ?? 0.5;
    case 'u': case 'n': return 0;
    default: return 1;
  }
}

/** Returns xPts per player, one number per gameweek starting at fromGw. */
export function forecast(input: ForecastInput): Map<number, number[]> {
  const { players, fixtures, throughGw: k, fromGw, weeks = 5, useAvailability } = input;
  const rows = input.rows.filter((r) => r.gw <= k);
  const byId = new Map(players.map((p) => [p.id, p]));

  // Team strength from expected goals for and against.
  const teamXg = new Map<string, { team: number; opp: number; xg: number }>();
  for (const r of rows) {
    const key = `${r.fixtureId}:${r.teamId}`;
    const t = teamXg.get(key) ?? { team: r.teamId, opp: r.opponentId, xg: 0 };
    t.xg += r.xg;
    teamXg.set(key, t);
  }
  const games = [...teamXg.values()];
  const league = games.length ? games.reduce((a, g) => a + g.xg, 0) / games.length : 1.3;
  const forXg = new Map<number, number>(), forN = new Map<number, number>(), agXg = new Map<number, number>(), agN = new Map<number, number>();
  for (const g of games) { add(forXg, g.team, g.xg); add(forN, g.team, 1); add(agXg, g.opp, g.xg); add(agN, g.opp, 1); }
  const strength = (xg: Map<number, number>, n: Map<number, number>, team: number) =>
    ((xg.get(team) ?? 0) + PRIOR_GAMES * league) / ((n.get(team) ?? 0) + PRIOR_GAMES) / league;
  const attack = (t: number) => strength(forXg, forN, t);
  const defence = (t: number) => strength(agXg, agN, t); // above 1 means they concede more than average

  // Games each team has had recently, so blanks and doubles do not distort minutes.
  const recentGames = new Map<number, number>();
  for (const f of fixtures) if (f.gw != null && f.gw <= k && f.gw > k - RECENT) { add(recentGames, f.homeId, 1); add(recentGames, f.awayId, 1); }

  // Player totals.
  type Agg = Record<Rate, number> & { minutes: number; recentMin: number; recentStarts: number };
  const zero = (): Agg => ({ minutes: 0, recentMin: 0, recentStarts: 0, xg: 0, xa: 0, bonus: 0, saves: 0, dc: 0, yellows: 0 });
  const agg = new Map<number, Agg>();
  for (const r of rows) {
    const p = byId.get(r.playerId);
    if (!p) continue;
    const a = agg.get(r.playerId) ?? zero();
    a.minutes += r.minutes; a.xg += r.xg; a.xa += r.xa; a.bonus += r.bonus; a.saves += r.saves; a.yellows += r.yellows;
    a.dc += hasDefensivePoints(p.pos, r.defensive) ? 1 : 0;
    if (r.gw > k - RECENT) { a.recentMin += r.minutes; a.recentStarts += r.starts; }
    agg.set(r.playerId, a);
  }

  // Averages per position, and the average price of regulars, for players with few minutes.
  const posAvg = new Map<Position, { totals: Agg; price: number }>();
  for (const pos of POSITIONS) {
    const mine = players.filter((p) => p.pos === pos && agg.has(p.id));
    const totals = zero();
    for (const p of mine) { const a = agg.get(p.id)!; totals.minutes += a.minutes; for (const r of RATES) totals[r] += a[r]; }
    const regulars = mine.filter((p) => agg.get(p.id)!.minutes > 90 * k * 0.5);
    posAvg.set(pos, { totals, price: regulars.length ? regulars.reduce((s, p) => s + p.price, 0) / regulars.length : NaN });
  }

  const out = new Map<number, number[]>();
  for (const p of players) {
    const a = agg.get(p.id);
    const week = new Array<number>(weeks).fill(0);
    out.set(p.id, week);
    if (!a) continue;
    const avg = posAvg.get(p.pos)!;
    const priceRatio = Number.isFinite(avg.price) ? p.price / avg.price : 1;
    const per90 = {} as Record<Rate, number>;
    for (const r of RATES) {
      const base = avg.totals.minutes ? (avg.totals[r] / avg.totals.minutes) * 90 : 0;
      const prior = base * (PRICED.includes(r) ? priceRatio ** 1.6 : 1);
      per90[r] = (a[r] * 90 + prior * PRIOR_MINUTES) / (a.minutes + PRIOR_MINUTES);
    }
    const n = recentGames.get(p.teamId) ?? 0;
    const mins = n ? Math.min(90, a.recentMin / n) : 0;
    const share = mins / 90;
    const p60 = n ? Math.min(1, a.recentStarts / n) * 0.93 : 0;

    for (const f of fixtures) {
      if (f.gw == null || f.gw < fromGw || f.gw >= fromGw + weeks) continue;
      const home = f.homeId === p.teamId;
      if (!home && f.awayId !== p.teamId) continue;
      const opp = home ? f.awayId : f.homeId, venue = home ? HOME : AWAY;
      const boost = defence(opp) * venue;
      const oppGoals = league * defence(p.teamId) * attack(opp) * (2 - venue);
      const playing = season.played60 * p60 + (share > 0.05 ? (1 - p60) * 0.6 : 0);
      const attacking = share * (per90.xg * boost * season.goal[p.pos] + per90.xa * boost * season.assist);
      const extras = share * (per90.bonus + per90.dc * season.defensive.points + per90.saves / 3 + per90.yellows * season.yellow);
      const defending = p60 * (season.cleanSheet[p.pos] * Math.exp(-oppGoals) + season.per2Conceded[p.pos] * oppGoals * 0.32);
      week[f.gw - fromGw] += playing + attacking + extras + defending;
    }
    if (useAvailability) for (let i = 0; i < weeks; i++) week[i] *= availability(p, i);
  }
  return out;
}
