-- Applied only in an isolated test database during development.
create schema if not exists private;
create table private.department_work(
 hospital_id text not null, branch_id text not null, module integer not null check(module between 27 and 39),
 ref text not null, version integer not null check(version>0), body jsonb not null,
 primary key(hospital_id,branch_id,module,ref),
 foreign key(hospital_id,branch_id) references public.branches(hospital_id,id) on delete cascade
);
create table private.department_audit(
 sequence bigint generated always as identity primary key, hospital_id text not null, branch_id text not null,
 module integer not null, ref text not null, actor uuid not null, action text not null,
 occurred timestamptz not null default now(), decision jsonb,
 foreign key(hospital_id,branch_id) references public.branches(hospital_id,id) on delete cascade
);
alter table private.department_work enable row level security;
alter table private.department_audit enable row level security;
revoke all on private.department_work, private.department_audit from public, anon, authenticated;
