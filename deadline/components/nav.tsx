'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
const LINKS = [['/', 'This week', 'This week'], ['/rivals', 'Rivals', 'Rivals'], ['/transfers', 'Transfer review', 'Review'], ['/players', 'Players', 'Players']] as const;
export function Nav({ phone = false }: { phone?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className={phone ? 'nav-phone' : 'nav'}>
      {LINKS.map(([href, long, short]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{phone ? short : long}</Link>)}
    </nav>
  );
}
