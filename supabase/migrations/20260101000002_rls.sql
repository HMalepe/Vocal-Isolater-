-- RLS on every table. Users get READ access to their own data; every mutation of
-- credits, jobs, stems, ledger and payments goes through SECURITY DEFINER functions
-- or the service role. (A user must never be able to edit their own credits or job status.)
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.stems enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.payments enable row level security;
alter table public.share_links enable row level security;

-- Default-deny at the privilege layer, then grant narrowly.
revoke all on public.profiles, public.jobs, public.stems, public.credit_ledger,
  public.payments, public.share_links from anon, authenticated;

grant select on public.profiles, public.jobs, public.stems, public.credit_ledger,
  public.payments, public.share_links to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant insert, delete on public.share_links to authenticated;

create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy jobs_select_own on public.jobs for select to authenticated
  using (user_id = (select auth.uid()));

create policy stems_select_own on public.stems for select to authenticated
  using (exists (select 1 from public.jobs j where j.id = stems.job_id and j.user_id = (select auth.uid())));

create policy ledger_select_own on public.credit_ledger for select to authenticated
  using (user_id = (select auth.uid()));

create policy payments_select_own on public.payments for select to authenticated
  using (user_id = (select auth.uid()));

create policy share_links_select_own on public.share_links for select to authenticated
  using (exists (select 1 from public.jobs j where j.id = share_links.job_id and j.user_id = (select auth.uid())));
create policy share_links_insert_own on public.share_links for insert to authenticated
  with check (exists (select 1 from public.jobs j where j.id = share_links.job_id and j.user_id = (select auth.uid())));
create policy share_links_delete_own on public.share_links for delete to authenticated
  using (exists (select 1 from public.jobs j where j.id = share_links.job_id and j.user_id = (select auth.uid())));
-- service_role bypasses RLS (BYPASSRLS); public /s/[slug] pages are served by the server with it.
