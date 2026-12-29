import { supabaseServer } from '@/lib/supabase';
import { getLang, media } from '@/lib/lang';
import Cart from '@/components/Cart';

export default async function Menu({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { lang, t } = await getLang();
  const { data } = await (await supabaseServer()).rpc('public_menu', { p_token: token });
  if (!data) return <p>{t('This menu is not available.')}</p>;
  const { restaurant: r, rating, reviews } = data;
  return (
    <>
      {r.cover && <img className="cover" src={media(r.cover)} alt="" />}
      <div className="row">
        {r.logo && <img className="logo" src={media(r.logo)} alt="" />}
        <div><h1 style={{ margin: 0 }}>{r.name}</h1><div>{t('Table')} <strong>{data.table}</strong>{rating.count > 0 && ` · ★ ${rating.average} (${rating.count})`}</div></div>
      </div>
      <Cart token={token} lang={lang} categories={data.categories} dishes={data.dishes} base={media('')} />
      {reviews.length > 0 && <><h2>{t('Reviews')}</h2>{reviews.map((v: any, i: number) => <div className="card" key={i}>{'★'.repeat(v.rating)}<p>{v.comment}</p></div>)}</>}
    </>
  );
}
