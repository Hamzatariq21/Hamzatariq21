import { describe, expect, test } from 'vitest';
import { availability, forecast } from '@/lib/forecast';
import { fixtures, golden, players, rows } from './reference';

const base = { players, rows, fixtures, throughGw: 10, fromGw: 11, useAvailability: true };
const HAALAND = 411, team = players.find((p) => p.id === HAALAND)!.teamId;

describe('forecast', () => {
  test('matches the prototype for every player within 0.1', () => {
    const out = forecast(base);
    let worst = 0, checked = 0;
    for (const p of golden.forecasts) for (const gw of [11, 12, 13, 14, 15]) {
      worst = Math.max(worst, Math.abs(out.get(p.id)![gw - 11] - p.gw[gw])); checked++;
    }
    console.log(`checked ${checked} forecasts, largest difference ${worst.toFixed(4)}`);
    expect(checked).toBe(672 * 5);
    expect(worst).toBeLessThan(0.1);
  });
  test('a blank gameweek scores 0 and a double adds both fixtures', () => {
    const mine = fixtures.find((f) => f.gw === 11 && (f.homeId === team || f.awayId === team))!;
    const normal = forecast(base).get(HAALAND)!;
    const moved = forecast({ ...base, fixtures: fixtures.map((f) => (f === mine ? { ...f, gw: 12 } : f)) }).get(HAALAND)!;
    expect(moved[0]).toBe(0);
    expect(moved[1]).toBeCloseTo(normal[0] + normal[1], 6);
  });
  test('uses nothing from after the cut-off gameweek', () => {
    const early = forecast({ ...base, throughGw: 6, fromGw: 7 });
    const trimmed = forecast({ ...base, rows: rows.filter((r) => r.gw <= 6), throughGw: 6, fromGw: 7 });
    expect(early).toEqual(trimmed);
  });
  test('injuries, bans and doubts reduce the forecast', () => {
    expect(availability({ status: 'i', chanceNext: 0 }, 0)).toBe(0);
    expect(availability({ status: 's', chanceNext: 0 }, 2)).toBe(0);
    expect(availability({ status: 'd', chanceNext: 25 }, 0)).toBe(0.25);
    expect(availability({ status: 'a', chanceNext: null }, 0)).toBe(1);
  });
  test('every number is finite, even with no results yet', () => {
    for (const k of [0, 1, 10]) for (const v of forecast({ ...base, throughGw: k, fromGw: k + 1 }).values()) expect(v.every(Number.isFinite)).toBe(true);
  });
});
