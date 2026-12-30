
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import QRCode from 'qrcode';
import { requireUser } from '@/lib/supabase';
import { getLang, media } from '@/lib/lang';
import {
  addRow,
  addStaff,
  deleteRow,
  renew,
  report,
  saveBranding,
  saveDish,
} from '../../actions';
import MenuThemeEditor from '@/components/MenuThemeEditor';

export default async function Manage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;

  const { supabase: db, user } = await requireUser();
  const { t } = await getLang();

  const { data: me } = await db
    .from('restaurant_members')
    .select('role')
    .eq('restaurant_id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (me?.role !== 'owner') notFound();

  const [r, sub, plans, requests, cats, dishes, tables, reviews] =
    await Promise.all([
      db.from('restaurants').select('*').eq('id', id).single(),
      db.from('subscriptions').select('*').eq('restaurant_id', id).single(),
      db.from('plans').select('*').eq('active', true),
      db
        .from('renewal_requests')
        .select('status, trx_id, review_note')
        .eq('restaurant_id', id)
        .order('created_at', { ascending: false })
        .limit(1),
      db
        .from('categories')
        .select('*')
        .eq('restaurant_id', id)
        .order('name_en'),
      db
        .from('dishes')
        .select('*')
        .eq('restaurant_id', id)
        .order('name_en'),
      db
        .from('dining_tables')
        .select('*')
        .eq('restaurant_id', id)
        .order('label'),
      db
        .from('reviews')
        .select('*')
        .eq('restaurant_id', id)
        .order('created_at', { ascending: false }),
    ]);

  const h = await headers();
  const site =
    process.env.NEXT_PUBLIC_SITE_URL || `http://${h.get('host')}`;

  const qr = await Promise.all(
    (tables.data ?? []).map(async (tb) => ({
      ...tb,
      url: `${site}/m/${tb.token}`,
      img: await QRCode.toDataURL(`${site}/m/${tb.token}`, {
        width: 400,
      }),
    }))
  );

  const last = requests.data?.[0];
  const expires = sub.data?.expires_at;

  const hidden = (
    <>
      <input
        type="hidden"
        name="back"
        value={`/dashboard/${id}`}
      />
      <input type="hidden" name="id" value={id} />
    </>
  );

  const dishForm = (d?: any) => (
    <form action={saveDish} className="stack">
      {hidden}

      {d && <input type="hidden" name="row" value={d.id} />}

      <select
        name="category"
        defaultValue={d?.category_id}
        required
        aria-label={t('Category')}
      >
        {cats.data?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name_en}
          </option>
        ))}
      </select>

      <input
        name="name_en"
        placeholder={t('Dish name')}
        defaultValue={d?.name_en}
        required
        maxLength={80}
      />

      <input
        name="name_bn"
        placeholder={t('Dish name (Bangla)')}
        defaultValue={d?.name_bn ?? ''}
        maxLength={80}
      />

      <textarea
        name="description_en"
        placeholder={t('Description')}
        defaultValue={d?.description_en ?? ''}
        maxLength={400}
      />

      <textarea
        name="description_bn"
        placeholder={t('Description (Bangla)')}
        defaultValue={d?.description_bn ?? ''}
        maxLength={400}
      />

      <input
        name="price"
        type="number"
        step="0.01"
        min="0"
        placeholder={t('Price (৳)')}
        defaultValue={d?.price}
        required
      />

      <input
        name="quantity"
        type="number"
        min="0"
        placeholder={t('Quantity (empty = unlimited)')}
        defaultValue={d?.quantity ?? ''}
      />

      <label>
        <input
          name="available"
          type="checkbox"
          defaultChecked={d?.available ?? true}
        />
        {' '}{t('Available')}
      </label>

      <label className="muted">
        {t('Photo (JPG, PNG, WebP, max 2 MB)')}
        <input
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
        />
      </label>

      <button>{d ? t('Save') : t('Add')}</button>
    </form>
  );

  const remove = (table: string, row: string) => (
    <form action={deleteRow}>
      {hidden}
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="row" value={row} />
      <button className="ghost">{t('Delete')}</button>
    </form>
  );

  return (
    <>
      <h1>{r.data?.name}</h1>

      <p>
        <a href={`/kitchen/${id}`}>{t('Kitchen')}</a>
      </p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <h2>{t('Subscription')}</h2>

      <div className="card">
        <p>
          {t('Expires')}:{' '}
          {expires
            ? new Date(expires).toLocaleDateString('en-GB', {
                timeZone: 'Asia/Dhaka',
              })
            : t('Not activated')}
        </p>

        {last?.status === 'pending' ? (
          <p>
            {t('Waiting for verification.')} ({last.trx_id})
          </p>
        ) : (
          <details>
            <summary>
              <strong>{t('Renew')}</strong>
            </summary>

            <p className="muted">
              {t('Send the money first, then submit these details.')}
              <br />
              bKash: {process.env.NEXT_PUBLIC_BKASH_NUMBER || '—'}
              {' · '}
              Nagad: {process.env.NEXT_PUBLIC_NAGAD_NUMBER || '—'}
            </p>

            {last?.status === 'rejected' && (
              <p className="error">
                {t('Reject')}: {last.trx_id} {last.review_note}
              </p>
            )}

            <form action={renew} className="stack">
              {hidden}

              <select name="plan">
                {plans.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ৳{p.price_bdt}
                  </option>
                ))}
              </select>

              <select name="method">
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
              </select>

              <input
                name="sender"
                inputMode="numeric"
                pattern="01[3-9][0-9]{8}"
                placeholder={t('Your mobile number')}
                required
              />

              <input
                name="trx"
                pattern="[A-Za-z0-9]{6,30}"
                placeholder={t('Transaction ID')}
                required
              />

              <button>{t('Renew')}</button>
            </form>
          </details>
        )}
      </div>

      <h2>{t('Logo')} / {t('Cover image')}</h2>

      <div className="grid">
        {(['logo', 'cover'] as const).map((kind) => (
          <form
            action={saveBranding}
            className="card stack"
            key={kind}
          >
            {hidden}

            <input type="hidden" name="kind" value={kind} />

            <strong>
              {t(kind === 'logo' ? 'Logo' : 'Cover image')}
            </strong>

            {r.data?.[`${kind}_path`] && (
              <img
                className={kind}
                src={media(r.data[`${kind}_path`])}
                alt=""
              />
            )}

            <input
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
            />

            <button>{t('Upload')}</button>
          </form>
        ))}
      </div>

      {/* NEW: Restaurant Menu Theme Customizer */}
      <MenuThemeEditor
        restaurantId={id}
        initialTheme={r.data?.menu_theme}
      />

      <h2>{t('Categories')}</h2>

      <form action={addRow} className="row">
        {hidden}
        <input
          type="hidden"
          name="table"
          value="categories"
        />
        <input
          name="name"
          placeholder={t('Name')}
          required
        />
        <input name="name_bn" placeholder="বাংলা" />
        <button>{t('Add')}</button>
      </form>

      {cats.data?.map((c) => (
        <div className="row" key={c.id}>
          {c.name_en} {c.name_bn}
          {remove('categories', c.id)}
        </div>
      ))}

      <h2>{t('Menu')}</h2>

      {cats.data?.length ? (
        <details className="card">
          <summary>
            <strong>{t('Add')}</strong>
          </summary>
          {dishForm()}
        </details>
      ) : null}

      <div className="grid">
        {dishes.data?.map((d) => (
          <div className="card" key={d.id}>
            {d.photo_path && (
              <img
                className="photo"
                src={media(d.photo_path)}
                alt=""
              />
            )}

            <strong>{d.name_en}</strong> · ৳{d.price}

            <details>
              <summary>{t('Manage')}</summary>
              {dishForm(d)}
              {remove('dishes', d.id)}
            </details>
          </div>
        ))}
      </div>

      <h2>{t('Tables and QR codes')}</h2>

      <form action={addRow} className="row">
        {hidden}
        <input
          type="hidden"
          name="table"
          value="dining_tables"
        />
        <input
          name="name"
          placeholder={t('Table name')}
          required
          maxLength={20}
        />
        <button>{t('Add')}</button>
      </form>

      <div className="grid">
        {qr.map((tb) => (
          <div className="card" key={tb.id}>
            <strong>
              {t('Table')} {tb.label}
            </strong>

            <img
              className="photo"
              style={{ aspectRatio: '1' }}
              src={tb.img}
              alt={`QR ${tb.label}`}
            />

            <div className="row">
              <a href={tb.img} download={`table-${tb.label}.png`}>
                PNG
              </a>

              <a href={tb.url}>{t('Menu')}</a>

              {remove('dining_tables', tb.id)}
            </div>
          </div>
        ))}
      </div>

      <h2>{t('Kitchen')}</h2>

      <form action={addStaff} className="row">
        {hidden}

        <input
          name="email"
          type="email"
          placeholder={t('Kitchen staff email')}
          required
        />

        <button>{t('Add')}</button>
      </form>

      <h2>{t('Reviews')}</h2>

      {reviews.data?.map((v) => (
        <form action={report} className="card" key={v.id}>
          <input
            type="hidden"
            name="back"
            value={`/dashboard/${id}`}
          />

          <input
            type="hidden"
            name="id"
            value={v.id}
          />

          {'★'.repeat(v.rating)}{' '}
          <span className="muted">{v.status}</span>

          <p>{v.comment}</p>

          <button
            className="ghost"
            disabled={v.reported}
          >
            {v.reported ? t('Reported') : t('Report')}
          </button>
        </form>
      ))}
    </>
  );
}
