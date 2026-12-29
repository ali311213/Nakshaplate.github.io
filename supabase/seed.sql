-- Placeholder price: change it before launch.
insert into public.plans(id, name, price_bdt, months) values ('monthly', 'Monthly', 1000, 1);
-- After creating your own user in Supabase Auth, make yourself Super Admin:
-- insert into public.platform_admins select id from auth.users where email = 'you@example.com';
