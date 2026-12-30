# Deadline: FPL decision tool build plan

This is the plan for Claude Code. Build one phase at a time. At the end of each phase, stop, show Hamza what works, and wait for his go-ahead.

"Deadline" is a working name.

## 1. What we are building

A private web app for one FPL manager. It answers three questions:

1. **This week:** what should I do before the deadline to score the most points, and how do I compare with my mini-league rivals?
2. **Transfer review:** were my past transfers good decisions, and who should I have bought instead?
3. **Players:** what do the numbers say about every player?

**The objective, in order:**

1. Highest total expected points always wins.
2. Rivals only break ties, when two options are within the tie threshold in section 6.

**Not in version 1:** chip planning, price change predictions, making transfers for the user, logging in to FPL, multiple users, notifications.

## 2. Working with Hamza

- He is a product manager and non-technical. Explain choices in plain English and give exact steps for anything he must do himself.
- Do not use em dashes in any app copy, documents or messages. Use commas or full stops.
- Never show made-up data as real. If data is missing or old, say so on the screen.
- If FPL behaves differently from this plan, trust what FPL returns, then update this file.

## 3. What is in this folder

| Path | What it is |
|---|---|
| `PLAN.md` | This file |
| `reference/screens/*.dc.html` | Source of the approved prototype. Copy the layout, wording, colours and behaviour. They will not run on their own |
| `reference/screenshots/*.png` | How the screens should look |
| `reference/draft_model.py` | Working draft of the expected points model. Run it with `python3 reference/draft_model.py` (needs pandas) |
| `reference/data/*.csv` | Real 2026/27 data up to Gameweek 10, from the public `vaastav/Fantasy-Premier-League` GitHub repository |
| `phase0/` | The Phase 0 data check: a local script and the temporary Vercel test page |
| `tests/fixtures/fpl/` | Real FPL responses from 30 December 2026 (Gameweek 18), with managers and private leagues anonymised |
| `reference/golden.json` | The prototype's inputs and correct outputs. Use it for automated tests |

**Real and example data:** the player data is real. The squad, transfers, rivals and league totals in `golden.json` are examples and must never appear in the live app.

## 4. Technology

| Part | Choice | Why |
|---|---|---|
| App | Next.js with TypeScript | One codebase for screens and server work |
| Database | Supabase Postgres | Stores weekly forecasts, which FPL does not keep |
| Hosting | Vercel | Simple deployment |
| Hourly job | GitHub Actions, every 20 minutes. A protected app route is the backup | Deadlines move each week, so a once-a-day job can miss them. FPL blocks some Vercel servers, so the job does not run there (see Phase 0) |
| Tests | Vitest for logic, Playwright for screens | |

Keep the forecast, optimiser and review logic in plain TypeScript under `lib/`, with no database or screen code inside. That makes it easy to test.

**Settings, stored as environment variables:**

- `FPL_ENTRY_ID`, Hamza's team ID. Kept in Vercel settings, not in this file, because the GitHub repository is public
- `APP_PASSWORD` for the private login
- `CRON_SECRET` for the hourly job
- `DATABASE_URL`, the Supabase database connection. Used instead of the Supabase URL and server key so each forecast is saved whole or not at all. It must never reach the browser. It is needed in Vercel and as a GitHub Actions secret

The mini-league is chosen in the app, from the leagues returned for the team ID.

## 5. FPL data

Base URL: `https://fantasy.premierleague.com/api`. It is public but unofficial, so it can change without notice. All calls must come from the server, not the browser.

| Endpoint | Use |
|---|---|
| `/bootstrap-static/` | Players, clubs, gameweeks, deadlines, prices, injuries, `ep_next` |
| `/fixtures/` | Fixtures, difficulty and results |
| `/element-summary/{player}/` | One player's gameweek history |
| `/event/{gw}/live/` | Every player's points and stats in a gameweek |
| `/entry/{team}/` | Team details and its leagues |
| `/entry/{team}/history/` | Points, hits, bank and chips by gameweek |
| `/entry/{team}/transfers/` | Every transfer with prices |
| `/entry/{team}/event/{gw}/picks/` | A team's squad for a gameweek |
| `/leagues-classic/{league}/standings/` | League table, in pages |

**Rules for calling it:** cache responses, leave a short gap between calls, retry with increasing waits, and keep the last good copy. Check each response has the expected shape before saving it. On a failure, keep showing the old data with its age.

### Limits to design around

1. **Rival picks are hidden until the deadline.** Before it, use their last confirmed squad and label it that way. **Confirmed in Phase 0:** FPL answers 404 until the deadline, for the user as well.
2. **Your own transfers this week may also be hidden until the deadline.** Add an "I have already made this move" control so the squad can be corrected by hand. **Confirmed in Phase 0:** FPL returned no open-gameweek transfers for any of 530 managers sampled, so this control is essential.
3. **Selling prices are not public.** Work them out: you keep half of any price rise, rounded down to £0.1m, and take the full price drop. Get buying prices from the transfer list, or the season start price for original players. Let the user correct any price. **Confirmed in Phase 0:** the rule fits all 46 of Hamza's sales so far. Season start price is `now_cost - cost_change_start`. Do not use FPL's team value as the budget, because it uses full market prices.
4. **Free transfers are not given directly.** Work them out from history and chips. They can be saved up to a maximum of 5. Let the user correct the number. **Confirmed in Phase 0:** one is added each week, up to 5, but a week with a Wildcard or Free Hit adds none and keeps what was saved. This matches every hit Hamza has paid.
5. **Free Hit squads are temporary.** After a Free Hit, go back to the squad from the week before, for the user and for rivals. Ignore the transfers made in that week too. FPL still lists them.
6. **Scores can change after the last match.** In 2026/27 they become final at 09:00 UK time the day after the gameweek's last match. Mark reviews as provisional until FPL flags the gameweek as checked (`data_checked` in `/bootstrap-static/`).
7. **Wildcard weeks list every change of mind.** Hamza's Gameweek 4 shows 23 transfers but only 11 players really changed. Compare the squads before and after instead of reading the transfer list.
8. **Chip weeks report 0 transfers** in the history, whatever was done.
9. **Gameweek points in the history are before hits.** The running total is after hits.
10. **Player data can be 5 minutes old,** and up to an hour if FPL is struggling, because FPL caches it.

## 6. The logic

### 6.1 Scoring rules

These reproduce all 6,562 player rows in `reference/data/merged_gw.csv` exactly. Keep that as a permanent test.

| Event | Keeper | Defender | Midfielder | Forward |
|---|---|---|---|---|
| Played, under 60 minutes | 1 | 1 | 1 | 1 |
| Played 60 or more | 2 | 2 | 2 | 2 |
| Goal | 10 | 6 | 5 | 4 |
| Assist | 3 | 3 | 3 | 3 |
| Clean sheet | 4 | 4 | 1 | 0 |
| Every 2 goals conceded | -1 | -1 | 0 | 0 |
| Every 3 saves | 1 | 0 | 0 | 0 |
| Defensive contributions | none | 2 for 10 or more | 2 for 12 or more | 2 for 12 or more |

All positions: penalty save 5, penalty miss -2, yellow card -1, red card -3, own goal -2, plus bonus of 0 to 3.

Keep these in one settings file per season.

### 6.2 Expected points (xPts)

Start by porting `reference/draft_model.py`. For each player and fixture it combines:

- **Minutes:** average of the last 4 gameweeks, and the chance of playing 60 or more
- **Attack:** xG and xA per 90, adjusted for the opponent's defence and home or away
- **Defence:** clean sheet chance from the opponent's expected goals, minus expected goals conceded
- **Extras:** saves, bonus, defensive contributions and cards per 90
- **Availability:** injuries, doubts and bans from FPL
- **Small samples:** players with few minutes are pulled towards the average for their position and price

It must handle blank gameweeks (0 points) and double gameweeks (both fixtures added).

Save FPL's own `ep_next` beside our number for every player, every week.

**How good is the draft?** Not good enough to trust blindly. Tested on Gameweeks 5 to 10, on players who appeared:

- It misses by about 2.0 points per player per gameweek.
- Its correlation with real scores is only about 0.3.

The dataset's own copy of FPL's forecast is blank in Gameweeks 6 to 9, and we cannot confirm the other weeks were captured before kick-off. Do not claim to beat FPL using that data. Compare fairly using our saved forecasts.

**Improve it in this order,** keeping a change only if it helps on gameweeks the model has not seen:

1. Minutes prediction, which is likely the biggest source of error
2. Last season's data for early-season form
3. Separate penalties from open-play xG
4. Tune how strongly small samples are pulled to the average
5. Try a blend of our number and FPL's

Measure average miss, rank correlation, and points from the model's top picks. Also compare against a simple baseline: each player's average points so far.

### 6.3 Best team and transfers

- Pick the highest-scoring legal eleven: 1 keeper, 3 to 5 defenders, 2 to 5 midfielders, 1 to 3 forwards.
- The captain is the highest expected scorer and counts twice. Vice-captain is second.
- Bench: outfield players in order of expected points.
- Squad rules: 2 keepers, 5 defenders, 5 midfielders, 3 forwards, at most 3 per club, within budget.
- Compare no transfer, 1 transfer and 2 transfers over 1, 3 and 5 gameweeks. Default to 5.
- Each transfer beyond the free ones costs 4 points. Show gains after that cost.
- Show the best 5 different options and always include "Make no transfer".
- Search must finish in under 3 seconds. Shortlist players by position first.

**Close calls:** two options are tied when they are within 0.35 points and cost the same. If the user is behind the league leader, prefer the player fewer rivals own. If the user is leading, prefer the player more rivals own. Keep the threshold in settings.

If the best move gains less than 1 point, say it is a coin toss and suggest saving the transfer.

### 6.4 Rival comparison

For each rival, use the same eleven, captain and scoring logic as for the user. Show:

- Expected points for both teams
- Players only the user starts, and players only the rival starts
- Shared players, and any difference in captain
- Forecast league table after the gameweek

Allow switching between "Team as it is" and "With recommended moves". Default to the 10 rivals closest in the table, with a way to choose others.

### 6.5 Transfer review

For each transfer:

- **Net result** = points from the player bought - points from the player sold - hit cost
- **Forecast edge** = forecast for the player bought - forecast for the player sold - hit cost, using only what was known at that deadline
- **Time span:** 3 gameweeks by default, with a switch to all weeks since

| Verdict | Forecast edge | Net result |
|---|---|---|
| Coin toss | Between -1 and +1 | Any |
| Good call | +1 or more | Above 0 |
| Good call, unlucky | +1 or more | 0 or below |
| Lucky | -1 or less | Above 0 |
| Bad call | -1 or less | 0 or below |

**Two alternatives for each transfer.** Both must play the same position, be affordable then, not already be in the squad, and not break the 3-per-club limit:

- **What the numbers favoured:** highest forecast at that deadline
- **Best buy with hindsight:** most actual points over the span

**Special cases:**

- Several transfers in one week: pair players by position, then by price. Share the hit cost equally between the transfers in that week.
- Wildcard: review as one group, old squad against new squad.
- Free Hit: compare that one week only.
- Fewer than 3 gameweeks played since: show "Too early to judge" with the running score.
- Player bought and sold again quickly: count points for the chosen span, and note when he was sold.

**Past transfers:** forecasts before the app existed must be rebuilt from older data and labelled "Rebuilt forecast". Injury news from that time will be missing, so say so.

The "What to learn from this" panel must be generated from real figures. Only show a lesson with at least 3 transfers behind it.

## 7. Database

| Table | Holds |
|---|---|
| `players`, `teams`, `gameweeks`, `fixtures` | Latest FPL reference data |
| `player_gameweeks` | Points and stats per player per fixture |
| `snapshots` | When each forecast was saved, for which gameweek, and the model version |
| `predictions` | Per snapshot, player and future gameweek: our xPts, FPL's number, price, availability |
| `entries` | The user and tracked rivals |
| `entry_picks` | Squad, captain, bank and chip per gameweek |
| `entry_transfers` | Transfers with prices, linked to the snapshot in force |
| `transfer_reviews` | Verdicts and alternatives per transfer and time span |
| `manual_overrides` | The user's corrections to squad, prices and free transfers |
| `job_runs` | What ran, when, and any error |

**Final forecasts are never edited.** The last snapshot before a deadline is locked. Every fair review depends on this.

Turn on row level security for every table and allow access only from the server. All tables live in a private `deadline` schema that Supabase does not expose to browsers.

## 8. The hourly job

One job checks what is due. It can be started by GitHub Actions or by the protected route. Running it twice must be harmless.

1. **Every 6 hours:** refresh players, prices, injuries and fixtures, then update forecasts.
2. **In the last 6 hours before a deadline:** refresh every hour. In the last 90 minutes, refresh on every run. Lock the last forecast saved before the deadline.
3. **After the deadline:** collect picks for the user and rivals.
4. **After FPL finalises scores:** save results, update reviews and update the forecast scorecard.

Show "Updated 2 hours ago" in the app. Show a clear warning if data is over 12 hours old.

## 9. Screens

Follow the prototype. Read each file in `reference/screens/` before building its screen.

| Screen | Must have |
|---|---|
| **This week** | One recommendation as the headline, points gained, who to sell and buy and why, all options ranked, pitch, bench, top 3 captains, forecast accuracy |
| **Rivals** | Forecast table, head-to-head, team toggle, a note on how current rival squads are |
| **Transfer review** | Headline result, verdict counts, transfer list, four-way comparison, lessons |
| **Players** | Search, position and price filters, sortable table, three stat views, compare up to 4, goals vs xG chart, CSV export |
| **Settings** (new) | Team, league, tracked rivals, free transfers, squad and price corrections |

**Changes from the prototype:**

- Remove the orange "Prototype" bar.
- Add the CSV export. It was agreed but is not in the prototype. It exports the filtered rows with every stat.
- Calculate the accuracy figure from real results. The prototype's 2.0 is fixed text.
- Show deadlines in Dubai time.

**Design:** Barlow and Barlow Condensed fonts. Navy `#101C2E`, blue `#1B4DD8` for gains, burnt orange `#A83A08` for losses and rivals, pitch green `#12402F`, page `#EDF1F6`. Do not use FPL or Premier League logos.

**Phone:** every screen must work at 390px wide with no sideways page scrolling. Only the first screen has a phone design, so keep the same bottom menu on the others. Tables may scroll inside their own box.

**Every screen needs:** loading, empty, out-of-date and error states. All controls must work by keyboard.

## 10. Build phases

### Phase 0: Check the data (do this first)

- Call every endpoint in section 5 using Hamza's team ID, first locally and then from a deployed test page. FPL may block some hosting providers, so this decides whether the plan works.
- Save sample responses as test files.
- Confirm the limits in section 5, especially items 1 to 4.

**Done when:** all endpoints work from the deployed page. If they are blocked, stop and give Hamza options before building anything else.

**Result, 30 December 2026: NOT passed. FPL blocks Vercel at least some of the time.** Do not start Phase 1 until this is solved.

- 07:52 UTC, first Vercel project: 9 of 9 endpoints worked, in 4 runs within 30 seconds.
- 08:05 to 08:08 UTC, second Vercel project, same code and region (iad1): 0 of 9 worked, in 3 runs. Every call got error 403, after 3 tries each.
- From the development machine, all 9 worked throughout.
- 08:21 to 08:22 UTC, the second project redeployed with identical code: 9 of 9 in 2 runs. The old deployment, tested in the same minute, still got 0 of 9.
- The likely cause is that FPL blocks some Vercel server addresses and not others, and each deployment or restart can land on either. This is not proven, because the addresses were not recorded. A few good runs close together do not prove a host works, so test any new host over at least a day.
- The findings in section 5 came from the development machine and still stand.

### Phase 1: Foundations and Players

- Set up the app, database, login, data refresh and hourly job.
- Port the scoring rules and draft model.
- Build the Players screen.

**Done when:**

- The scoring test matches all 6,562 rows.
- Forecasts match `golden.json` within 0.1.
- Live player numbers match the FPL site for 5 players checked by hand.
- **Forecasts are being saved before every deadline.** Start this as early as possible, because missed weeks cannot be recovered.

**Result, 30 December 2026: built and tested, but not live. 3 of 4 items done.** Hamza approved starting after the Vercel redeploy worked.

- Scoring: 6,562 of 6,562 rows match. A further 7,973 live rows, Gameweeks 1 to 17, also match with no differences.
- Forecasts: all 3,360 match `golden.json`, largest difference 0.0005.
- Live numbers: 12 figures for each of 5 players (Haaland, Raya, Rogers, Gabriel, Mbeumo) match FPL's data feed.
- **Not done: forecasts are not being saved before deadlines yet.** The job works against a test database. It needs a live database, the `DATABASE_URL` secret in GitHub, and `collect.yml` on the default branch, because GitHub only runs timers from there.
- Until then, raw FPL data for Gameweek 19 is being kept in `data/snapshots`.

### Phase 2: This week

- Build the optimiser, squad corrections and the This week screen.

**Done when:**

- Results match the example options in `golden.json` within 0.1.
- No option ever breaks the budget, position or club rules.
- The squad, bank and free transfers match Hamza's real team.

### Phase 3: Rivals

- Build league selection, rival squads and the Rivals screen.

**Done when:** league totals match FPL, and both teams' forecasts use exactly the same logic.

### Phase 4: Transfer review

- Rebuild past forecasts, then build the review logic and screen.

**Done when:**

- Results match the 6 example transfers in `golden.json`.
- Tests cover hits, wildcards, Free Hits, and players sold again.
- Hamza has checked 3 of his real transfers by hand.

### Phase 5: Improve the forecast

- Build the accuracy scorecard, then work through the improvements in 6.2.

**Done when:** the live model beats the simple baseline on unseen gameweeks, and the app shows its accuracy next to FPL's.

If our model does not beat FPL's number after 6 saved gameweeks, use FPL's number or a blend as the default, and tell Hamza.

### Phase 6: Polish

- Phone layouts, missing-data states, speed and accessibility.

**Done when:** each screen loads in under 2 seconds on a normal connection, and the full weekly routine works on a phone.

## 11. Questions for Hamza

Ask these at the phase shown, not all at once.

| When | Question | Use this if he has no view |
|---|---|---|
| Phase 1 | Is "Deadline" the final name? | Keep it |
| Phase 3 | Which mini-league matters most? | The smallest private league |
| Phase 4 | Is 3 gameweeks the right default for judging a transfer? | Yes |
| Phase 6 | Will you mostly use it on phone or laptop? | Laptop first, phone fully working |

## 12. First prompt for Claude Code

> Read PLAN.md and look at everything in the reference folder. Then do Phase 0 only. Before you start, tell me in plain English what you will do and anything I need to set up. When it is finished, show me the results and wait for my go-ahead before Phase 1.

For each later phase:

> Phase [number] is approved. Read PLAN.md again, then do Phase [number + 1] only. Check it against every "Done when" item, show me the evidence, then stop.
