import { useCallback, useEffect, useState } from 'react';
import { HouseholdDetailOut, HouseholdListOut, MemberDetailOut } from '../types/domain';
import { dataService } from '../services/data/dataService';
import { useDataMode } from './useDataMode';
import { useOperationalDate } from './useOperationalDate';

export function useHouseholds(params?: { ashaId?: string; village?: string }) {
  const { mode } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const [data, setData] = useState<HouseholdListOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const ashaId = params?.ashaId;
  const village = params?.village;

  const fetchHouseholds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await dataService.getHouseholds({ ashaId, village });
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Failed to load households.');
    } finally {
      setLoading(false);
    }
  }, [ashaId, village, mode, operationalDate]);

  useEffect(() => {
    void fetchHouseholds();
  }, [fetchHouseholds]);

  return { data, loading, error, refetch: fetchHouseholds };
}

export function useHouseholdDetail(householdId: string | undefined) {
  const { mode } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const [data, setData] = useState<HouseholdDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!householdId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await dataService.getHousehold(householdId);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Failed to load household details.');
    } finally {
      setLoading(false);
    }
  }, [householdId, mode, operationalDate]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  return { data, loading, error, refetch: fetchDetail };
}

export function useMemberDetail(memberId: string | null) {
  const { mode } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const [data, setData] = useState<MemberDetailOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMember = useCallback(async () => {
    if (!memberId) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await dataService.getMember(memberId);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Failed to load member profile.');
    } finally {
      setLoading(false);
    }
  }, [memberId, mode, operationalDate]);

  useEffect(() => {
    void fetchMember();
  }, [fetchMember]);

  return { data, loading, error, refetch: fetchMember };
}
