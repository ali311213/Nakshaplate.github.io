import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import { getLang } from '@/lib/lang';
import Live from '@/components/Live';
import { orderStatus } from '../../actions';

export default async function Kitchen({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase: db, user } = await requireUser();
  const { t } = await getLang();
  const { data: me } = await db.from('restaurant_members').select('role').eq('restaurant_id', id).eq('user_id', user.id).maybeSingle();
  if (!me) notFound();
  const { data: orders, error: loadError } = await db.from('orders').select('*, order_items(name, qty)')
    .eq('restaurant_id', id).in('status', ['preparing', 'ready']).order('created_at');
  return (
    <>
      <Live restaurant={id} />
      <h1>{t('Kitchen')}</h1>
      {(error || loadError) && <p className="error" role="alert">{error || loadError?.message}</p>}
      {orders && !orders.length && <p>{t('No open orders.')}</p>}
      <div className="grid">
        {orders?.map((o: any) => (
          <form action={orderStatus} className="card" key={o.id}>
            <input type="hidden" name="back" value={`/kitchen/${id}`} /><input type="hidden" name="id" value={o.id} />
            <h2 style={{ marginTop: 0 }}>{t('Table')} {o.table_label}</h2>
            <p className="muted">{new Date(o.created_at).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka' })} · {t(o.status)}</p>
            <ul>{o.order_items.map((i: any, n: number) => <li key={n}><strong>{i.qty}×</strong> {i.name}</li>)}</ul>
            <div className="row">
              <button name="status" value={o.status === 'preparing' ? 'ready' : 'completed'}>{t(o.status === 'preparing' ? 'Ready' : 'Completed')}</button>
              <button className="ghost" name="status" value="cancelled">{t('Cancel')}</button>
            </div>
          </form>
        ))}
      </div>
    </>
  );
}
