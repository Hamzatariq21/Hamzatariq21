// FPL scoring rules for 2026/27. Add a new file each season.
export type Position = 'GKP' | 'DEF' | 'MID' | 'FWD';
export const POSITIONS: Position[] = ['GKP', 'DEF', 'MID', 'FWD']; // FPL element_type 1 to 4

export const season = {
  name: '2026/27',
  played: 1,
  played60: 2,
  goal: { GKP: 10, DEF: 6, MID: 5, FWD: 4 } as Record<Position, number>,
  assist: 3,
  cleanSheet: { GKP: 4, DEF: 4, MID: 1, FWD: 0 } as Record<Position, number>,
  per2Conceded: { GKP: -1, DEF: -1, MID: 0, FWD: 0 } as Record<Position, number>,
  per3Saves: { GKP: 1, DEF: 0, MID: 0, FWD: 0 } as Record<Position, number>,
  defensive: { points: 2, needed: { GKP: Infinity, DEF: 10, MID: 12, FWD: 12 } as Record<Position, number> },
  penaltySaved: 5,
  penaltyMissed: -2,
  yellow: -1,
  red: -3,
  ownGoal: -2,
};
