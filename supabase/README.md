# Supabase

- `migrations/` — schema, RLS, functions, storage buckets, realtime (apply in order).
- `tests/run.sh` — applies every migration from zero on a throwaway Postgres (with a small
  Supabase shim) and runs `tests/rls.test.sql`. Works without Docker.
- With the Supabase CLI + Docker: `supabase start && supabase db reset`, then copy the printed
  API URL / anon key / service role key into `apps/web/.env.local`. Set `GOOGLE_CLIENT_ID` /
  `GOOGLE_CLIENT_SECRET` for Google sign-in; magic links appear in the local Inbucket mailbox.

Security model: users can only *read* their own rows (plus edit `display_name`). Credits, jobs,
stems, ledger and payments are written only by SECURITY DEFINER functions or the service role.
