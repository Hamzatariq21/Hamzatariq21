const parts = (iso: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', ...opts }).format(new Date(iso));
const time = (iso: string) => parts(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** "Fri 1 Jan, 22:30" */
export const dubai = (iso: string) => `${parts(iso, { weekday: 'short' })} ${parts(iso, { day: 'numeric', month: 'short' })}, ${time(iso)}`;
/** "Fri 22:30" */
export const dubaiShort = (iso: string) => `${parts(iso, { weekday: 'short' })} ${time(iso)}`;
export function ago(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  return m < 1 ? 'just now' : m < 60 ? say(m, 'minute') : m < 48 * 60 ? say(Math.floor(m / 60), 'hour') : say(Math.floor(m / 1440), 'day');
}
export const STALE_HOURS = 12;
