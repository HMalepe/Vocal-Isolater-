-- Stemcraft core schema (docs/ARCHITECTURE.md §3)
create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  -- cached sum of credit_ledger; the ledger is the source of truth
  credits int not null default 0 check (credits >= 0),
  monthly_quota_reset_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'queued' check (status in
    ('queued','downloading','separating','polishing','splitting','encoding','done','failed','canceled')),
  stage_progress int not null default 0 check (stage_progress between 0 and 100),
  options jsonb not null default '{}'::jsonb,
  input_path text not null,
  input_meta jsonb,
  error_code text,
  error_message text,
  credits_charged int not null default 0 check (credits_charged >= 0),
  bpm numeric,
  musical_key text,
  modal_call_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  expires_at timestamptz
);
create index jobs_user_created_idx on public.jobs (user_id, created_at desc);
create index jobs_expires_idx on public.jobs (expires_at) where expires_at is not null;

create table public.stems (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind text not null check (kind in
    ('original','vocals','vocals_polished','instrumental','lead','backing','drums','bass','other','guitar','piano')),
  storage_path text not null,
  format text not null check (format in ('wav','mp3')),
  duration_s numeric,
  peaks_path text,
  created_at timestamptz not null default now(),
  unique (job_id, kind, format)
);
create index stems_job_idx on public.stems (job_id);

create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta int not null check (delta <> 0),
  reason text not null check (reason in ('signup','purchase','job','refund','subscription')),
  ref text,
  created_at timestamptz not null default now()
);
create index ledger_user_idx on public.credit_ledger (user_id, created_at desc);
-- Idempotency: one signup grant per user; one debit and one refund per job.
create unique index ledger_signup_once on public.credit_ledger (user_id) where reason = 'signup';
create unique index ledger_ref_once on public.credit_ledger (reason, ref)
  where reason in ('job','refund') and ref is not null;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null,
  provider_ref text not null,
  amount_cents int not null check (amount_cents >= 0),
  currency text not null default 'ZAR' check (currency = 'ZAR'),
  product text not null,
  status text not null default 'pending' check (status in ('pending','succeeded','failed','refunded')),
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_provider_ref_key unique (provider_ref)
);
create index payments_user_idx on public.payments (user_id, created_at desc);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  slug text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index share_links_job_idx on public.share_links (job_id);

create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger jobs_updated before update on public.jobs
  for each row execute function public.set_updated_at();
create trigger payments_updated before update on public.payments
  for each row execute function public.set_updated_at();
