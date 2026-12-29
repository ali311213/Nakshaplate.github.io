'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { placeOrder } from '@/app/actions';
import { pick, tr, type Lang } from '@/lib/i18n';

export default function Cart({ token, lang, categories, dishes, base }: { token: string; lang: Lang; categories: any[]; dishes: any[]; base: string }) {
  const t = tr(lang);
  const router = useRouter();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = (d: any, by: number) =>
    setCart((c) => ({ ...c, [d.id]: Math.max(0, Math.min((c[d.id] ?? 0) + by, d.quantity ?? 20, 20)) }));
  const chosen = dishes.filter((d) => cart[d.id]);
  const total = chosen.reduce((sum, d) => sum + Number(d.price) * cart[d.id], 0);

  async function send() {
    setBusy(true); setError('');
    const res = await placeOrder(token, chosen.map((d) => ({ dish: d.id, qty: cart[d.id] }))).catch(() => ({ error: 'Network error' }));
    if ('id' in res) router.push(`/order/${res.id}`);
    else { setError(res.error ?? 'Error'); setBusy(false); }
  }

  return (
    <>
      {categories.map((c) => {
        const list = dishes.filter((d) => d.category_id === c.id);
        return list.length ? (
          <section key={c.id}>
            <h2>{pick(lang, c, 'name')}</h2>
            <div className="grid">
              {list.map((d) => (
                <article className="card" key={d.id}>
                  {d.photo_path && <img className="photo" loading="lazy" src={base + d.photo_path} alt="" />}
                  <h3>{pick(lang, d, 'name')} · ৳{d.price}</h3>
                  <p className="muted">{pick(lang, d, 'description')}</p>
                  {cart[d.id] ? (
                    <div className="row"><button className="ghost" onClick={() => change(d, -1)} aria-label="less">−</button><strong>{cart[d.id]}</strong><button className="ghost" onClick={() => change(d, 1)} aria-label="more">+</button></div>
                  ) : <button onClick={() => change(d, 1)}>{t('Add to cart')}</button>}
                </article>
              ))}
            </div>
          </section>
        ) : null;
      })}
      {(chosen.length > 0 || error) && (
        <div className="cart">
          {error && <p className="error" role="alert">{error}</p>}
          <strong>{t('Your cart')}</strong>
          {chosen.map((d) => <div key={d.id}>{cart[d.id]}× {pick(lang, d, 'name')}</div>)}
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>{t('Total')}: ৳{total}</strong>
            <button onClick={send} disabled={busy || !chosen.length}>{t('Place order')}</button>
          </div>
        </div>
      )}
    </>
  );
}
