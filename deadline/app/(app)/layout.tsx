import { connection } from 'next/server';
import { getStatus } from '@/lib/db/queries';
import { dubai, dubaiShort } from '@/lib/dates';
import { Nav } from '@/components/nav';
import { Updated } from '@/components/updated';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection();
  // If the database is down the page's own error screen explains it, so the header stays simple here.
  const s = await getStatus().catch((e) => { if (e?.digest) throw e; return null; });
  return (
    <>
      <header className="top"><div className="wrap">
        <span className="brand">Deadline</span>
        <Nav />
        {s?.next && <span className="closes">
          <span className="wide"><strong>Gameweek {s.next.id}</strong> closes {dubai(s.next.deadline)} Dubai</span>
          <span className="narrow">GW {s.next.id}, {dubaiShort(s.next.deadline)}</span>
        </span>}
      </div></header>
      <main className="wrap page">
        {s?.updatedAt && <Updated at={s.updatedAt} now={Date.now()} lastFailed={s.lastFailed} />}
        {children}
      </main>
      <Nav phone />
    </>
  );
}
