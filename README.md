# Naksha Plate

## Setup
1. Install Node.js LTS (nodejs.org). Create a Supabase project.
2. In the Supabase SQL editor run, in this order: `supabase/migrations/0001_core.sql`, `0002_menu_orders_reviews.sql`,
   `0003_storage.sql`, then `supabase/seed.sql`. (If you already ran 0001 and seed, run only 0002 and 0003.)
3. Turn OFF public sign-ups. Create users (you, owners, kitchen staff) under Authentication > Users.
4. Make yourself Super Admin: `insert into public.platform_admins select id from auth.users where email = 'YOU';`
5. Copy `.env.example` to `.env.local` and fill it in. Never use the service-role/secret key.
6. `npm install`, then `npm run dev`, then open http://localhost:3000

## First run
1. Sign in as Super Admin, set the plan price, create a restaurant with the owner's email.
2. Sign in as the owner: add a category, dishes, a table. Open the table's Menu link and place an order.
3. Open Kitchen, mark it Ready then Completed, leave a review, then publish it as Super Admin.
4. As owner tap Renew; approve it as Super Admin.

## Testing with a phone
Set `NEXT_PUBLIC_SITE_URL=http://YOUR-PC-IP:3000` (find the IP with `ipconfig`), restart, keep the phone on the same Wi-Fi,
and only then print or scan the QR codes. Print final QR codes after the site has its real address.

## Before launch
- `npm test` checks the access rules in an in-memory Postgres with stand-ins for Supabase. Repeat key checks on the real project.
- Turn on MFA for your Supabase account and set Auth rate limits. MFA for the app's Super Admin login is not built.
- Set up database backups. Have someone independent review security.
- Ordering needs only the table's QR link, so someone who saves it could order from outside; staff should confirm odd orders.
- Old photos are not deleted when replaced. Some error messages are in English only.
