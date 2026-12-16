import { useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { isNativeAndroidApp } from '../services/api/apiConfig';
import {
  getOperationalDateIso,
  isDevOperationalDateOverrideActive,
  msUntilNextLocalMidnight,
  subscribeOperationalDate,
} from '../utils/operationalDate';

export function useOperationalDate() {
  const [operationalDate, setOperationalDate] = useState<string>(() => getOperationalDateIso());
  const [isDevOverride, setIsDevOverride] = useState<boolean>(() =>
    isDevOperationalDateOverrideActive(),
  );

  useEffect(() => {
    const syncDate = () => {
      setOperationalDate(getOperationalDateIso());
      setIsDevOverride(isDevOperationalDateOverrideActive());
    };

    const unsubStore = subscribeOperationalDate(syncDate);

    const onVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        syncDate();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onVisibilityOrFocus);
      document.addEventListener('visibilitychange', onVisibilityOrFocus);
    }

    let appListenerPromise: Promise<{ remove: () => Promise<void> }> | null = null;
    if (isNativeAndroidApp()) {
      appListenerPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) syncDate();
      });
    }

    // Schedule local midnight rollover check
    const timer = globalThis.setTimeout(() => {
      syncDate();
    }, msUntilNextLocalMidnight());

    return () => {
      unsubStore();
      globalThis.clearTimeout(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onVisibilityOrFocus);
        document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      }
      if (appListenerPromise) {
        void appListenerPromise.then((h) => h.remove());
      }
    };
  }, [operationalDate]);

  return { operationalDate, isDevOverride };
}
