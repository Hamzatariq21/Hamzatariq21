import type { Metadata } from 'next';
import { LoginForm } from './form';
export const metadata: Metadata = { title: 'Sign in' };
export default function Login() {
  return (
    <main className="login card">
      <h1>Deadline</h1>
      <LoginForm />
    </main>
  );
}
