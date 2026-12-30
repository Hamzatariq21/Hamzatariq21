'use client';
import { useActionState } from 'react';
import { signIn } from './actions';
export function LoginForm() {
  const [error, action, pending] = useActionState(signIn, '');
  return (
    <form action={action}>
      <label className="field">Password
        <input type="password" name="password" autoComplete="current-password" required autoFocus aria-describedby="login-error" />
      </label>
      <p id="login-error" role="alert" className="loss">{error}</p>
      <button className="primary" disabled={pending}>{pending ? 'Signing in' : 'Sign in'}</button>
    </form>
  );
}
