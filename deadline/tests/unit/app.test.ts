import { afterEach, describe, expect, test, vi } from 'vitest';
import { newSession, sameSecret, validSession } from '@/lib/auth';
import { ago, dubai, dubaiShort } from '@/lib/dates';
import { refreshDue } from '@/lib/job/due';
import { filterPlayers, sortPlayers, toCsv, type PlayerRow } from '@/lib/players';
import { checkBootstrap } from '@/lib/fpl';

const player = (o: Partial<PlayerRow>): PlayerRow => ({ id: 1, name: 'Ødegaard', fullName: 'Martin Ødegaard', team: 'ARS', pos: 'MID', price: 6.7, points: 50, form: 5, x1: 4.9, x5: 23.6, goals: 3, xg: 2.4, assists: 0, xa: 2.5, minutes: 823, cleanSheets: 7, defensive: 44, bonus: 9, owned: 16.5, status: 'a', news: '', chance: null, starts: 9, conceded: 5, saves: 0, yellows: 1, reds: 0, ppg: 5, fplNext: 4.2, ...o });

describe('when a refresh is due', () => {
  const now = new Date('2027-01-01T12:00:00Z'), h = (n: number) => new Date(now.getTime() + n * 3_600_000);
  test.each([
    ['first run', null, h(48), true],
    ['5 hours old, deadline far away', h(-5), h(48), false],
    ['6 hours old, deadline far away', h(-6), h(48), true],
    ['1 hour old, 5 hours to go', h(-1), h(5), true],
    ['30 minutes old, 5 hours to go', h(-0.5), h(5), false],
    ['30 minutes old, 1 hour to go', h(-0.5), h(1), true],
    ['deadline just passed', h(-0.2), h(-0.1), true],
  ])('%s', (_, last, deadline, due) => expect(refreshDue(now, last, deadline)).toBe(due));
});

describe('login', () => {
  afterEach(() => vi.unstubAllEnvs());
  test('accepts only an untampered, unexpired session', () => {
    vi.stubEnv('APP_PASSWORD', 'one');
    const s = newSession();
    expect(validSession(s)).toBe(true);
    expect(validSession(s.replace(/^\d/, '9'))).toBe(false);
    expect(validSession(newSession(0))).toBe(false);
    expect(validSession(undefined)).toBe(false);
    vi.stubEnv('APP_PASSWORD', 'two');
    expect(validSession(s)).toBe(false);
  });
  test('nothing is valid when no password is set', () => {
    vi.stubEnv('APP_PASSWORD', '');
    expect(sameSecret('', process.env.APP_PASSWORD)).toBe(false);
    expect(validSession('9999999999999.x')).toBe(false);
  });
});

test('deadlines are shown in Dubai time', () => {
  expect(dubai('2027-01-01T18:30:00Z')).toBe('Fri 1 Jan, 22:30');
  expect(dubai('2027-01-01T20:30:00Z')).toBe('Sat 2 Jan, 00:30');
  expect(dubaiShort('2027-01-01T18:30:00Z')).toBe('Fri 22:30');
  expect(ago('2027-01-01T10:00:00Z', Date.parse('2027-01-01T12:10:00Z'))).toBe('2 hours ago');
});

describe('players', () => {
  const list = [player({}), player({ id: 2, name: 'Groß', fullName: 'Pascal Groß', team: 'BHA', price: 6.3, x5: 30 }), player({ id: 3, name: '=Bad "x"', fullName: 'Bad X', team: 'MCI', pos: 'FWD', price: 15.8, x5: 38 })];
  test('search ignores accents and matches clubs', () => {
    expect(filterPlayers(list, 'odeg', 'All', 16).map((p) => p.id)).toEqual([1]);
    expect(filterPlayers(list, 'gross', 'All', 16).map((p) => p.id)).toEqual([2]);
    expect(filterPlayers(list, 'mci', 'All', 16).map((p) => p.id)).toEqual([3]);
    expect(filterPlayers(list, '', 'MID', 6.5).map((p) => p.id)).toEqual([2]);
  });
  test('sorts both ways', () => {
    expect(sortPlayers(list, 'x5', -1).map((p) => p.id)).toEqual([3, 2, 1]);
    expect(sortPlayers(list, 'price', 1).map((p) => p.id)).toEqual([2, 1, 3]);
  });
  test('CSV has one value per heading and is safe to open', () => {
    const [head, ...rows] = toCsv(list, { ARS: [[{ t: 'NEW', d: 2 }, { t: 'mci', d: 5 }], []] }, 19, 2).trim().split('\r\n');
    expect(rows).toHaveLength(3);
    expect(head).toContain('"FPL forecast GW19"');
    expect(rows[0]).toContain('"NEW (H) + MCI (A)","No game"');
    expect(rows[2]).toContain(`"'=Bad ""x"""`);
    const cells = (r: string) => r.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.filter((_, i, a) => i < a.length - 1 || a[i] !== '').length;
    expect(new Set([head, ...rows].map(cells)).size).toBe(1);
  });
});

test('a changed FPL response is refused, not saved', () => {
  expect(() => checkBootstrap({ events: [], teams: [], elements: [] })).toThrow('expected shape');
});
