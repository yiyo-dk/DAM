import { useEffect, useRef } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

const WATCHED_TABLES = ['therapies', 'therapy_events', 'machines'] as const;
const DEBOUNCE_MS = 350;

export function useRealtimeRefresh(onChange: () => void): void {
  const callbackRef = useRef(onChange);

  useEffect(() => {
    callbackRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const supabase = getSupabaseClient();
    let timer: number | undefined;

    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => callbackRef.current(), DEBOUNCE_MS);
    }

    let channel = supabase.channel(
      `dam-live-${Math.random().toString(36).slice(2, 10)}`,
    );
    for (const table of WATCHED_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        schedule,
      );
    }
    channel.subscribe();

    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, []);
}
