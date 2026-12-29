'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';

/** Refreshes the page when orders change (realtime), with a timer as backup. */
export default function Live({ restaurant, seconds = 10 }: { restaurant?: string; seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    if (!restaurant) return () => clearInterval(timer);
    const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    const channel = db.channel(`orders-${restaurant}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurant}` }, () => router.refresh())
      .subscribe();
    return () => { clearInterval(timer); db.removeChannel(channel); };
  }, [restaurant, seconds, router]);
  return null;
}
