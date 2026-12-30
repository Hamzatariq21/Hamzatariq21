import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, validSession } from '@/lib/auth';

export function proxy(req: NextRequest) {
  if (validSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL('/login', req.url));
}
// The job route checks its own secret.
export const config = { matcher: ['/((?!login|api/cron|_next/static|_next/image|icon.svg).*)'] };
