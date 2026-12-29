import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
// Minimal stand-in for what Supabase provides.
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  create schema storage;
  create table storage.buckets(id text, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
  create table storage.objects(bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant insert, select, delete on storage.objects to authenticated;
`);
await db.exec(readFileSync('supabase/migrations/0001_core.sql', 'utf8'));
for (const f of ['0002_menu_orders_reviews', '0003_storage']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
await db.exec(readFileSync('supabase/seed.sql', 'utf8'));

const id = n => `00000000-0000-0000-0000-00000000000${n}`;
const [admin, ownerA, ownerB, cook] = [1, 2, 3, 4].map(id);
for (const [u, e] of [[admin,'admin@x.bd'],[ownerA,'a@x.bd'],[ownerB,'b@x.bd'],[cook,'k@x.bd']])
  await db.query('insert into auth.users values ($1,$2)', [u, e]);
await db.query('insert into platform_admins values ($1)', [admin]);

async function as(uid, sql, params = []) {
  await db.query(`select set_config('test.uid', $1, false)`, [uid ?? '']);
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
  try { return (await db.query(sql, params)).rows; }
  finally { await db.exec('reset role'); }
}
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const denied = (p, re = /not allowed|permission denied/) => assert.rejects(p, re);

const create = (slug, email) => as(admin, `select admin_create_restaurant($1,$1,$2,'monthly') id`, [slug, email]);
const [{ id: A }] = await create('resto-a', 'a@x.bd');
const [{ id: B }] = await create('resto-b', 'b@x.bd');
await db.query(`insert into restaurant_members values ($1,$2,'kitchen')`, [A, cook]);
const renew = (u, r, trx) => as(u, `select request_renewal($1,'monthly','bkash','01712345678',$2) id`, [r, trx]);
const expiry = async r => (await as(admin, 'select expires_at e from subscriptions where restaurant_id=$1', [r]))[0].e;

await test('owner sees only own restaurant', async () =>
  assert.deepEqual((await as(ownerA, 'select slug from restaurants')).map(r => r.slug), ['resto-a']));
await test('anonymous visitor reads nothing', () => denied(as(null, 'select * from restaurants')));
await test('owner cannot write tables directly', async () => {
  await denied(as(ownerA, `update subscriptions set expires_at = now() + interval '10 years'`));
  await denied(as(ownerA, `insert into platform_admins values ($1)`, [ownerA]));
});
await test('owner cannot create or suspend restaurants', async () => {
  await denied(as(ownerA, `select admin_create_restaurant('x','x','a@x.bd','monthly')`));
  await denied(as(ownerA, `select admin_set_status($1,'suspended')`, [B]));
});
await test('owner cannot renew another restaurant; kitchen cannot renew', async () => {
  await denied(renew(ownerA, B, 'TRX000001'));
  await denied(renew(cook, A, 'TRX000001'));
});
const [{ id: req }] = await renew(ownerA, A, 'trx000001');
await test('request does not activate anything', async () => assert.equal(await expiry(A), null));
await test('other owner and kitchen cannot see the request', async () => {
  for (const u of [ownerB, cook]) assert.equal((await as(u, 'select * from renewal_requests')).length, 0);
});
await test('one pending request per restaurant', () => assert.rejects(renew(ownerA, A, 'TRX000002'), /one_pending/));
await test('transaction ID cannot be reused', () => assert.rejects(renew(ownerB, B, 'TRX000001'), /trx_used_once/));
await test('owner cannot approve own request', () => denied(as(ownerA, 'select admin_review_renewal($1,true)', [req])));
await test('admin approval activates once', async () => {
  await as(admin, 'select admin_review_renewal($1,true)', [req]);
  assert.ok(await expiry(A) > new Date());
  await assert.rejects(as(admin, 'select admin_review_renewal($1,true)', [req]), /not pending/);
});
await test('early renewal adds to current expiry', async () => {
  const before = await expiry(A);
  const [{ id: r2 }] = await renew(ownerA, A, 'TRX000003');
  await as(admin, 'select admin_review_renewal($1,true)', [r2]);
  assert.ok(await expiry(A) - before > 27 * 864e5);
});
await test('rejection leaves subscription unchanged', async () => {
  const [{ id: r3 }] = await renew(ownerB, B, 'TRX000004');
  await as(admin, `select admin_review_renewal($1,false,'no such payment')`, [r3]);
  assert.equal(await expiry(B), null);
});
await test('audit log is admin-only', async () => {
  assert.equal((await as(ownerA, 'select * from audit_logs')).length, 0);
  assert.ok((await as(admin, 'select * from audit_logs')).length >= 7);
});

const one = async (u, sql, p) => (await as(u, sql, p))[0];
const { id: cat } = await one(ownerA, `insert into categories(restaurant_id,name_en) values ($1,'Rice') returning id`, [A]);
const { id: dish } = await one(ownerA, `insert into dishes(restaurant_id,category_id,name_en,price,quantity) values ($1,$2,'Biryani',250,5) returning id`, [A, cat]);
const { token } = await one(ownerA, `insert into dining_tables(restaurant_id,label) values ($1,'T1') returning token`, [A]);
const order = qty => one(null, 'select place_order($1,$2) id', [token, JSON.stringify([{ dish, qty }])]);

await test('owner cannot add to another restaurant menu', async () => {
  await assert.rejects(as(ownerB, `insert into categories(restaurant_id,name_en) values ($1,'x')`, [A]), /row-level security/);
  await assert.rejects(as(ownerB, `insert into dishes(restaurant_id,category_id,name_en,price) values ($1,$2,'x',1)`, [B, cat]), /foreign key/);
});
await test('customer sees the menu through the table token only', async () => {
  assert.equal((await one(null, 'select public_menu($1) m', [token])).m.dishes.length, 1);
  await denied(as(null, 'select * from dishes'));
});
let oid;
await test('order uses database price and reduces stock', async () => {
  oid = (await order(2)).id;
  assert.equal(Number((await one(ownerA, 'select total from orders where id=$1', [oid])).total), 500);
  assert.equal((await one(ownerA, 'select quantity q from dishes where id=$1', [dish])).q, 3);
});
await test('cannot order more than stock or a negative amount', async () => {
  await assert.rejects(order(4), /no longer available/);
  await assert.rejects(order(-1), /no longer available/);
});
await test('other restaurants cannot see or change the order', async () => {
  assert.equal((await as(ownerB, 'select * from orders')).length, 0);
  await denied(as(ownerB, `select set_order_status($1,'ready')`, [oid]));
  await denied(as(null, `select set_order_status($1,'ready')`, [oid]));
});
await test('review needs a completed order', () => assert.rejects(as(null, `select submit_review($1,5,'x')`, [oid]), /completed/));
await test('kitchen moves the order forward', async () => {
  await as(cook, `select set_order_status($1,'ready')`, [oid]);
  await as(cook, `select set_order_status($1,'completed')`, [oid]);
});
await test('review stays private until the Super Admin publishes it', async () => {
  await as(null, `select submit_review($1,4,'Good')`, [oid]);
  const count = async () => (await one(null, 'select public_menu($1) m', [token])).m.reviews.length;
  assert.equal(await count(), 0);
  const { id: rv } = await one(ownerA, 'select id from reviews');
  await denied(as(ownerA, `select moderate_review($1,'published')`, [rv]));
  await as(admin, `select moderate_review($1,'published')`, [rv]);
  assert.equal(await count(), 1);
});
await test('cancelling returns stock', async () => {
  const { id } = await order(3);
  await as(cook, `select set_order_status($1,'cancelled')`, [id]);
  assert.equal((await one(ownerA, 'select quantity q from dishes where id=$1', [dish])).q, 3);
});
await test('uploads are limited to your own folder', async () => {
  await as(ownerA, `insert into storage.objects values ('media',$1)`, [`${A}/a.png`]);
  await assert.rejects(as(ownerA, `insert into storage.objects values ('media',$1)`, [`${B}/a.png`]), /row-level security/);
});
await test('suspended restaurant takes no orders', async () => {
  await as(admin, `select admin_set_status($1,'suspended')`, [A]);
  await assert.rejects(order(1), /not available/);
});
console.log(`\n${n} tests passed`);
