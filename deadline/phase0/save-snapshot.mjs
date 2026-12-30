// Saves FPL's public player and fixture data before a deadline, so a fair forecast can be rebuilt later.
// Usage: node save-snapshot.mjs <gameweek>. Never overwrites a copy, and never saves one after the deadline.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const BASE = 'https://fantasy.premierleague.com/api';
const gw = Number(process.argv[2]);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) {
  for (let i = 0; i < 4; i++) {
    if (i) await pause(2000 * 2 ** i);
    try {
      const res = await fetch(BASE + path, { signal: AbortSignal.timeout(20000) });
      if (res.ok) return await res.text();
      console.log(`${path} answered ${res.status}`);
    } catch (e) { console.log(`${path} ${e}`); }
  }
  throw new Error(`Could not read ${path}`);
}
const text = { 'bootstrap-static': await get('/bootstrap-static/'), fixtures: await get('/fixtures/') };
const savedAt = new Date();
const boot = JSON.parse(text['bootstrap-static']);
const fixtures = JSON.parse(text.fixtures);
const event = boot.events.find((e) => e.id === gw);
if (!event) throw new Error(`No Gameweek ${gw}`);
if (savedAt >= new Date(event.deadline_time)) throw new Error(`Gameweek ${gw} deadline has passed, nothing saved`);
if (!event.is_next) throw new Error(`Gameweek ${gw} is not the next one, so ep_next would be for another week`);
if (boot.elements.length < 400 || boot.elements.some((p) => p.ep_next == null) || fixtures.length !== 380) throw new Error('Unexpected data, nothing saved');
const dir = new URL(`../data/snapshots/gw${gw}/${savedAt.toISOString().slice(0, 16).replace(':', '')}Z/`, import.meta.url);
mkdirSync(new URL('..', dir), { recursive: true });
mkdirSync(dir); // fails if it exists, so a saved copy is never replaced
const files = {};
for (const [name, body] of Object.entries(text)) {
  const file = new URL(`${name}.json.gz`, dir);
  writeFileSync(file, gzipSync(body));
  if (gunzipSync(readFileSync(file)).toString() !== body) throw new Error(`${name} did not save correctly`);
  files[name] = createHash('sha256').update(body).digest('hex');
}
const meta = { gameweek: gw, savedAt: savedAt.toISOString(), deadline: event.deadline_time, players: boot.elements.length, withForecast: boot.elements.filter((p) => Number(p.ep_next) > 0).length, sha256: files };
writeFileSync(new URL('meta.json', dir), JSON.stringify(meta, null, 2) + '\n');
console.log(meta);
