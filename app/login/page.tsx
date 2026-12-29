import { getLang } from '@/lib/lang';
import { signIn } from '../actions';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { t } = await getLang();
  return (
    <form action={signIn} className="stack card" style={{ margin: '2rem auto' }}>
      <h1>{t('Sign in')}</h1>
      <p className="muted">Scan it, see the naksha, taste the plate.</p>
      {error && <p className="error" role="alert">{t('Wrong email or password.')}</p>}
      <input name="email" type="email" placeholder={t('Email')} autoComplete="email" required />
      <input name="password" type="password" placeholder={t('Password')} autoComplete="current-password" required />
      <button>{t('Sign in')}</button>
    </form>
  );
}
