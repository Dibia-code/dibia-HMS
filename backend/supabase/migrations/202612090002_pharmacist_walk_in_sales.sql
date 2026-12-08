-- Pharmacists sell over the counter to walk-in customers (people not seen at the hospital).
-- Matches backend/src/policy.js and hms-app/src/auth/permissions.js.
-- NOT YET APPLIED to any live database. Review before running.
insert into public.role_permissions (role, permission)
values ('pharmacist', 'pos.sell'), ('superintendent_pharmacist', 'pos.sell')
on conflict do nothing;
