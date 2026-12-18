import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import { dataService } from '../../services/data/dataService';
import { DataHealthOut, OfflinePackageStatusOut } from '../../types/domain';
import { ProfileSection } from './profile/ProfileSection';
import { SyncSection } from './profile/SyncSection';
import { SettingsSection } from './profile/SettingsSection';

export const ProfilePage: React.FC = () => {
  const { session, user, logout } = useAuth();
  const { mode, setMode, isDevRuntime, isOfflineSqlite } = useDataMode();
  const { operationalDate, isDevOverride } = useOperationalDate();
  const { summary: syncSummary, syncing, triggerSync, refresh: refreshSync } = useSyncStatus();
  const location = useLocation();

  const [healthStatus, setHealthStatus] = useState<{
    checking: boolean;
    result?: DataHealthOut;
    error?: string;
  }>({ checking: false });
  const [pkgStatus, setPkgStatus] = useState<OfflinePackageStatusOut | null>(null);

  useEffect(() => {
    if (location.hash === '#sync' && typeof document !== 'undefined') {
      const el = document.getElementById('sync');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  useEffect(() => {
    if (!isOfflineSqlite) {
      setPkgStatus(null);
      return;
    }
    let active = true;
    void dataService
      .getPackageStatus()
      .then((res) => {
        if (active) setPkgStatus(res);
      })
      .catch(() => {
        if (active) setPkgStatus(null);
      });
    return () => {
      active = false;
    };
  }, [isOfflineSqlite, operationalDate]);

  const handleVerifyHealth = async () => {
    setHealthStatus({ checking: true });
    try {
      const res = await dataService.getHealth();
      setHealthStatus({ checking: false, result: res });
    } catch (err) {
      setHealthStatus({
        checking: false,
        error: err instanceof Error ? err.message : 'Unable to check data health.',
      });
    }
  };

  return (
    <div className="ss-page-stack">
      <ProfileSection
        user={user}
        session={session}
        onLogout={() => void logout()}
      />

      <SyncSection
        ashaId={user?.ashaId}
        isOfflineSqlite={isOfflineSqlite}
        mode={mode}
        syncSummary={syncSummary}
        syncing={syncing}
        onSyncNow={triggerSync}
        onRefreshSync={refreshSync}
      />

      <SettingsSection
        mode={mode}
        setMode={setMode}
        isDevRuntime={isDevRuntime}
        isOfflineSqlite={isOfflineSqlite}
        operationalDate={operationalDate}
        isDevOverride={isDevOverride}
        pkgStatus={pkgStatus}
        healthStatus={healthStatus}
        onVerifyHealth={handleVerifyHealth}
        onRefreshSync={refreshSync}
      />
    </div>
  );
};
