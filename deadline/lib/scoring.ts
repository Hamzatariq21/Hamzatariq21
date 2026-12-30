import { season, type Position } from './seasons/2026-27';

/** One player's stats in one fixture. */
export type MatchStats = {
  minutes: number; goals: number; assists: number; cleanSheets: number; conceded: number; saves: number;
  defensive: number; bonus: number; yellows: number; reds: number; ownGoals: number; pensSaved: number; pensMissed: number;
};

export const hasDefensivePoints = (pos: Position, defensive: number) => defensive >= season.defensive.needed[pos];

export function points(pos: Position, s: MatchStats): number {
  const total =
    (s.minutes >= 60 ? season.played60 : s.minutes > 0 ? season.played : 0) +
    s.goals * season.goal[pos] + s.assists * season.assist + s.cleanSheets * season.cleanSheet[pos] +
    Math.floor(s.conceded / 2) * season.per2Conceded[pos] + Math.floor(s.saves / 3) * season.per3Saves[pos] +
    (hasDefensivePoints(pos, s.defensive) ? season.defensive.points : 0) +
    s.bonus + s.yellows * season.yellow + s.reds * season.red + s.ownGoals * season.ownGoal +
    s.pensSaved * season.penaltySaved + s.pensMissed * season.penaltyMissed;
  return total === 0 ? 0 : total; // avoid -0
}
