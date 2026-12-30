import { readFileSync } from 'node:fs';
import { POSITIONS } from '@/lib/seasons/2026-27';
import type { ModelFixture, ModelPlayer, ModelRow } from '@/lib/forecast';
import { readCsv } from './csv';

export const merged = readCsv('merged_gw.csv');
export const raw = readCsv('players_raw.csv');
export const posOf = new Map(raw.map((p) => [+p.id, POSITIONS[+p.element_type - 1]]));
export const golden = JSON.parse(readFileSync(new URL('../../reference/golden.json', import.meta.url), 'utf8'));
const fx = readCsv('fixtures.csv');
export const fixtures: ModelFixture[] = fx.map((f) => ({ id: +f.id, gw: f.event ? +f.event : null, homeId: +f.team_h, awayId: +f.team_a }));
const fxById = new Map(fixtures.map((f) => [f.id, f]));
const lastPrice = new Map(merged.map((r) => [+r.element, +r.value]));
export const players: ModelPlayer[] = raw.map((p) => ({
  id: +p.id, teamId: +p.team, pos: posOf.get(+p.id)!, price: lastPrice.get(+p.id) ?? +p.now_cost, status: p.status,
  chanceNext: p.chance_of_playing_next_round === '' || p.chance_of_playing_next_round === 'None' ? null : +p.chance_of_playing_next_round,
}));
export const rows: ModelRow[] = merged.map((r) => {
  const f = fxById.get(+r.fixture)!;
  return {
    playerId: +r.element, gw: +r.GW, fixtureId: +r.fixture, teamId: r.was_home === 'True' ? f.homeId : f.awayId, opponentId: +r.opponent_team,
    minutes: +r.minutes, starts: +r.starts, xg: +r.expected_goals, xa: +r.expected_assists, bonus: +r.bonus, saves: +r.saves,
    defensive: +r.defensive_contribution, yellows: +r.yellow_cards,
  };
});
