# Phase 3 — Database, auth, storage

Using Supabase CLI migrations in `supabase/migrations`:

- Create all tables in docs/ARCHITECTURE.md §3 with constraints, indexes (jobs.user_id+created_at, stems.job_id, payments.provider_ref unique), and `updated_at` triggers.
- RLS on every table: owner-only select/insert/update where appropriate; ledger & payments read-only to owner; service role full.
- Postgres functions: `create_job_and_debit(p_options jsonb, p_input_path text, p_cost int) returns uuid` (row-lock profile, check credits, insert ledger + job atomically, raise `insufficient_credits`), `refund_job(p_job_id uuid)` (idempotent), trigger to create profile + 3 signup credits on new auth user.
- Storage buckets `uploads` and `stems` (private) with policies scoped to `{user_id}/...`.
- Enable Realtime on `jobs`.
- Auth: Google OAuth + email magic link in Next.js using `@supabase/ssr` (server client, middleware session refresh, sign-in sheet component, callback route).
- Generate TS types into packages/shared.
- pgTAP or SQL tests proving: user A can't read user B's jobs; debit fails when credits insufficient; refund is idempotent.

**Done when:** local Supabase runs, migrations apply cleanly from zero, tests pass, I can sign in locally and see my profile with 3 credits.
