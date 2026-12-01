-- New user → profile + 3 signup credits
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, credits)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), 3)
  on conflict (id) do nothing;
  insert into public.credit_ledger (user_id, delta, reason, ref)
  values (new.id, 3, 'signup', null)
  on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Atomic debit + job creation. Called with the user's JWT.
create or replace function public.create_job_and_debit(p_options jsonb, p_input_path text, p_cost int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_credits int;
  v_job uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_cost is null or p_cost < 1 or p_cost > 10 then
    raise exception 'invalid_cost' using errcode = '22023';
  end if;
  if p_input_path is null or p_input_path not like v_uid::text || '/%' then
    raise exception 'invalid_input_path' using errcode = '22023';
  end if;

  select credits into v_credits from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if v_credits < p_cost then
    raise exception 'insufficient_credits' using errcode = 'P0001';
  end if;

  insert into public.jobs (user_id, options, input_path, credits_charged)
  values (v_uid, coalesce(p_options, '{}'::jsonb), p_input_path, p_cost)
  returning id into v_job;

  insert into public.credit_ledger (user_id, delta, reason, ref)
  values (v_uid, -p_cost, 'job', v_job::text);

  update public.profiles set credits = credits - p_cost where id = v_uid;
  return v_job;
end $$;

-- Idempotent refund for failed/canceled jobs. Server/worker only.
create or replace function public.refund_job(p_job_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_job public.jobs%rowtype;
  v_inserted int;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found then
    raise exception 'job_not_found' using errcode = 'P0002';
  end if;
  if v_job.status not in ('failed', 'canceled') then
    raise exception 'job_not_refundable' using errcode = '22023';
  end if;
  if v_job.credits_charged < 1 then
    return false;
  end if;

  -- Serialise with other credit changes for this user, then rely on the unique
  -- (reason, ref) index so a second call is a no-op.
  perform 1 from public.profiles where id = v_job.user_id for update;
  insert into public.credit_ledger (user_id, delta, reason, ref)
  values (v_job.user_id, v_job.credits_charged, 'refund', p_job_id::text)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;
  update public.profiles set credits = credits + v_job.credits_charged where id = v_job.user_id;
  return true;
end $$;

-- Adds credits for a purchase/subscription; idempotent on (reason, ref) is handled by the
-- payments.provider_ref unique constraint in the webhook (Phase 9).
create or replace function public.grant_credits(p_user_id uuid, p_amount int, p_reason text, p_ref text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_reason not in ('purchase', 'subscription') or p_amount < 1 then
    raise exception 'invalid_grant' using errcode = '22023';
  end if;
  perform 1 from public.profiles where id = p_user_id for update;
  insert into public.credit_ledger (user_id, delta, reason, ref) values (p_user_id, p_amount, p_reason, p_ref);
  update public.profiles set credits = credits + p_amount where id = p_user_id;
end $$;

-- Lock down who may call what.
revoke all on function public.create_job_and_debit(jsonb, text, int) from public, anon;
grant execute on function public.create_job_and_debit(jsonb, text, int) to authenticated, service_role;
revoke all on function public.refund_job(uuid) from public, anon, authenticated;
grant execute on function public.refund_job(uuid) to service_role;
revoke all on function public.grant_credits(uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.grant_credits(uuid, int, text, text) to service_role;
