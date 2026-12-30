import { sameSecret } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { liveFpl } from '@/lib/fpl';
import { runJob } from '@/lib/job/run';

export const maxDuration = 300;

export async function POST(req: Request) {
  const given = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!sameSecret(given, process.env.CRON_SECRET)) return Response.json({ error: 'Not allowed' }, { status: 401 });
  const result = await runJob(db(), liveFpl, { source: 'vercel' });
  return Response.json(result, { status: result.status === 'failed' ? 502 : 200 });
}
