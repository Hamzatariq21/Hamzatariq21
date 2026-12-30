'use client';
import { useMemo, useState } from 'react';
import { filterPlayers, FLAGS, sortPlayers, STATS, toCsv, type PlayerRow, type SortKey, type StatKey, type Ticker } from '@/lib/players';

type View = 'over' | 'att' | 'def' | 'plot';
const VIEWS: [View, string][] = [['over', 'Overview'], ['att', 'Attack'], ['def', 'Defence and value'], ['plot', 'Goals vs xG']];
const COLUMNS: Record<Exclude<View, 'plot'>, StatKey[]> = {
  over: ['price', 'points', 'form', 'x1', 'x5', 'xg', 'xa', 'owned'],
  att: ['price', 'x5', 'goals', 'xg', 'diff', 'assists', 'xa', 'xgi', 'minutes'],
  def: ['price', 'points', 'x5', 'cleanSheets', 'defensive', 'bonus', 'minutes', 'value', 'owned'],
};
const FIRST_SORT: Record<View, SortKey> = { over: 'x5', att: 'xg', def: 'points', plot: 'x5' };
const POSITIONS = [['All', 'All'], ['GKP', 'Keepers'], ['DEF', 'Defenders'], ['MID', 'Midfielders'], ['FWD', 'Forwards']];
const COMPARE: StatKey[] = ['price', 'x1', 'x5', 'xg', 'diff', 'xgi', 'owned'];
const PAGE = 20, MAX_COMPARE = 4;

export function Players({ players, ticker, gameweek, weeks }: { players: PlayerRow[]; ticker: Ticker; gameweek: number; weeks: number }) {
  const top = useMemo(() => Math.max(5, Math.ceil(Math.max(...players.map((p) => p.price)) * 2) / 2), [players]);
  const [view, setView] = useState<View>('over');
  const [q, setQ] = useState('');
  const [pos, setPos] = useState('All');
  const [max, setMax] = useState(top);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'x5', dir: -1 });
  const [shown, setShown] = useState(PAGE);
  const [stars, setStars] = useState<number[]>([]);

  const found = useMemo(() => filterPlayers(players, q, pos, max), [players, q, pos, max]);
  const rows = useMemo(() => sortPlayers(found, sort.key, sort.dir), [found, sort]);
  const starred = stars.map((id) => players.find((p) => p.id === id)).filter((p) => p != null);
  const label = (k: StatKey) => (k === 'x5' ? `xPts ${weeks} wks` : STATS[k].label);
  const pick = (v: View) => { setView(v); setShown(PAGE); setSort({ key: FIRST_SORT[v], dir: -1 }); };
  const sortBy = (key: SortKey) => { setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' ? 1 : -1 })); setShown(PAGE); };
  const star = (id: number) => setStars((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-MAX_COMPARE)));
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows, ticker, gameweek, weeks)], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `players-gw${gameweek}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <div className="title-row">
        <h1>Every player, every number</h1>
        <div className="switch" role="group" aria-label="Stat view">
          {VIEWS.map(([k, l]) => <button key={k} aria-pressed={view === k} onClick={() => pick(k)}>{l}</button>)}
        </div>
      </div>

      <section className="card filters" aria-label="Filters">
        <label className="field grow">Player or club
          <input type="search" value={q} placeholder="Try Isak or ARS" onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} />
        </label>
        <div className="chips" role="group" aria-label="Position">
          {POSITIONS.map(([k, l]) => <button key={k} aria-pressed={pos === k} onClick={() => { setPos(k); setShown(PAGE); }}>{l}</button>)}
        </div>
        <label className="field price">Up to £{max.toFixed(1)}m
          <input type="range" min={4} max={top} step={0.5} value={max} aria-valuetext={`£${max.toFixed(1)}m`} onChange={(e) => { setMax(+e.target.value); setShown(PAGE); }} />
        </label>
      </section>

      {starred.length > 1 && (
        <section className="card" aria-labelledby="compare">
          <div className="between"><h2 id="compare">Compare</h2><span className="muted">Star up to 4 players in the table. The best figure in each row is blue.</span></div>
          <div className="scroll" tabIndex={0} role="region" aria-label="Player comparison">
            <table className="compare">
              <thead><tr><td />{starred.map((p) => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead>
              <tbody>{COMPARE.map((k) => {
                const vals = starred.map(STATS[k].get), best = k === 'diff' || k === 'owned' ? null : k === 'price' ? Math.min(...vals) : Math.max(...vals);
                return <tr key={k}><th scope="row">{label(k)}</th>{starred.map((p, i) => <td key={p.id} className={best !== null && STATS[k].show(vals[i]) === STATS[k].show(best) ? 'best' : ''}>{STATS[k].show(vals[i])}</td>)}</tr>;
              })}</tbody>
            </table>
          </div>
        </section>
      )}

      {view === 'plot' ? <Plot players={found} /> : (
        <section className="card table-card" aria-label="Players">
          <div className="between">
            <span className="count" role="status">{found.length} players with 90+ minutes. Pick a heading to sort.{starred.length < 2 ? ' Star 2 or more to compare them.' : ''}</span>
            <button className="secondary" onClick={download} disabled={!found.length}>Download CSV</button>
          </div>
          {found.length ? (
            <div className="scroll" tabIndex={0} role="region" aria-label="Player table">
              <table className="players">
                <thead><tr>
                  {(['name', ...COLUMNS[view]] as SortKey[]).map((k) => (
                    <th key={k} scope="col" aria-sort={sort.key === k ? (sort.dir < 0 ? 'descending' : 'ascending') : undefined}>
                      <button onClick={() => sortBy(k)}>{k === 'name' ? 'Player' : label(k)}{sort.key === k && <span aria-hidden="true">{sort.dir < 0 ? ' ↓' : ' ↑'}</span>}</button>
                    </th>
                  ))}
                  {view === 'over' && <th scope="col" className="fx-head">Next {weeks}</th>}
                </tr></thead>
                <tbody>{rows.slice(0, shown).map((p) => {
                  const on = stars.includes(p.id);
                  return (
                    <tr key={p.id}>
                      <th scope="row"><div className="who">
                        <button className="star" aria-pressed={on} aria-label={`Compare ${p.name}`} onClick={() => star(p.id)}>
                          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" strokeWidth="1.6" strokeLinejoin="round"><path d="M10 2l2.4 5 5.6.7-4.1 3.8 1.1 5.5L10 14.3 5 17l1.1-5.5L2 7.7 7.6 7z" /></svg>
                        </button>
                        <span><span className="name">{p.name}</span> <span className="muted">{p.team} {p.pos}</span>{FLAGS[p.status] && <> <span className="flag" title={p.news}>{FLAGS[p.status]}</span></>}</span>
                      </div></th>
                      {COLUMNS[view].map((k) => <td key={k} className={k === sort.key ? 'on' : ''}>{STATS[k].show(STATS[k].get(p))}</td>)}
                      {view === 'over' && <td className="fx"><div>{(ticker[p.team] ?? []).map((g, i) => (
                        <span key={i} className="slot">{g.length ? g.map((f, j) => <span key={j} className={`d${f.d}`}>{f.t}</span>) : <span className="blank" title={`No game in Gameweek ${gameweek + i}`}>none</span>}</span>
                      ))}</div></td>}
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          ) : <p className="none">No players match. Raise the price or clear the search. Players need 90 minutes this season to appear.</p>}
          {rows.length > shown && <button className="secondary more" onClick={() => setShown(shown + PAGE)}>Show 20 more</button>}
          {view === 'over' && <p className="note">Fixtures start at Gameweek {gameweek}. Blue is easier, orange is harder, lower case is away.</p>}
        </section>
      )}
    </>
  );
}

function Plot({ players }: { players: PlayerRow[] }) {
  const dots = players.filter((p) => p.xg >= 0.8 || p.goals >= 2);
  if (!dots.length) return <section className="card"><p className="none">No players with enough goals or chances match. Clear the filters to see more.</p></section>;
  const even = (v: number) => Math.max(2, Math.ceil((v + 0.5) / 2) * 2);
  const xMax = even(Math.max(...dots.map((p) => p.xg))), yMax = even(Math.max(...dots.map((p) => p.goals)));
  const kind = (p: PlayerRow) => (p.goals - p.xg >= 1.5 ? 'hot' : p.xg - p.goals >= 1 ? 'due' : 'ok');
  const at = (p: PlayerRow) => ({ left: `${(p.xg / xMax) * 100}%`, bottom: `${(p.goals / yMax) * 100}%` });
  // Name the most notable players, skipping any label that would sit on top of another label or dot.
  const placed: PlayerRow[] = [];
  for (const p of [...dots].sort((a, b) => Math.abs(b.goals - b.xg) + b.goals / 4 - Math.abs(a.goals - a.xg) - a.goals / 4)) {
    const big = p.goals >= 6 || p.goals - p.xg >= 2.4 || p.xg - p.goals >= 1.9;
    const side = p.xg / xMax > 0.8 ? -1 : 1;
    const covers = dots.some((o) => o !== p && Math.abs(o.goals - p.goals) / yMax < 0.02 && (o.xg - p.xg) * side >= 0 && ((o.xg - p.xg) * side) / xMax < 0.08);
    if (big && !covers && !placed.some((o) => Math.abs(o.xg - p.xg) / xMax < 0.13 && Math.abs(o.goals - p.goals) / yMax < 0.045)) placed.push(p);
  }
  return (
    <section className="card">
      <h2>Who is due more goals, and who is running hot</h2>
      <p className="muted">On the line, goals match chances. Below it, a player is due more. Above it, expect a slowdown.</p>
      <div className="plot">
        <div className="y-name">Goals scored</div>
        <div className="area" role="img" aria-label={`Goals against expected goals for ${dots.length} players. The Attack view lists the same numbers.`}>
          <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={`M0 100 L${100} ${100 - (xMax / yMax) * 100}`} stroke="#8796A9" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" fill="none" /></svg>
          <span className="tick" style={{ top: 0 }}>{yMax}</span><span className="tick" style={{ bottom: '50%', marginBottom: -10 }}>{yMax / 2}</span>
          {dots.map((p) => <span key={p.id} className={`dot ${kind(p)}`} title={`${p.name}: ${p.goals} goals, ${p.xg.toFixed(1)} xG`} style={at(p)} />)}
          {placed.map((p) => <span key={p.id} className={`dot-name ${kind(p)}${p.xg / xMax > 0.8 ? ' flip' : ''}`} style={at(p)}>{p.name}</span>)}
        </div>
        <span /><div className="x-axis"><span>0</span><span className="x-name">Expected goals (xG)</span><span>{xMax}</span></div>
      </div>
      <div className="legend"><span><i className="due" /> Due more goals</span><span><i className="hot" /> Running hot</span><span><i className="ok" /> About right</span></div>
      <p className="note">The Attack view lists these numbers for every player.</p>
    </section>
  );
}
