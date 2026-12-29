import { cookies } from 'next/headers';
import { tr, type Lang } from './i18n';

export async function getLang() {
  const lang: Lang = (await cookies()).get('lang')?.value === 'bn' ? 'bn' : 'en';
  return { lang, t: tr(lang) };
}
export const media = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${path}`;
