alter table public.restaurants add column logo_path text, add column cover_path text;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name_en text not null check (length(trim(name_en)) between 1 and 60),
  name_bn text check (length(name_bn) <= 60),
  unique (restaurant_id, id)
);
create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid not null,
  name_en text not null check (length(trim(name_en)) between 1 and 80),
  name_bn text check (length(name_bn) <= 80),
  description_en text check (length(description_en) <= 400),
  description_bn text check (length(description_bn) <= 400),
  price numeric(10,2) not null check (price >= 0),
  quantity integer check (quantity >= 0),          -- null = unlimited
  available boolean not null default true,
  photo_path text check (photo_path like restaurant_id::text || '/%'),
  -- a dish can only use a category of its own restaurant
  foreign key (restaurant_id, category_id) references public.categories(restaurant_id, id)
);
create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 20),
  token uuid not null unique default gen_random_uuid(),
  unique (restaurant_id, label)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid references public.dining_tables(id) on delete set null,
  table_label text not null,
  status text not null default 'preparing' check (status in ('preparing','ready','completed','cancelled')),
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  restaurant_id uuid not null,
  dish_id uuid references public.dishes(id) on delete set null,
  name text not null, price numeric(10,2) not null,
  qty integer not null check (qty between 1 and 20)
);
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text check (length(comment) <= 500),
  status text not null default 'pending' check (status in ('pending','published','hidden')),
  reported boolean not null default false,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['categories','dishes','dining_tables','orders','order_items','reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  -- owners manage their own menu and tables
  foreach t in array array['categories','dishes','dining_tables'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy owner_all on public.%I for all to authenticated
      using (public.has_role(restaurant_id, array['owner']))
      with check (public.has_role(restaurant_id, array['owner']))$p$, t);
  end loop;
  foreach t in array array['orders','order_items'] loop
    execute format($p$create policy staff_read on public.%I for select to authenticated
      using (public.has_role(restaurant_id, array['owner','kitchen']))$p$, t);
  end loop;
end $$;
create policy review_read on public.reviews for select to authenticated
  using (public.is_super_admin() or public.has_role(restaurant_id, array['owner']));

-- Customers are anonymous. They get no table access, only these functions.
create function public.public_menu(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'table', t.label,
    'restaurant', jsonb_build_object('name', r.name, 'logo', r.logo_path, 'cover', r.cover_path),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.name_en) from public.categories c where c.restaurant_id = r.id), '[]'),
    'dishes', coalesce((select jsonb_agg(to_jsonb(d) order by d.name_en) from public.dishes d
                        where d.restaurant_id = r.id and d.available and coalesce(d.quantity, 1) > 0), '[]'),
    'rating', (select jsonb_build_object('average', round(avg(rating), 1), 'count', count(*))
               from public.reviews where restaurant_id = r.id and status = 'published'),
    'reviews', coalesce((select jsonb_agg(x) from (select rating, comment from public.reviews
                 where restaurant_id = r.id and status = 'published' order by created_at desc limit 10) x), '[]'))
  from public.dining_tables t join public.restaurants r on r.id = t.restaurant_id
  where t.token = p_token and r.status = 'active'
$$;

-- p_items: [{"dish":"uuid","qty":2}]. Prices come from the database, never from the phone.
create function public.place_order(p_token uuid, p_items jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t record; i record; d public.dishes; v_order uuid; v_total numeric := 0;
begin
  select dt.id, dt.label, dt.restaurant_id into t from public.dining_tables dt
    join public.restaurants r on r.id = dt.restaurant_id
   where dt.token = p_token and r.status = 'active' for update of dt;
  if t.id is null then raise exception 'menu not available'; end if;
  if (select count(*) from public.orders where table_id = t.id and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too many orders, please ask the staff';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid cart';
  end if;
  insert into public.orders(restaurant_id, table_id, table_label) values (t.restaurant_id, t.id, t.label) returning id into v_order;
  for i in select (e->>'dish')::uuid dish, sum((e->>'qty')::int) qty from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    select * into d from public.dishes where id = i.dish and restaurant_id = t.restaurant_id for update;
    if d.id is null or not d.available or i.qty is null or i.qty not between 1 and 20 or d.quantity < i.qty then
      raise exception 'an item is no longer available';
    end if;
    update public.dishes set quantity = quantity - i.qty where id = d.id;
    insert into public.order_items(order_id, restaurant_id, dish_id, name, price, qty)
    values (v_order, t.restaurant_id, d.id, d.name_en, d.price, i.qty);
    v_total := v_total + d.price * i.qty;
  end loop;
  update public.orders set total = v_total where id = v_order;
  return v_order;
end $$;

create function public.order_status(p_order uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', o.status, 'total', o.total, 'table', o.table_label,
    'reviewed', exists(select 1 from public.reviews where order_id = o.id))
  from public.orders o where o.id = p_order
$$;

create function public.submit_review(p_order uuid, p_rating int, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rest uuid;
begin
  select restaurant_id into v_rest from public.orders where id = p_order and status = 'completed';
  if v_rest is null then raise exception 'you can review after the order is completed'; end if;
  insert into public.reviews(restaurant_id, order_id, rating, comment)
  values (v_rest, p_order, p_rating, nullif(trim(p_comment), ''));
end $$;

create function public.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not public.has_role(o.restaurant_id, array['owner','kitchen']) then raise exception 'not allowed'; end if;
  if not ((o.status = 'preparing' and p_status in ('ready','cancelled')) or (o.status = 'ready' and p_status in ('completed','cancelled'))) then
    raise exception 'invalid status change';
  end if;
  update public.orders set status = p_status where id = p_order;
  if p_status = 'cancelled' then
    update public.dishes d set quantity = d.quantity + i.qty from public.order_items i where i.order_id = p_order and d.id = i.dish_id;
    insert into public.audit_logs(actor, action, restaurant_id, details)
    values (auth.uid(), 'order.cancelled', o.restaurant_id, jsonb_build_object('order', p_order));
  end if;
end $$;

-- Only the Super Admin publishes or hides reviews, so owners cannot bury bad ones. Owners can report.
create function public.moderate_review(p_review uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rest uuid;
begin
  if not public.is_super_admin() then raise exception 'not allowed'; end if;
  update public.reviews set status = p_status, reported = false where id = p_review returning restaurant_id into v_rest;
  insert into public.audit_logs(actor, action, restaurant_id, details)
  values (auth.uid(), 'review.' || p_status, v_rest, jsonb_build_object('review', p_review));
end $$;

create function public.report_review(p_review uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reviews set reported = true where id = p_review and public.has_role(restaurant_id, array['owner']);
  if not found then raise exception 'not allowed'; end if;
end $$;

create function public.set_branding(p_restaurant uuid, p_kind text, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_restaurant, array['owner']) or p_path not like p_restaurant::text || '/%' or p_kind not in ('logo','cover') then
    raise exception 'not allowed';
  end if;
  update public.restaurants set
    logo_path = case when p_kind = 'logo' then p_path else logo_path end,
    cover_path = case when p_kind = 'cover' then p_path else cover_path end
  where id = p_restaurant;
end $$;

create function public.add_kitchen_staff(p_restaurant uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.has_role(p_restaurant, array['owner']) then raise exception 'not allowed'; end if;
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then raise exception 'no user with that email'; end if;
  insert into public.restaurant_members values (p_restaurant, v_user, 'kitchen') on conflict do nothing;
  insert into public.audit_logs(actor, action, restaurant_id) values (auth.uid(), 'staff.added', p_restaurant);
end $$;

create function public.admin_save_plan(p_id text, p_name text, p_price int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'not allowed'; end if;
  insert into public.plans(id, name, price_bdt) values (p_id, p_name, p_price)
  on conflict (id) do update set name = excluded.name, price_bdt = excluded.price_bdt;
  insert into public.audit_logs(actor, action, details) values (auth.uid(), 'plan.saved', jsonb_build_object('plan', p_id, 'price', p_price));
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.public_menu(uuid), public.place_order(uuid, jsonb),
  public.order_status(uuid), public.submit_review(uuid, int, text) to anon;

-- instant kitchen updates
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
