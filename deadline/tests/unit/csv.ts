import { readFileSync } from 'node:fs';
/** Small CSV reader that understands quotes. */
export function readCsv(name: string): Record<string, string>[] {
  const text = readFileSync(new URL(`../../reference/data/${name}`, import.meta.url), 'utf8');
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') { rows.at(-1)!.push(cell); cell = ''; if (c === '\n') rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  if (cell) rows.at(-1)!.push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
