import type { Metadata } from 'next';
import { getPlayers } from '@/lib/db/queries';
import { Players } from './players';
export const metadata: Metadata = { title: 'Players' };
export default async function PlayersPage() {
  const data = await getPlayers();
  if (!data || !data.players.length) return <section className="card empty"><h1>No player data yet</h1><p>The first update from FPL has not finished. Come back in a few minutes.</p></section>;
  return <Players {...data} />;
}
