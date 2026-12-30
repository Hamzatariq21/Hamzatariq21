'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, newSession, sameSecret, SESSION_DAYS } from '@/lib/auth';

export async function signIn(_: string, form: FormData): Promise<string> {
  if (!process.env.APP_PASSWORD) return 'The app password has not been set up yet.';
  await new Promise((r) => setTimeout(r, 600)); // slows down guessing
  if (!sameSecret(String(form.get('password') ?? ''), process.env.APP_PASSWORD)) return 'That password is not right. Try again.';
  (await cookies()).set(COOKIE, newSession(), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: SESSION_DAYS * 86_400 });
  redirect('/players');
}
