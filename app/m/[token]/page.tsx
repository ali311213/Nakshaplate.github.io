
import { supabaseServer } from '@/lib/supabase';
import { getLang, media } from '@/lib/lang';
import Cart from '@/components/Cart';
import type { CSSProperties } from 'react';

export default async function Menu({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { lang, t } = await getLang();

  const { data } = await (await supabaseServer()).rpc('public_menu', {
    p_token: token,
  });

  if (!data) {
    return <p>{t('This menu is not available.')}</p>;
  }

  const { restaurant: r, rating, reviews } = data;

  // Restaurant theme settings
  const theme = r.theme ?? {
    preset: 'classic',
    background: '#faf6ef',
    primary: '#9a3412',
    card: '#ffffff',
  };

  const themeStyles = {
    backgroundColor: theme.background,
    color: theme.primary,
    '--menu-primary': theme.primary,
    '--menu-card': theme.card,
  } as CSSProperties;

  return (
    <div className="menu-theme" style={themeStyles}>
      {r.cover && (
        <img
          className="cover"
          src={media(r.cover)}
          alt=""
        />
      )}

      <div className="row">
        {r.logo && (
          <img
            className="logo"
            src={media(r.logo)}
            alt=""
          />
        )}

        <div>
          <h1 style={{ margin: 0 }}>{r.name}</h1>

          <div>
            {t('Table')} <strong>{data.table}</strong>

            {rating.count > 0 &&
              ` · ★ ${rating.average} (${rating.count})`}
          </div>
        </div>
      </div>

      <Cart
        token={token}
        lang={lang}
        categories={data.categories}
        dishes={data.dishes}
        base={media('')}
      />

      {reviews.length > 0 && (
        <>
          <h2>{t('Reviews')}</h2>

          {reviews.map((v: any, i: number) => (
            <div className="card" key={i}>
              {'★'.repeat(v.rating)}
              <p>{v.comment}</p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
