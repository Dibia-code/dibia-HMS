-- Operational workspace. Ward membership and explicit grants are checked by the API.
insert into public.roles (code, name) values ('ward_assistant','Ward support')
on conflict (code) do nothing;
insert into public.role_permissions (role, permission) values ('ward_assistant','dashboard.view')
on conflict do nothing;
