'use client';
import { useEffect, useState } from 'react';
import { ago, STALE_HOURS } from '@/lib/dates';
/** Keeps the age right on a page that is left open. */
export function Updated({ at, now: first, lastFailed }: { at: string; now: number; lastFailed: boolean }) {
  const [now, setNow] = useState(first);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const stale = now - new Date(at).getTime() > STALE_HOURS * 3_600_000;
  if (stale) return <div className="warning" role="status"><strong>This data is old.</strong> It was last updated {ago(at, now)}. Prices, injuries and forecasts may have changed, so check FPL before you act.</div>;
  return <p className="updated">Updated {ago(at, now)}{lastFailed ? '. FPL did not answer the latest check, so this is the last good copy.' : ''}</p>;
}
