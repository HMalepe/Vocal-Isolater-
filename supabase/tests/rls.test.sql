-- Behavioural tests. Run after migrations (see run.sh). Any failed assertion aborts with an error.
\set ON_ERROR_STOP on
begin;

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role service_role';
end $$;
create function pg_temp.reset() returns void language plpgsql as $$
begin execute 'reset role'; end $$;
create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', msg; end if;
  raise notice 'PASS: %', msg;
end $$;
-- run a statement as the current role and report whether it raised
create function pg_temp.raises(stmt text, expect text default null) returns boolean language plpgsql as $$
begin
  execute stmt;
  return false;
exception when others then
  return expect is null or sqlerrm like '%' || expect || '%';
end $$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.com');

-- 1. signup trigger
select pg_temp.ok((select credits from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 3, 'new user gets profile with 3 credits');
select pg_temp.ok((select count(*) from public.credit_ledger where reason = 'signup') = 2, 'signup grants are in the ledger');

-- 2. debit creates job, ledger row and decrements profile atomically
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
create temp table t_job as select public.create_job_and_debit('{"mode":"both"}', 'aaaaaaaa-0000-0000-0000-000000000001/x.mp3', 2) as id;
grant select on t_job to authenticated, service_role;
select pg_temp.ok((select credits from public.profiles where id = auth.uid()) = 1, 'debit decrements credits');
select pg_temp.ok((select credits_charged from public.jobs where id = (select id from t_job)) = 2, 'job records credits_charged');

-- 3. insufficient credits
select pg_temp.ok(pg_temp.raises($q$select public.create_job_and_debit('{}', 'aaaaaaaa-0000-0000-0000-000000000001/y.mp3', 2)$q$, 'insufficient_credits'), 'debit fails when credits insufficient');
select pg_temp.ok((select credits from public.profiles where id = auth.uid()) = 1, 'failed debit leaves credits unchanged');
-- path must be inside own folder
select pg_temp.ok(pg_temp.raises($q$select public.create_job_and_debit('{}', 'bbbbbbbb-0000-0000-0000-000000000002/z.mp3', 1)$q$, 'invalid_input_path'), 'cannot reference another user''s upload');

-- 4. cross-user isolation
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.ok((select count(*) from public.jobs) = 0, 'user B cannot read user A''s jobs');
select pg_temp.ok((select count(*) from public.credit_ledger) = 1, 'user B only sees own ledger');
select pg_temp.ok((select count(*) from public.profiles) = 1, 'user B only sees own profile');

-- 5. users cannot tamper with credits or jobs
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.ok(pg_temp.raises($q$update public.profiles set credits = 999 where id = auth.uid()$q$), 'user cannot edit own credits');
select pg_temp.ok(pg_temp.raises($q$update public.jobs set status = 'done'$q$), 'user cannot edit job status');
select pg_temp.ok(pg_temp.raises($q$insert into public.credit_ledger (user_id, delta, reason) values (auth.uid(), 50, 'purchase')$q$), 'user cannot write ledger');
select pg_temp.ok(pg_temp.raises($q$insert into public.jobs (user_id, input_path) values (auth.uid(), 'p')$q$), 'user cannot insert jobs directly');
select pg_temp.ok(not pg_temp.raises($q$update public.profiles set display_name = 'Ada' where id = auth.uid()$q$), 'user can edit display_name');
select pg_temp.ok(pg_temp.raises($q$select public.refund_job((select id from t_job))$q$), 'user cannot call refund_job');
select pg_temp.ok(pg_temp.raises($q$select public.grant_credits(auth.uid(), 10, 'purchase', 'x')$q$), 'user cannot call grant_credits');

-- 6. refund is idempotent and only for failed/canceled jobs
select pg_temp.as_service();
select pg_temp.ok(pg_temp.raises($q$select public.refund_job((select id from t_job))$q$, 'job_not_refundable'), 'running job is not refundable');
update public.jobs set status = 'failed', error_code = 'MODEL_FAILED' where id = (select id from t_job);
select pg_temp.ok(public.refund_job((select id from t_job)), 'first refund succeeds');
select pg_temp.ok(not public.refund_job((select id from t_job)), 'second refund is a no-op');
select pg_temp.ok((select credits from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 3, 'credits restored exactly once');
select pg_temp.ok((select count(*) from public.credit_ledger where reason = 'refund') = 1, 'one refund ledger row');

-- 7. ledger sums to cached credits
select pg_temp.ok((select sum(delta) from public.credit_ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = (select credits from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'ledger sum equals cached credits');

-- 8. payments: provider_ref unique
insert into public.payments (user_id, provider, provider_ref, amount_cents, product) values ('aaaaaaaa-0000-0000-0000-000000000001','paystack','ref1',4900,'pack10');
select pg_temp.ok(pg_temp.raises($q$insert into public.payments (user_id, provider, provider_ref, amount_cents, product) values ('aaaaaaaa-0000-0000-0000-000000000001','paystack','ref1',4900,'pack10')$q$, 'payments_provider_ref_key'), 'duplicate provider_ref rejected');

-- 9. stems / share links visibility
insert into public.stems (job_id, kind, storage_path, format) select id, 'vocals', 'p', 'mp3' from t_job;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.ok((select count(*) from public.stems) = 0, 'user B cannot read user A''s stems');
select pg_temp.ok(pg_temp.raises($q$insert into public.share_links (job_id, slug, expires_at) select id, 's', now() from t_job$q$), 'user B cannot share user A''s job');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.ok((select count(*) from public.stems) = 1, 'user A reads own stems');

-- 10. storage policies + anon lockout
select pg_temp.reset();
insert into storage.objects (bucket_id, name) values ('uploads','aaaaaaaa-0000-0000-0000-000000000001/x.mp3'), ('stems','aaaaaaaa-0000-0000-0000-000000000001/j/vocals.mp3');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.ok((select count(*) from storage.objects) = 0, 'user B cannot list user A''s storage objects');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.ok((select count(*) from storage.objects) = 2, 'user A sees own storage objects');
select pg_temp.reset();
set local role anon;
select pg_temp.ok(pg_temp.raises($q$select * from public.jobs$q$), 'anon has no access to jobs');

-- 11. RLS enabled everywhere in public
reset role;
select pg_temp.ok((select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) = 0, 'RLS enabled on every public table');
select pg_temp.ok((select count(*) from storage.buckets where public) = 0, 'all buckets private');

rollback;
