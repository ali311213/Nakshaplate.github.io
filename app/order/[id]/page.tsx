import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase';
import { getLang } from '@/lib/lang';
import Live from '@/components/Live';
import { sendReview } from '../../actions';

export default async function Order({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { t } = await getLang();
  const { data: o } = await (await supabaseServer()).rpc('order_status', { p_order: id });
  if (!o) notFound();
  return (
    <div className="card stack">
      {(o.status === 'preparing' || o.status === 'ready') && <Live seconds={5} />}
      <h1>{t('Your order')}</h1>
      <p>{t('Table')} {o.table} · {t('Total')} ৳{o.total}</p>
      <p>{t('Order sent. Status:')} <strong>{t(o.status)}</strong></p>
      {error && <p className="error" role="alert">{error}</p>}
      {o.status === 'completed' && (o.reviewed ? <p>{t('Thank you for your review.')}</p> : (
        <form action={sendReview} className="stack">
          <input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={`/order/${id}`} />
          <label>{t('Rating (1-5)')}<input name="rating" type="number" min="1" max="5" required /></label>
          <textarea name="comment" placeholder={t('Comment')} maxLength={500} />
          <button>{t('Send review')}</button>
        </form>
      ))}
    </div>
  );
}
