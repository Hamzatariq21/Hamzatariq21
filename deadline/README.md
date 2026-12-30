# Deadline

Private FPL decision tool. See `PLAN.md` for what it does and what is built.

Needs Node 22 and Postgres. Copy `.env.example` to `.env.local` and fill it in.

- `npm run migrate` sets up the database
- `npm run job` collects FPL data and saves a forecast if one is due (`-- --force` to run regardless)
- `npm run dev` starts the app
- `npm test` runs the logic tests. Set `TEST_DATABASE_URL` to a throwaway database to include the job tests
- `npm run build && npm run e2e` runs the browser tests against the database in `DATABASE_URL`

`migrate` and `job` read `DATABASE_URL` from the shell, not from `.env.local`.
