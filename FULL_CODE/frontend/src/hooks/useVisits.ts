import { useCallback, useEffect, useState } from 'react';
import { VisitListFilters, VisitListOut } from '../types/domain';
import { dataService } from '../services/data/dataService';
import { useDataMode } from './useDataMode';
import { useOperationalDate } from './useOperationalDate';

export function useVisits(ashaId: string | undefined, filters?: VisitListFilters) {
  const { mode } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const [data, setData] = useState<VisitListOut | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const priority = filters?.priority;
  const status = filters?.status;
  const village = filters?.village;

  const fetchVisits = useCallback(async () => {
    if (!ashaId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await dataService.getVisitList(ashaId, { priority, status, village });
      setData(result);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Failed to load visit list.');
    } finally {
      setLoading(false);
    }
  }, [ashaId, priority, status, village, mode, operationalDate]);

  useEffect(() => {
    void fetchVisits();
  }, [fetchVisits]);

  return { data, loading, error, refetch: fetchVisits };
}
