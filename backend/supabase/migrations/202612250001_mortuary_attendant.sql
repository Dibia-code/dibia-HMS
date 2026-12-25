insert into public.roles(code,name) values ('mortuary_attendant','Mortuary Attendant') on conflict(code) do nothing;
insert into public.role_permissions(role,permission) values ('mortuary_attendant','dashboard.view') on conflict do nothing;
