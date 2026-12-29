-- Naksha Plate, phase 1: tenants, roles, subscriptions, manual renewals, audit log.
-- Browsers get read access only (filtered by RLS). Every change goes through a checked function.

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.plans (
  id text primary key,
  name text not null,
  price_bdt integer not null check (price_bdt >= 0),
  months integer not null default 1 check (months > 0),
  active boolean not null default true
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now()
);

create table public.restaurant_members (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','kitchen')),
  primary key (restaurant_id, user_id)
);

create table public.subscriptions (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  plan_id text not null references public.plans(id),
  expires_at timestamptz   -- null until the first verified payment
);

create table public.renewal_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  plan_id text not null references public.plans(id),
  amount_bdt integer not null,
  method text not null check (method in ('bkash','nagad')),
  sender_number text not null check (sender_number ~ '^01[3-9][0-9]{8}$'),
  trx_id text not null check (trx_id ~ '^[A-Z0-9]{6,30}$'),
  expiry_at_request timestamptz,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text
);
create unique index one_pending_per_restaurant on public.renewal_requests(restaurant_id) where status = 'pending';
create unique index trx_used_once on public.renewal_requests(method, trx_id) where status <> 'rejected';

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  restaurant_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.platform_admins where user_id = auth.uid()) $$;

create function public.has_role(r uuid, roles text[]) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.restaurant_members
   where restaurant_id = r and user_id = auth.uid() and role = any(roles)) $$;

alter table public.platform_admins enable row level security;
alter table public.plans enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.subscriptions enable row level security;
alter table public.renewal_requests enable row level security;
alter table public.audit_logs enable row level security;

create policy read_self on public.platform_admins for select to authenticated using (user_id = auth.uid());
create policy read_plans on public.plans for select to authenticated using (true);
create policy read_restaurant on public.restaurants for select to authenticated
  using (public.is_super_admin() or public.has_role(id, array['owner','kitchen']));
create policy read_members on public.restaurant_members for select to authenticated
  using (public.is_super_admin() or user_id = auth.uid() or public.has_role(restaurant_id, array['owner']));
create policy read_subscription on public.subscriptions for select to authenticated
  using (public.is_super_admin() or public.has_role(restaurant_id, array['owner']));
create policy read_renewals on public.renewal_requests for select to authenticated
  using (public.is_super_admin() or public.has_role(restaurant_id, array['owner']));
create policy read_audit on public.audit_logs for select to authenticated using (public.is_super_admin());

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;

create function public.admin_create_restaurant(p_name text, p_slug text, p_owner_email text, p_plan text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_id uuid;
begin
  if not public.is_super_admin() then raise exception 'not allowed'; end if;
  select id into v_owner from auth.users where lower(email) = lower(p_owner_email);
  if v_owner is null then raise exception 'no user with that email'; end if;
  insert into public.restaurants(name, slug) values (p_name, p_slug) returning id into v_id;
  insert into public.restaurant_members values (v_id, v_owner, 'owner');
  insert into public.subscriptions(restaurant_id, plan_id) values (v_id, p_plan);
  insert into public.audit_logs(actor, action, restaurant_id) values (auth.uid(), 'restaurant.created', v_id);
  return v_id;
end $$;

create function public.admin_set_status(p_restaurant uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'not allowed'; end if;
  update public.restaurants set status = p_status where id = p_restaurant;
  if not found then raise exception 'restaurant not found'; end if;
  insert into public.audit_logs(actor, action, restaurant_id) values (auth.uid(), 'restaurant.' || p_status, p_restaurant);
end $$;

create function public.request_renewal(p_restaurant uuid, p_plan text, p_method text, p_sender text, p_trx text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_price integer; v_id uuid;
begin
  if not public.has_role(p_restaurant, array['owner']) then raise exception 'not allowed'; end if;
  select price_bdt into v_price from public.plans where id = p_plan and active;
  if v_price is null then raise exception 'unknown plan'; end if;
  insert into public.renewal_requests(restaurant_id, plan_id, amount_bdt, method, sender_number, trx_id, expiry_at_request, requested_by)
  values (p_restaurant, p_plan, v_price, p_method, p_sender, upper(trim(p_trx)),
          (select expires_at from public.subscriptions where restaurant_id = p_restaurant), auth.uid())
  returning id into v_id;
  insert into public.audit_logs(actor, action, restaurant_id, details)
  values (auth.uid(), 'renewal.requested', p_restaurant, jsonb_build_object('request', v_id));
  return v_id;
end $$;

create function public.admin_review_renewal(p_request uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.renewal_requests;
begin
  if not public.is_super_admin() then raise exception 'not allowed'; end if;
  select * into r from public.renewal_requests where id = p_request for update;
  if r.id is null or r.status <> 'pending' then raise exception 'request is not pending'; end if;
  update public.renewal_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
   where id = p_request;
  if p_approve then
    -- early renewals extend from the current expiry; late ones start today
    update public.subscriptions s
       set plan_id = r.plan_id,
           expires_at = greatest(coalesce(s.expires_at, now()), now()) + make_interval(months => p.months)
      from public.plans p
     where s.restaurant_id = r.restaurant_id and p.id = r.plan_id;
  end if;
  insert into public.audit_logs(actor, action, restaurant_id, details)
  values (auth.uid(), case when p_approve then 'renewal.approved' else 'renewal.rejected' end,
          r.restaurant_id, jsonb_build_object('request', p_request, 'note', p_note));
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
