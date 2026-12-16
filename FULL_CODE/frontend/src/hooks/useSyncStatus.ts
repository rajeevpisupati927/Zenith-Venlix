import { useCallback, useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { getDataApiBaseUrl } from '../services/api/apiConfig';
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

  const runAutoSyncIfEligible = useCallback(async () => {
    if (!isOfflineSqlite || !ashaId || !ashaName || autoSyncTriggeredRef.current) return;
    if (!getDataApiBaseUrl()) return;
    autoSyncTriggeredRef.current = true;
    try {
      const current = await dataService.getSyncSummary(ashaId);
      setSummary(current);
      if (current && current.networkConnected && (current.pending > 0 || current.failed > 0)) {
        const outcome = await dataService.syncNow({ ashaId, ashaName, force: false });
        if (outcome?.summary) {
          setSummary(outcome.summary);
        }
      }
    } catch {
      // Ignore transient startup/network errors; queue remains intact
    } finally {
      autoSyncTriggeredRef.current = false;
    }
  }, [isOfflineSqlite, ashaId, ashaName]);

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
    void runAutoSyncIfEligible();

    const unsubMutations = dataService.subscribeLocalMutations(() => {
      void refresh();
    });

    let listenerHandle: { remove: () => Promise<void> } | null = null;
    void Network.addListener('networkStatusChange', (status) => {
      void refresh();
      if (status.connected) {
        void runAutoSyncIfEligible();
      }
    })
      .then((h) => {
        listenerHandle = h;
      })
      .catch(() => undefined);

    let appListenerHandle: { remove: () => Promise<void> } | null = null;
    void App.addListener('appStateChange', (state) => {
      if (state.isActive) {
        void runAutoSyncIfEligible();
      }
    })
      .then((h) => {
        appListenerHandle = h;
      })
      .catch(() => undefined);

    const handleOnline = () => {
      void refresh();
      void runAutoSyncIfEligible();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
    }

    return () => {
      unsubMutations();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
      }
      if (listenerHandle) {
        void listenerHandle.remove().catch(() => undefined);
      }
      if (appListenerHandle) {
        void appListenerHandle.remove().catch(() => undefined);
      }
    };
  }, [isOfflineSqlite, ashaId, ashaName, refresh, runAutoSyncIfEligible]);

  return {
    summary,
    syncing,
    refresh,
    triggerSync,
  };
}
