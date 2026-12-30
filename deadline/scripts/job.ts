// DATABASE_URL=... npm run job [-- --force]
import { db } from '@/lib/db/client';
import { liveFpl } from '@/lib/fpl';
import { runJob } from '@/lib/job/run';
const sql = db();
const r = await runJob(sql, liveFpl, { source: process.env.GITHUB_ACTIONS ? 'github' : 'manual', force: process.argv.includes('--force') });
console.log(JSON.stringify(r));
await sql.end();
if (r.status === 'failed') process.exitCode = 1;
