import './globals.css';
import { getLang } from '@/lib/lang';
import { setLang } from './actions';

export const metadata = { title: 'Naksha Plate', description: 'Scan it, see the naksha, taste the plate.' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang } = await getLang();
  return (
    <html lang={lang}>
      <body>
        <header>
          <a href="/" className="brand">Naksha <em>Plate</em></a>
          <form action={setLang}><button className="ghost" name="lang" value={lang === 'en' ? 'bn' : 'en'}>{lang === 'en' ? 'বাংলা' : 'English'}</button></form>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
