import { useCallback, useEffect, useState } from 'react';
import { DataSourceMode } from '../types/domain';
import { API_CONFIG } from '../services/api/apiConfig';
import { dataService } from '../services/data/dataService';

export function useDataMode() {
  const [mode, setModeState] = useState<DataSourceMode>(() => dataService.getMode());

  useEffect(() => {
    return dataService.subscribe(() => {
      setModeState(dataService.getMode());
    });
  }, []);

  const setMode = useCallback((next: DataSourceMode) => {
    dataService.setMode(next);
  }, []);

  return {
    mode,
    setMode,
    isDevRuntime: API_CONFIG.isDevRuntime,
    isDevelopmentFixture: dataService.isDevelopmentFixtureMode(),
    isOfflineSqlite: dataService.isOfflineSqliteMode(),
  };
}
