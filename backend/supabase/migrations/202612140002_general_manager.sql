-- Cross-branch oversight uses the dedicated read-only API, without broad table access.
insert into public.roles (code, name) values ('general_manager','General Manager')
on conflict (code) do nothing;
insert into public.role_permissions (role, permission) values
  ('general_manager','dashboard.view'), ('general_manager','operations.review')
on conflict do nothing;

create table if not exists public.manager_briefings (
  id uuid primary key,
  hospital_id text not null references public.tenants(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  author text not null,
  attention boolean not null,
  note text not null check (length(note) between 1 and 600),
  created_at timestamptz not null default now()
);
alter table public.manager_briefings enable row level security;
revoke all on public.manager_briefings from public, anon, authenticated;
create index if not exists manager_briefings_recent on public.manager_briefings(hospital_id, created_at desc);
