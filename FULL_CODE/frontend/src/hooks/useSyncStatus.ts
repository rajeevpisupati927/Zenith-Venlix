import { useCallback, useEffect, useRef, useState } from 'react';
import { Network } from '@capacitor/network';
import { dataService } from '../services/data/dataService';
import { SyncStatusSummary } from '../types/domain';
import { useAuth } from './useAuth';
import { useDataMode } from './useDataMode';

export function useSyncStatus() {
  const { user } = useAuth();
  const { isOfflineSqlite } = useDataMode();
  const ashaId = user?.ashaId;
  const ashaName = user?.displayName;

  const [summary, setSummary] = useState<SyncStatusSummary | null>(null);
  const [syncing, setSyncing] = useState(false);
  const autoSyncTriggeredRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!isOfflineSqlite || !ashaId) {
      setSummary(null);
      return;
    }
    try {
      const next = await dataService.getSyncSummary(ashaId);
      setSummary(next);
    } catch {
      // Ignore transient startup read error before DB bootstrap finishes
    }
  }, [isOfflineSqlite, ashaId]);

  const triggerSync = useCallback(
    async (force = true) => {
      if (!isOfflineSqlite || !ashaId || !ashaName || syncing) return null;
      setSyncing(true);
      try {
        const outcome = await dataService.syncNow({
          ashaId,
          ashaName,
          force,
        });
        if (outcome?.summary) {
          setSummary(outcome.summary);
        } else {
          await refresh();
        }
        return outcome;
      } finally {
        setSyncing(false);
      }
    },
    [isOfflineSqlite, ashaId, ashaName, syncing, refresh],
  );

  useEffect(() => {
    void refresh();
    if (!isOfflineSqlite) return;
    const unsubMutations = dataService.subscribeLocalMutations(() => {
      void refresh();
    });

    let listenerHandle: { remove: () => Promise<void> } | null = null;
    void Network.addListener('networkStatusChange', (status) => {
      void refresh();
      if (status.connected && !autoSyncTriggeredRef.current && ashaId && ashaName) {
        autoSyncTriggeredRef.current = true;
        void dataService
          .syncNow({ ashaId, ashaName, force: false })
          .finally(() => {
            autoSyncTriggeredRef.current = false;
            void refresh();
          });
      }
    })
      .then((h) => {
        listenerHandle = h;
      })
      .catch(() => undefined);

    return () => {
      unsubMutations();
      if (listenerHandle) {
        void listenerHandle.remove().catch(() => undefined);
      }
    };
  }, [isOfflineSqlite, ashaId, ashaName, refresh]);

  return {
    summary,
    syncing,
    refresh,
    triggerSync,
  };
}
