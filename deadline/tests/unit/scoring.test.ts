import { expect, test } from 'vitest';
import { points } from '@/lib/scoring';
import { merged, posOf } from './reference';

test('scoring rules reproduce every real player row', () => {
  const wrong = merged.filter((r) => points(posOf.get(+r.element)!, {
    minutes: +r.minutes, goals: +r.goals_scored, assists: +r.assists, cleanSheets: +r.clean_sheets, conceded: +r.goals_conceded, saves: +r.saves,
    defensive: +r.defensive_contribution, bonus: +r.bonus, yellows: +r.yellow_cards, reds: +r.red_cards, ownGoals: +r.own_goals,
    pensSaved: +r.penalties_saved, pensMissed: +r.penalties_missed,
  }) !== +r.total_points);
  expect(merged).toHaveLength(6562);
  expect(wrong).toHaveLength(0);
});
