-- Paid AI scribe: plans belong to the doctor, not the facility. NOT APPLIED YET (owner decision).
-- The backend reads these tables with the service role only; no client policies are granted.

create table if not exists public.clinician_ai_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'scribe_monthly',
  status text not null default 'pending' check (status in ('pending','active','cancelled','expired')),
  amount_minor bigint not null default 0,
  currency text not null default 'NGN',
  payment_ref text,
  starts_at timestamptz,
  expires_at timestamptz,
  confirmed_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clinician_ai_subscriptions_user on public.clinician_ai_subscriptions (user_id, status, expires_at);

-- One row per AI call, for the doctor's bill. Never stores the dictation or the output.
create table if not exists public.ai_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  hospital_id text not null,
  feature text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_events_user_month on public.ai_usage_events (user_id, created_at);

alter table public.clinician_ai_subscriptions enable row level security;
alter table public.ai_usage_events enable row level security;
