// Reads FPL's public data. Server only.
const BASE = 'https://fantasy.premierleague.com/api';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type FplEvent = { id: number; name: string; deadline_time: string; is_current: boolean; is_next: boolean; finished: boolean; data_checked: boolean };
export type FplTeam = { id: number; name: string; short_name: string };
export type FplElement = {
  id: number; web_name: string; first_name: string; second_name: string; team: number; element_type: number; now_cost: number; cost_change_start: number;
  status: string; chance_of_playing_next_round: number | null; news: string; total_points: number; form: string; points_per_game: string; ep_next: string | null;
  selected_by_percent: string; minutes: number; starts: number; goals_scored: number; expected_goals: string; assists: number; expected_assists: string;
  clean_sheets: number; goals_conceded: number; saves: number; defensive_contribution: number; bonus: number; yellow_cards: number; red_cards: number;
};
export type Bootstrap = { events: FplEvent[]; teams: FplTeam[]; elements: FplElement[] };
export type FplFixture = {
  id: number; event: number | null; kickoff_time: string | null; team_h: number; team_a: number; team_h_difficulty: number; team_a_difficulty: number;
  team_h_score: number | null; team_a_score: number | null; finished: boolean; finished_provisional: boolean;
};
export type FplHistory = {
  element: number; fixture: number; round: number; opponent_team: number; was_home: boolean; total_points: number; minutes: number; starts: number;
  goals_scored: number; assists: number; expected_goals: string; expected_assists: string; clean_sheets: number; goals_conceded: number; saves: number;
  defensive_contribution: number; bonus: number; yellow_cards: number; red_cards: number; own_goals: number; penalties_saved: number; penalties_missed: number; value: number;
};
export interface Fpl { bootstrap(): Promise<Bootstrap>; fixtures(): Promise<FplFixture[]>; history(player: number): Promise<FplHistory[]> }

export class FplError extends Error {}

function check(ok: boolean, what: string) { if (!ok) throw new FplError(`FPL's ${what} did not have the expected shape, so nothing was saved`); }
const has = (o: unknown, ...keys: string[]) => !!o && keys.every((k) => (o as Record<string, unknown>)[k] !== undefined);

export function checkBootstrap(d: Bootstrap) {
  check(d?.events?.length === 38 && d.teams?.length === 20 && d.elements?.length > 400, 'player list');
  check(d.events.every((e) => has(e, 'deadline_time', 'is_next', 'data_checked')), 'gameweek list');
  check(d.elements.every((e) => has(e, 'web_name', 'team', 'now_cost', 'status', 'ep_next', 'expected_goals', 'defensive_contribution') && e.element_type >= 1 && e.element_type <= 4), 'player list');
  return d;
}
export function checkFixtures(d: FplFixture[]) {
  check(Array.isArray(d) && d.length >= 380 && d.every((f) => has(f, 'event', 'team_h', 'team_a', 'team_h_difficulty', 'finished_provisional')), 'fixture list');
  return d;
}
function checkHistory(d: { history: FplHistory[] }) {
  check(Array.isArray(d?.history) && d.history.every((h) => has(h, 'fixture', 'round', 'minutes', 'expected_goals', 'defensive_contribution', 'value')), 'player history');
  return d.history;
}

async function get(path: string): Promise<unknown> {
  let problem = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await pause(1000 * 3 ** (attempt - 1)); // 1s, 3s, 9s
    try {
      const res = await fetch(BASE + path, { signal: AbortSignal.timeout(20_000), cache: 'no-store' });
      if (res.ok) return await res.json();
      problem = `error ${res.status}`;
      if (res.status === 404 || res.status === 403) break; // refused or missing: asking again will not help
    } catch (e) { problem = e instanceof Error ? e.message : String(e); }
  }
  throw new FplError(`FPL did not answer ${path} (${problem})`);
}

export const liveFpl: Fpl = {
  bootstrap: async () => checkBootstrap((await get('/bootstrap-static/')) as Bootstrap),
  fixtures: async () => checkFixtures((await get('/fixtures/')) as FplFixture[]),
  history: async (id) => { const h = checkHistory((await get(`/element-summary/${id}/`)) as { history: FplHistory[] }); await pause(120); return h; },
};
