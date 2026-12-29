import { requireUser } from '@/lib/supabase';
import { getLang } from '@/lib/lang';
import { signOut } from '../actions';

export default async function Dashboard() {
  const { supabase, user } = await requireUser();
  const { t } = await getLang();
  const { data } = await supabase.from('restaurant_members').select('role, restaurant_id, restaurants(name, status)').eq('user_id', user.id);
  return (
    <>
      <h1>{t('Your restaurants')}</h1>
      <div className="grid">
        {data?.map((m: any) => (
          <div className="card" key={m.restaurant_id}>
            <strong>{m.restaurants.name}</strong> <span className="muted">{m.restaurants.status}</span>
            <div className="row">
              {m.role === 'owner' && <a href={`/dashboard/${m.restaurant_id}`}>{t('Manage')}</a>}
              <a href={`/kitchen/${m.restaurant_id}`}>{t('Kitchen')}</a>
            </div>
          </div>
        ))}
      </div>
      <form action={signOut}><button className="ghost">{t('Sign out')}</button></form>
    </>
  );
}
