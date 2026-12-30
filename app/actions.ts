'use server';
import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase';

// Permissions are enforced by the database; these actions only pass the request on.
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
function done(f: FormData, error?: { message: string } | null): never {
  const back = s(f, 'back');
  const path = back.startsWith('/') && !back.startsWith('//') ? back : '/';
  revalidatePath(path);
  redirect(error ? `${path}?error=${encodeURIComponent(error.message.slice(0, 150))}` : path);
}
async function rpc(f: FormData, fn: string, args: object) {
  const db = await supabaseServer();
  done(f, (await db.rpc(fn, args)).error);
}

export async function signIn(f: FormData) {
  const db = await supabaseServer();
  const { error } = await db.auth.signInWithPassword({ email: s(f, 'email'), password: String(f.get('password')) });
  redirect(error ? '/login?error=1' : '/');
}
export async function signOut() {
  await (await supabaseServer()).auth.signOut();
  redirect('/login');
}
export async function setLang(f: FormData) {
  (await cookies()).set('lang', s(f, 'lang') === 'bn' ? 'bn' : 'en', { maxAge: 31536000, path: '/' });
  revalidatePath('/', 'layout');
}

export async function createRestaurant(f: FormData) {
  await rpc(f, 'admin_create_restaurant', { p_name: s(f, 'name'), p_slug: s(f, 'slug'), p_owner_email: s(f, 'email'), p_plan: s(f, 'plan') });
}
export async function setStatus(f: FormData) { await rpc(f, 'admin_set_status', { p_restaurant: s(f, 'id'), p_status: s(f, 'status') }); }
export async function savePlan(f: FormData) { await rpc(f, 'admin_save_plan', { p_id: s(f, 'id'), p_name: s(f, 'name'), p_price: Number(s(f, 'price')) }); }
export async function review(f: FormData) { await rpc(f, 'admin_review_renewal', { p_request: s(f, 'id'), p_approve: s(f, 'ok') === '1', p_note: s(f, 'note') || null }); }
export async function moderate(f: FormData) { await rpc(f, 'moderate_review', { p_review: s(f, 'id'), p_status: s(f, 'status') }); }
export async function report(f: FormData) { await rpc(f, 'report_review', { p_review: s(f, 'id') }); }
export async function renew(f: FormData) {
  await rpc(f, 'request_renewal', { p_restaurant: s(f, 'id'), p_plan: s(f, 'plan'), p_method: s(f, 'method'), p_sender: s(f, 'sender'), p_trx: s(f, 'trx') });
}
export async function addStaff(f: FormData) { await rpc(f, 'add_kitchen_staff', { p_restaurant: s(f, 'id'), p_email: s(f, 'email') }); }
export async function orderStatus(f: FormData) { await rpc(f, 'set_order_status', { p_order: s(f, 'id'), p_status: s(f, 'status') }); }
export async function sendReview(f: FormData) { await rpc(f, 'submit_review', { p_order: s(f, 'id'), p_rating: Number(s(f, 'rating')), p_comment: s(f, 'comment') }); }

export async function addRow(f: FormData) {
  const db = await supabaseServer();
  const restaurant_id = s(f, 'id');
  const table = s(f, 'table') === 'dining_tables' ? 'dining_tables' : 'categories';
  const row: Record<string, unknown> = table === 'categories' ? { restaurant_id, name_en: s(f, 'name'), name_bn: s(f, 'name_bn') || null } : { restaurant_id, label: s(f, 'name') };
  done(f, (await db.from(table).insert(row)).error);
}
export async function deleteRow(f: FormData) {
  const db = await supabaseServer();
  const table = ['categories', 'dishes', 'dining_tables'].find((t) => t === s(f, 'table'))!;
  done(f, (await db.from(table).delete().eq('id', s(f, 'row'))).error);
}

const TYPES = [
  { ext: 'jpg', type: 'image/jpeg', ok: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', type: 'image/png', ok: (b: Buffer) => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' },
  { ext: 'webp', type: 'image/webp', ok: (b: Buffer) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];
/** Checks the file's real bytes (not its name), then stores it under the restaurant's folder. */
async function upload(f: FormData, restaurant: string) {
  const file = f.get('photo');
  if (!(file instanceof File) || !file.size) return {};
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = TYPES.find((t) => t.ok(bytes));
  if (!kind || file.size > 2 * 1024 * 1024) return { error: { message: 'Only JPG, PNG or WebP up to 2 MB.' } };
  const path = `${restaurant}/${randomUUID()}.${kind.ext}`;
  const db = await supabaseServer();
  const { error } = await db.storage.from('media').upload(path, bytes, { contentType: kind.type });
  return { path: error ? undefined : path, error };
}

export async function saveDish(f: FormData) {
  const restaurant_id = s(f, 'id');
  const { path, error } = await upload(f, restaurant_id);
  if (error) done(f, error);
  const db = await supabaseServer();
  const row = {
    restaurant_id, category_id: s(f, 'category'), name_en: s(f, 'name_en'), name_bn: s(f, 'name_bn') || null,
    description_en: s(f, 'description_en') || null, description_bn: s(f, 'description_bn') || null,
    price: Number(s(f, 'price')), quantity: s(f, 'quantity') === '' ? null : Number(s(f, 'quantity')),
    available: f.get('available') === 'on', ...(path ? { photo_path: path } : {}),
  };
  const dish = s(f, 'row');
  done(f, (dish ? await db.from('dishes').update(row).eq('id', dish) : await db.from('dishes').insert(row)).error);
}
export async function saveBranding(f: FormData) {
  const id = s(f, 'id');
  const { path, error } = await upload(f, id);
  if (error || !path) done(f, error);
  await rpc(f, 'set_branding', { p_restaurant: id, p_kind: s(f, 'kind'), p_path: path });
}

export async function placeOrder(token: string, items: { dish: string; qty: number }[]) {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('place_order', { p_token: token, p_items: items });
  return error ? { error: error.message } : { id: data as string };
}


export async function saveMenuTheme(f: FormData) {
  const preset = s(f, 'preset');
  const background = s(f, 'background');
  const primary = s(f, 'primary');
  const card = s(f, 'card');

  const validPresets = [
    'classic', 'dark', 'green', 'ocean', 'pink'
  ];

  const validColor = /^#[0-9a-fA-F]{6}$/;

  if (
    !validPresets.includes(preset) ||
    !validColor.test(background) ||
    !validColor.test(primary) ||
    !validColor.test(card)
  ) {
    done(f, { message: 'Invalid theme settings' });
  }

  await rpc(f, 'save_menu_theme', {
    p_restaurant: s(f, 'id'),
    p_preset: preset,
    p_background: background,
    p_primary: primary,
    p_card: card,
  });
}

