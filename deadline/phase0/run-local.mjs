// FPL_ENTRY_ID=<team id> node run-local.mjs
// Without a team ID it checks the current overall leader, so public logs never show Hamza's team.
import { runChecks } from './index.mjs';
let entry = process.env.FPL_ENTRY_ID;
if (!entry) {
  const res = await fetch('https://fantasy.premierleague.com/api/leagues-classic/314/standings/');
  console.log(`Finding a team to check: ${res.status}`);
  entry = res.ok ? (await res.json()).standings.results[0].entry : 1;
}
const r = await runChecks(entry);
for (const x of r.rows) console.log(`${x.ok ? 'WORKS ' : 'FAILED'} ${x.status} ${x.name} (${x.kb} KB, ${x.ms} ms, tries ${x.tries}) ${x.note}`);
console.log(`RESULT ${r.at} ${r.passed} of ${r.total} work. Next gameweek picks hidden: ${r.nextPicksHidden}`);
if (r.passed < r.total) process.exitCode = 1;
