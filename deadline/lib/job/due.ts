const MIN = 60_000, HOUR = 60 * MIN;

/** Is a refresh due? Every 6 hours normally, hourly in the last 6 hours, every tick in the last 90 minutes. */
export function refreshDue(now: Date, lastData: Date | null, nextDeadline: Date | null): boolean {
  if (!lastData) return true;
  const age = now.getTime() - lastData.getTime();
  const left = nextDeadline ? nextDeadline.getTime() - now.getTime() : Infinity;
  if (left <= 0) return true; // the deadline we know about has passed, so find the next one
  const every = left <= 1.5 * HOUR ? 10 * MIN : left <= 6 * HOUR ? HOUR : 6 * HOUR;
  return age >= every - 5 * MIN; // timers run a little early or late
}
