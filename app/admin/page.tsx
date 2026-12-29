import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import { getLang } from '@/lib/lang';
import { createRestaurant, moderate, review, savePlan, setStatus, signOut } from '../actions';

const date = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' }) : '—');
const Back = () => <input type="hidden" name="back" value="/admin" />;

export default async function Admin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { supabase: db, isAdmin } = await requireUser();
  if (!isAdmin) notFound();
  const { t } = await getLang();
  const { error } = await searchParams;
  const [pending, restaurants, plans, reviews, logs] = await Promise.all([
    db.from('renewal_requests').select('*, restaurants(name), plans(name)', { count: 'exact' }).eq('status', 'pending').order('created_at'),
    db.from('restaurants').select('*, subscriptions(expires_at, plan_id)').order('name'),
    db.from('plans').select('*').order('price_bdt'),
    db.from('reviews').select('*, restaurants(name)').or('status.eq.pending,reported.eq.true').order('created_at'),
    db.from('audit_logs').select('*').order('id', { ascending: false }).limit(30),
  ]);
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('Super Admin')}</h1>
        <form action={signOut}><button className="ghost">{t('Sign out')}</button></form>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="card">{t('Pending Renewal Requests')}<div className="stat">{pending.error ? '?' : pending.count}</div></div>
      <div className="grid">
        {pending.data?.map((r: any) => (
          <div className="card" key={r.id}>
            <strong>{r.restaurants.name}</strong>
            <div>{t('Plan')}: {r.plans.name} — ৳{r.amount_bdt}</div>
            <div>{t('Expires')}: {date(r.expiry_at_request)}</div>
            <div>{t('Payment')}: {r.method === 'bkash' ? 'bKash' : 'Nagad'} · {r.sender_number} · {r.trx_id}</div>
            <form action={review} className="row">
              <Back /><input type="hidden" name="id" value={r.id} />
              <input name="note" placeholder="Note" />
              <button name="ok" value="1">{t('Approve')}</button>
              <button className="ghost" name="ok" value="0">{t('Reject')}</button>
            </form>
          </div>
        ))}
      </div>

      <h2>{t('Restaurants')}</h2>
      <form action={createRestaurant} className="row">
        <Back />
        <input name="name" placeholder={t('Name')} required />
        <input name="slug" placeholder={t('Link name (a-z, 0-9, -)')} pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
        <input name="email" type="email" placeholder={t('Owner email')} required />
        <select name="plan">{plans.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <button>{t('Create restaurant')}</button>
      </form>
      <div className="grid">
        {restaurants.data?.map((r: any) => {
          const sub = Array.isArray(r.subscriptions) ? r.subscriptions[0] : r.subscriptions;
          return (
            <form action={setStatus} className="card" key={r.id}>
              <Back /><input type="hidden" name="id" value={r.id} />
              <strong>{r.name}</strong> <span className="muted">{r.status}</span>
              <div>{t('Expires')}: {sub?.expires_at ? date(sub.expires_at) : t('Not activated')}</div>
              <button className="ghost" name="status" value={r.status === 'active' ? 'suspended' : 'active'}>{r.status === 'active' ? t('Suspend') : t('Activate')}</button>
            </form>
          );
        })}
      </div>

      <h2>{t('Plans')}</h2>
      {plans.data?.map((p) => (
        <form action={savePlan} className="row" key={p.id}>
          <Back /><input type="hidden" name="id" value={p.id} />
          <input name="name" defaultValue={p.name} required />
          <input name="price" type="number" min="0" defaultValue={p.price_bdt} required />
          <button>{t('Save')}</button>
        </form>
      ))}

      <h2>{t('Reviews')}</h2>
      {reviews.data?.map((r: any) => (
        <form action={moderate} className="card" key={r.id}>
          <Back /><input type="hidden" name="id" value={r.id} />
          <strong>{r.restaurants.name}</strong> {'★'.repeat(r.rating)} {r.reported && <span className="muted">{t('Reported')}</span>}
          <p>{r.comment}</p>
          <div className="row"><button name="status" value="published">{t('Publish')}</button><button className="ghost" name="status" value="hidden">{t('Hide')}</button></div>
        </form>
      ))}

      <h2>{t('Audit log')}</h2>
      {logs.data?.map((l) => <div className="muted" key={l.id}>{new Date(l.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })} — {l.action}</div>)}
    </>
  );
}
