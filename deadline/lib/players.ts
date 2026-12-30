import type { Position } from './seasons/2026-27';

export type PlayerRow = {
  id: number; name: string; fullName: string; team: string; pos: Position; price: number; points: number; form: number; x1: number; x5: number;
  goals: number; xg: number; assists: number; xa: number; minutes: number; cleanSheets: number; defensive: number; bonus: number; owned: number;
  status: string; news: string; chance: number | null; starts: number; conceded: number; saves: number; yellows: number; reds: number; ppg: number; fplNext: number | null;
};
export type Ticker = Record<string, { t: string; d: number }[][]>;

const f1 = (v: number) => v.toFixed(1), whole = (v: number) => String(v);
const signed = (v: number) => (v > 0.05 ? '+' : v < -0.05 ? '−' : '') + Math.abs(v).toFixed(1);
export const STATS = {
  price: { label: 'Price', get: (p: PlayerRow) => p.price, show: (v: number) => `£${v.toFixed(1)}m` },
  points: { label: 'Points', get: (p: PlayerRow) => p.points, show: whole },
  form: { label: 'Form', get: (p: PlayerRow) => p.form, show: f1 },
  x1: { label: 'xPts next', get: (p: PlayerRow) => p.x1, show: f1 },
  x5: { label: 'xPts 5 wks', get: (p: PlayerRow) => p.x5, show: f1 },
  goals: { label: 'Goals', get: (p: PlayerRow) => p.goals, show: whole },
  xg: { label: 'xG', get: (p: PlayerRow) => p.xg, show: f1 },
  assists: { label: 'Assists', get: (p: PlayerRow) => p.assists, show: whole },
  xa: { label: 'xA', get: (p: PlayerRow) => p.xa, show: f1 },
  minutes: { label: 'Minutes', get: (p: PlayerRow) => p.minutes, show: whole },
  cleanSheets: { label: 'Clean sheets', get: (p: PlayerRow) => p.cleanSheets, show: whole },
  defensive: { label: 'Def. actions', get: (p: PlayerRow) => p.defensive, show: whole },
  bonus: { label: 'Bonus', get: (p: PlayerRow) => p.bonus, show: whole },
  owned: { label: 'Owned %', get: (p: PlayerRow) => p.owned, show: f1 },
  value: { label: 'Pts per £m', get: (p: PlayerRow) => p.points / p.price, show: f1 },
  xgi: { label: 'xG+xA per 90', get: (p: PlayerRow) => ((p.xg + p.xa) / p.minutes) * 90, show: (v: number) => v.toFixed(2) },
  diff: { label: 'Goals vs xG', get: (p: PlayerRow) => p.goals - p.xg, show: signed },
};
export type StatKey = keyof typeof STATS;
export type SortKey = StatKey | 'name';
export const FLAGS: Record<string, string> = { i: 'Injured', d: 'Doubt', s: 'Banned', u: 'Out', n: 'Out' };

const plain = (t: string) => t.toLowerCase().replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ð/g, 'd').replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function filterPlayers(list: PlayerRow[], q: string, pos: string, max: number) {
  const s = plain(q.trim());
  return list.filter((p) => (pos === 'All' || p.pos === pos) && p.price <= max + 1e-9 && (!s || plain(p.name).includes(s) || plain(p.fullName).includes(s) || plain(p.team).includes(s)));
}
export function sortPlayers(list: PlayerRow[], key: SortKey, dir: 1 | -1) {
  return [...list].sort((a, b) => dir * (key === 'name' ? a.name.localeCompare(b.name) : STATS[key].get(a) - STATS[key].get(b)) || a.id - b.id);
}

/** Every stat for the given rows, ready for Excel or Google Sheets. */
export function toCsv(list: PlayerRow[], ticker: Ticker, gameweek: number, weeks: number): string {
  // A leading apostrophe stops spreadsheets running text as a formula.
  const text = (s: string) => `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  const n = (v: number | null, d = 2) => (v == null ? '' : String(+v.toFixed(d)));
  const head = ['Player', 'Full name', 'Club', 'Position', 'Price (£m)', 'Points', 'Points per game', 'Form', `xPts GW${gameweek}`, `xPts next ${weeks} GWs`, `FPL forecast GW${gameweek}`,
    'Goals', 'xG', 'Goals vs xG', 'Assists', 'xA', 'xG+xA per 90', 'Minutes', 'Starts', 'Clean sheets', 'Goals conceded', 'Saves', 'Defensive actions', 'Bonus', 'Yellow cards', 'Red cards',
    'Points per £m', 'Owned %', 'Status', 'Chance of playing next (%)', 'News', ...Array.from({ length: weeks }, (_, i) => `GW${gameweek + i}`)];
  const rows = list.map((p) => [text(p.name), text(p.fullName), p.team, p.pos, n(p.price), n(p.points), n(p.ppg), n(p.form), n(p.x1), n(p.x5), n(p.fplNext),
    n(p.goals), n(p.xg), n(p.goals - p.xg), n(p.assists), n(p.xa), n(STATS.xgi.get(p)), n(p.minutes), n(p.starts), n(p.cleanSheets), n(p.conceded), n(p.saves), n(p.defensive), n(p.bonus), n(p.yellows), n(p.reds),
    n(STATS.value.get(p)), n(p.owned), FLAGS[p.status] ?? 'Available', n(p.chance), text(p.news),
    ...(ticker[p.team] ?? Array.from({ length: weeks }, () => [])).map((g) => text(g.length ? g.map((f) => `${f.t.toUpperCase()} (${f.t === f.t.toUpperCase() ? 'H' : 'A'})`).join(' + ') : 'No game'))]);
  return '\uFEFF' + [head.map(text), ...rows].map((r) => r.join(',')).join('\r\n') + '\r\n';
}
