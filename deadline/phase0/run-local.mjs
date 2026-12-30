// FPL_ENTRY_ID=<team id> node run-local.mjs
import { runChecks } from './index.mjs';
const r = await runChecks(process.env.FPL_ENTRY_ID);
console.table(r.rows);
console.log(`${r.passed} of ${r.total} work. Next gameweek picks hidden: ${r.nextPicksHidden}`);
