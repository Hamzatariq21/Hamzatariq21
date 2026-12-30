// Phase 0 only: calls every FPL endpoint the app needs and reports what came back.
// Used by the temporary test page on Vercel (default export) and by run-local.mjs.
const BASE = 'https://fantasy.premierleague.com/api';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(name, path, shape) {
  const start = Date.now();
  const row = { name, status: 0, ok: false, kb: 0, ms: 0, tries: 0, note: '' };
  let data = null;
  for (let i = 0; i < 3 && !data; i++) {
    if (i) await pause(1000 * 2 ** i);
    row.tries = i + 1;
    try {
      const res = await fetch(BASE + path, { signal: AbortSignal.timeout(10000), cache: 'no-store' });
      const text = await res.text();
      row.status = res.status;
      row.kb = Math.round(text.length / 1024);
      if (!res.ok) { row.note = text.slice(0, 120); if (res.status === 404) break; continue; }
      data = JSON.parse(text);
    } catch (e) { row.note = String(e).slice(0, 120); }
  }
  row.ms = Date.now() - start;
  row.ok = !!data && !!shape(data);
  if (data && !row.ok) row.note = 'Answered, but not in the expected shape';
  await pause(250);
  return [row, data];
}

export async function runChecks(entry) {
  const rows = [];
  const get = async (...a) => { const [row, data] = await call(...a); rows.push(row); return data; };
  const boot = await get('Players and gameweeks', '/bootstrap-static/', (d) => d.elements.length > 400 && d.teams.length === 20 && d.events.length === 38 && 'ep_next' in d.elements[0]);
  const gw = boot?.events.find((e) => e.is_current)?.id ?? 1;
  const next = boot?.events.find((e) => e.is_next)?.id;
  await get('Fixtures', '/fixtures/', (d) => d.length === 380 && 'team_h_difficulty' in d[0]);
  await get('One player', '/element-summary/1/', (d) => d.history && d.fixtures);
  await get('Live points', `/event/${gw}/live/`, (d) => d.elements.length > 400 && 'total_points' in d.elements[0].stats);
  const team = await get('Team details', `/entry/${entry}/`, (d) => String(d.id) === String(entry) && d.leagues.classic);
  await get('Team history', `/entry/${entry}/history/`, (d) => d.current && d.chips);
  await get('Transfers', `/entry/${entry}/transfers/`, Array.isArray);
  await get('Team picks', `/entry/${entry}/event/${gw}/picks/`, (d) => d.picks.length === 15);
  const league = team?.leagues.classic.find((l) => l.league_type === 'x')?.id ?? 314;
  await get('League table', `/leagues-classic/${league}/standings/`, (d) => d.standings.results.length > 0);
  // Picks for the next gameweek must be hidden, so 404 is the expected answer here.
  let hidden = null;
  if (next) { const [r] = await call('x', `/entry/${entry}/event/${next}/picks/`, () => true); hidden = r.status === 404; }
  return { at: new Date().toISOString(), region: process.env.VERCEL_REGION ?? 'local', gw, passed: rows.filter((r) => r.ok).length, total: rows.length, nextPicksHidden: hidden, rows };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export default async function handler(req, res) {
  const r = await runChecks(process.env.FPL_ENTRY_ID);
  res.setHeader('cache-control', 'no-store');
  if (req.url.includes('json')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(r)); }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>FPL data check</title>
<body style="font:16px/1.5 sans-serif;max-width:640px;margin:32px auto;padding:0 16px;background:#EDF1F6;color:#101C2E">
<h1>${r.passed} of ${r.total} FPL sources work</h1><p>Checked ${r.at} from server region ${esc(r.region)}, Gameweek ${r.gw}.</p>
<table cellpadding="6" style="background:#fff;width:100%;border-radius:8px"><tr align="left"><th>Source<th>Result<th>Size<th>Time</tr>
${r.rows.map((x) => `<tr><td>${esc(x.name)}<td>${x.ok ? 'Works' : 'Failed'} (${x.status}) ${esc(x.note)}<td>${x.kb} KB<td>${x.ms} ms</tr>`).join('')}</table></body></html>`);
}
