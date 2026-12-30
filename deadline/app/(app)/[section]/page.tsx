import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Soon } from '@/components/soon';
const SOON: Record<string, [string, string]> = {
  rivals: ['Rivals is not built yet', 'It will compare your team with your mini-league. It comes in Phase 3.'],
  transfers: ['Transfer review is not built yet', 'It will judge your past transfers. It comes in Phase 4.'],
};
type Props = { params: Promise<{ section: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: { rivals: 'Rivals', transfers: 'Transfer review' }[(await params).section] ?? 'Not found' }; }
export default async function Section({ params }: Props) {
  const s = SOON[(await params).section];
  if (!s) notFound();
  return <Soon title={s[0]} text={s[1]} />;
}
