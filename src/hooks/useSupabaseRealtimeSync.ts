import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase/client';

export type RealtimeSyncStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'error';

export interface RealtimeTableWatch {
  table: string;
  schema?: string;
  event?: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
  filter?: string;
}

interface UseSupabaseRealtimeSyncOptions {
  channelKey: string;
  tables: RealtimeTableWatch[];
  enabled?: boolean;
  debounceMs?: number;
  onSync: (changedTables: string[]) => void | Promise<void>;
}

export function useSupabaseRealtimeSync({
  channelKey,
  tables,
  enabled = true,
  debounceMs = 260,
  onSync,
}: UseSupabaseRealtimeSyncOptions): { status: RealtimeSyncStatus; lastSyncedAt: number | null } {
  const [status, setStatus] = useState<RealtimeSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  const tablesSignature = useMemo(
    () =>
      tables
        .map((t) => `${t.schema ?? 'public'}:${t.table}:${t.event ?? '*'}:${t.filter ?? ''}`)
        .join('|'),
    [tables],
  );

  useEffect(() => {
    if (!enabled || !supabase || tables.length === 0) {
      setStatus('idle');
      return;
    }

    const client = supabase;
    let disposed = false;
    let debounceTimer: number | null = null;
    let hadConnectedOnce = false;
    let needsReconnectResync = false;
    const pendingTables = new Set<string>();

    const flushSync = () => {
      if (disposed) return;
      const changed = Array.from(pendingTables);
      pendingTables.clear();
      setLastSyncedAt(Date.now());
      void Promise.resolve(onSyncRef.current(changed)).catch(() => undefined);
    };

    const scheduleSync = (tableName: string) => {
      if (disposed) return;
      pendingTables.add(tableName);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        flushSync();
      }, debounceMs);
    };

    setStatus('connecting');

    const safeChannelName = `cayo-rt:${channelKey}:${Math.random().toString(36).slice(2, 8)}`;
    let channel = client.channel(safeChannelName);

    for (const watch of tables) {
      const config: {
        event: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
        schema: string;
        table: string;
        filter?: string;
      } = {
        event: watch.event ?? '*',
        schema: watch.schema ?? 'public',
        table: watch.table,
      };
      if (watch.filter) {
        config.filter = watch.filter;
      }
      channel = channel.on('postgres_changes', config, () => {
        scheduleSync(watch.table);
      });
    }

    channel.subscribe((subStatus) => {
      if (disposed) return;
      if (subStatus === 'SUBSCRIBED') {
        setStatus('live');
        if (hadConnectedOnce && needsReconnectResync) {
          needsReconnectResync = false;
          scheduleSync('__reconnect__');
        }
        hadConnectedOnce = true;
      } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
        needsReconnectResync = true;
        setStatus('reconnecting');
      } else if (subStatus === 'CLOSED') {
        needsReconnectResync = true;
        setStatus('idle');
      }
    });

    const handleOnline = () => {
      if (!disposed) {
        scheduleSync('__online__');
      }
    };

    window.addEventListener('online', handleOnline);

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      pendingTables.clear();
      void client.removeChannel(channel);
    };
    // tablesSignature encode précisément le contenu de `tables`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKey, tablesSignature, enabled, debounceMs]);

  return { status, lastSyncedAt };
}
