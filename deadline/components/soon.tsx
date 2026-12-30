import Link from 'next/link';
export function Soon({ title, text }: { title: string; text: string }) {
  return <section className="card empty"><h1>{title}</h1><p>{text}</p><p><Link href="/players">Go to Players</Link></p></section>;
}
