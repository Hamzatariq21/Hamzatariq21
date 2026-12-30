-- Everything lives in its own schema, which Supabase does not expose to browsers.
create schema if not exists deadline;

create table deadline.teams (
  id int primary key, name text not null, short_name text not null
);
create table deadline.gameweeks (
  id int primary key, name text not null, deadline timestamptz not null,
  is_current boolean not null, is_next boolean not null, finished boolean not null, data_checked boolean not null,
  results text check (results in ('provisional', 'final')) -- null until every match has been played and saved
);
create table deadline.players (
  id int primary key, name text not null, full_name text not null, team_id int not null references deadline.teams,
  position text not null check (position in ('GKP', 'DEF', 'MID', 'FWD')),
  price int not null, start_price int not null, -- tenths of a million
  status text not null, chance_next int, news text not null default '',
  points int not null, form float8 not null, points_per_game float8 not null, fpl_next float8, owned float8 not null,
  minutes int not null, starts int not null, goals int not null, xg float8 not null, assists int not null, xa float8 not null,
  clean_sheets int not null, conceded int not null, saves int not null, defensive int not null, bonus int not null,
  yellows int not null, reds int not null, removed boolean not null default false, updated_at timestamptz not null default now()
);
create table deadline.fixtures (
  id int primary key, gameweek_id int references deadline.gameweeks, kickoff timestamptz,
  home_id int not null references deadline.teams, away_id int not null references deadline.teams,
  home_difficulty int not null, away_difficulty int not null, home_score int, away_score int, finished boolean not null
);
create index on deadline.fixtures (gameweek_id);
create index on deadline.fixtures (home_id);
create index on deadline.fixtures (away_id);

create table deadline.player_gameweeks (
  player_id int not null references deadline.players, fixture_id int not null references deadline.fixtures,
  gameweek_id int not null references deadline.gameweeks, team_id int not null references deadline.teams, opponent_id int not null references deadline.teams,
  points int not null, minutes int not null, starts int not null, goals int not null, assists int not null, xg float8 not null, xa float8 not null,
  clean_sheets int not null, conceded int not null, saves int not null, defensive int not null, bonus int not null,
  yellows int not null, reds int not null, own_goals int not null, pens_saved int not null, pens_missed int not null, price int not null,
  primary key (player_id, fixture_id)
);
create index on deadline.player_gameweeks (gameweek_id);
create index on deadline.player_gameweeks (fixture_id);
create index on deadline.player_gameweeks (team_id);
create index on deadline.player_gameweeks (opponent_id);

create table deadline.snapshots (
  id bigint generated always as identity primary key,
  gameweek_id int not null references deadline.gameweeks, -- the deadline this forecast is for
  created_at timestamptz not null default now(),
  data_at timestamptz not null, -- when the FPL data behind it was fetched
  through_gameweek int not null, model_version text not null,
  locked boolean not null default false
);
create index on deadline.snapshots (gameweek_id, created_at desc);
create unique index one_locked_snapshot_per_gameweek on deadline.snapshots (gameweek_id) where locked;

create table deadline.predictions (
  snapshot_id bigint not null references deadline.snapshots on delete cascade,
  player_id int not null references deadline.players, gameweek_id int not null references deadline.gameweeks,
  xpts float8 not null, fpl_xpts float8, price int not null, status text not null, chance_next int,
  primary key (snapshot_id, player_id, gameweek_id)
);
create index on deadline.predictions (player_id);
create index on deadline.predictions (gameweek_id);

create table deadline.job_runs (
  id bigint generated always as identity primary key, source text not null,
  started_at timestamptz not null default now(), finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'skipped', 'failed')),
  data_at timestamptz, detail jsonb not null default '{}', error text
);
create index on deadline.job_runs (started_at desc);

-- Final forecasts are never edited. The database refuses, whatever the app does.
create function deadline.guard_snapshot() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.locked then raise exception 'A snapshot cannot start locked'; end if;
    if clock_timestamp() >= (select g.deadline from deadline.gameweeks g where g.id = new.gameweek_id) then
      raise exception 'The Gameweek % deadline has passed, so no forecast can be saved for it', new.gameweek_id;
    end if;
    return new;
  end if;
  if old.locked then raise exception 'Snapshot % is final and cannot be changed', old.id; end if;
  if tg_op = 'DELETE' then return old; end if;
  if (to_jsonb(new) - 'locked') is distinct from (to_jsonb(old) - 'locked') then raise exception 'Snapshots can only be locked, not edited'; end if;
  return new;
end $$;
create trigger guard before insert or update or delete on deadline.snapshots for each row execute function deadline.guard_snapshot();

create function deadline.guard_prediction() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then raise exception 'Saved forecasts cannot be edited'; end if;
  if exists (select 1 from deadline.snapshots s where s.id = coalesce(new.snapshot_id, old.snapshot_id) and s.locked) then
    raise exception 'This forecast is final and cannot be changed';
  end if;
  return coalesce(new, old);
end $$;
create trigger guard before insert or update or delete on deadline.predictions for each row execute function deadline.guard_prediction();
-- TRUNCATE skips row triggers, so it is refused separately.
create function deadline.refuse() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'Not allowed on %', tg_table_name; end $$;
create trigger no_truncate before truncate on deadline.snapshots execute function deadline.refuse();
create trigger no_truncate before truncate on deadline.predictions execute function deadline.refuse();

-- No policies are defined, so only the server's own database login can read or write.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'deadline' loop
    execute format('alter table deadline.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on schema deadline from public;
