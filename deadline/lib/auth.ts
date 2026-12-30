import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'deadline_session';
export const SESSION_DAYS = 60;
const hash = (s: string) => createHash('sha256').update(s).digest();
export const sameSecret = (given: string, real: string | undefined) => !!real && timingSafeEqual(hash(given), hash(real));

const sign = (expires: number, password: string) => createHmac('sha256', hash(`session:${password}`)).update(String(expires)).digest('base64url');
/** Changing APP_PASSWORD signs everyone out. */
export function newSession(now = Date.now()): string {
  const expires = now + SESSION_DAYS * 86_400_000;
  return `${expires}.${sign(expires, process.env.APP_PASSWORD!)}`;
}
export function validSession(cookie: string | undefined, now = Date.now()): boolean {
  const password = process.env.APP_PASSWORD;
  const [expires, mac] = (cookie ?? '').split('.');
  return !!password && !!mac && Number(expires) > now && sameSecret(mac, sign(Number(expires), password));
}
