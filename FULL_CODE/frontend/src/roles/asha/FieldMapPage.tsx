import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Layers,
  MapPin,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
  ShieldAlert,
  SkipForward,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { dataService } from '../../services/data/dataService';
import { captureOfflineDeviceGps } from '../../services/location/offlineLocationService';
import {
  GeoGroupOut,
  HouseholdLocationOut,
  RoutePlanOut,
} from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  LoadingSkeleton,
  PriorityBadge,
} from '../../components/common';
import {
  CurrentGpsPoint,
  OfflineHouseholdMapCanvas,
} from '../../components/household/OfflineHouseholdMapCanvas';

interface SavedMapUiState {
  zoom: number;
  pan: { x: number; y: number };
  selectedHouseholdId: string | null;
  searchQ: string;
  villageFilter: string;
  priorityFilter: string;
  filterGroupId: string;
}

function loadSavedMapState(ashaId: string): Partial<SavedMapUiState> {
  if (!ashaId || typeof sessionStorage === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(`medshield_map_state_${ashaId}`);
    return raw ? (JSON.parse(raw) as Partial<SavedMapUiState>) : {};
  } catch {
    return {};
  }
}

export const FieldMapPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOfflineSqlite } = useDataMode();
  const ashaId = user?.ashaId ?? '';

  const savedInit = useMemo(() => loadSavedMapState(ashaId), [ashaId]);

  const [locations, setLocations] = useState<HouseholdLocationOut[]>([]);
  const [groups, setGroups] = useState<GeoGroupOut[]>([]);
  const [routes, setRoutes] = useState<RoutePlanOut[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string | null>(
    savedInit.selectedHouseholdId ?? null,
  );
  const [mapZoom, setMapZoom] = useState<number>(savedInit.zoom ?? 1);
  const [mapPan, setMapPan] = useState<{ x: number; y: number }>(savedInit.pan ?? { x: 0, y: 0 });
  const [searchQ, setSearchQ] = useState<string>(savedInit.searchQ ?? '');
  const [villageFilter, setVillageFilter] = useState<string>(savedInit.villageFilter ?? '');
  const [priorityFilter, setPriorityFilter] = useState<string>(savedInit.priorityFilter ?? '');
  const [radiusKm, setRadiusKm] = useState<number>(1.0);
  const [filterGroupId, setFilterGroupId] = useState<string>(savedInit.filterGroupId ?? '');
  const [currentGps, setCurrentGps] = useState<CurrentGpsPoint | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!ashaId || typeof sessionStorage === 'undefined') return;
    try {
      const state: SavedMapUiState = {
        zoom: mapZoom,
        pan: mapPan,
        selectedHouseholdId,
        searchQ,
        villageFilter,
        priorityFilter,
        filterGroupId,
      };
      sessionStorage.setItem(`medshield_map_state_${ashaId}`, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [ashaId, mapZoom, mapPan, selectedHouseholdId, searchQ, villageFilter, priorityFilter, filterGroupId]);

  const loadAll = useCallback(async () => {
    if (!isOfflineSqlite || !ashaId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [locs, grps, rts] = await Promise.all([
        dataService.getHouseholdLocations({ ashaId }),
        dataService.getGeoGroups(ashaId),
        dataService.getRoutePlans(ashaId),
      ]);
      setLocations(locs);
      setGroups(grps);
      setRoutes(rts);
      if (rts.length > 0) {
        setSelectedRouteId((prev) => (prev && rts.some((r) => r.route_id === prev) ? prev : rts[0].route_id));
      } else {
        setSelectedRouteId('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load offline map data.');
    } finally {
      setLoading(false);
    }
  }, [isOfflineSqlite, ashaId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const verifiedLocations = useMemo(
    () => locations.filter((l) => l.verification_status === 'VERIFIED'),
    [locations],
  );
  const villageOptions = useMemo(
    () => Array.from(new Set(locations.map((l) => l.village).filter(Boolean))).sort(),
    [locations],
  );
  const filteredVerifiedLocations = useMemo(() => {
    const activeGroup = groups.find((g) => g.group_id === filterGroupId);
    const groupSet = activeGroup ? new Set(activeGroup.member_household_ids) : null;
    const ql = searchQ.trim().toLowerCase();
    return verifiedLocations.filter((l) => {
      if (villageFilter && l.village !== villageFilter) return false;
      if (groupSet && !groupSet.has(l.household_id)) return false;
      if (priorityFilter === 'P1' && l.highest_priority !== 1) return false;
      if (priorityFilter === 'P2' && l.highest_priority !== 2) return false;
      if (priorityFilter === 'P3' && l.highest_priority !== 3) return false;
      if (priorityFilter === 'DUE' && (l.due_items_count ?? 0) === 0) return false;
      if (priorityFilter === 'NO_DUE' && (l.due_items_count ?? 0) > 0) return false;
      if (ql) {
        const hay = `${l.household_id} ${l.house_no ?? ''} ${l.head_name ?? ''} ${l.village ?? ''}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [verifiedLocations, groups, filterGroupId, villageFilter, priorityFilter, searchQ]);

  const hasActiveFilters = Boolean(searchQ.trim() || villageFilter || priorityFilter || filterGroupId);
  const clearAllFilters = () => {
    setSearchQ('');
    setVillageFilter('');
    setPriorityFilter('');
    setFilterGroupId('');
  };

  const handleRequestCurrentLocation = async () => {
    setLocatingGps(true);
    setErrorMsg(null);
    try {
      const fix = await captureOfflineDeviceGps();
      setCurrentGps({ latitude: fix.latitude, longitude: fix.longitude, accuracy_m: fix.accuracy_m });
      setInfoMsg(`Centered on current offline GPS (±${fix.accuracy_m} m).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to capture current GPS location.');
    } finally {
      setLocatingGps(false);
    }
  };

  const unverifiedLocations = useMemo(
    () => locations.filter((l) => l.verification_status === 'UNVERIFIED'),
    [locations],
  );
  const missingLocations = useMemo(
    () => locations.filter((l) => l.verification_status === 'LOCATION_MISSING'),
    [locations],
  );

  const selectedLocation = useMemo(
    () => locations.find((l) => l.household_id === selectedHouseholdId) ?? null,
    [locations, selectedHouseholdId],
  );

  const activeRoute = useMemo(
    () => routes.find((r) => r.route_id === selectedRouteId) ?? null,
    [routes, selectedRouteId],
  );

  const handleAutoGroup = async () => {
    if (!ashaId) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await dataService.generateAndSaveGeoGroups({ ashaId, radiusKm });
      setGroups(res.groups);
      setInfoMsg(
        `Created ${res.groups.length} geographic group(s) at ${radiusKm} km straight-line radius. ${res.excludedHouseholdIds.length} unverified/missing household(s) kept separate.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to group households.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveGroup = async (householdId: string, targetGroupId: string) => {
    if (!ashaId || !targetGroupId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const updated = await dataService.moveHouseholdToGeoGroup({
        ashaId,
        targetGroupId,
        householdId,
      });
      setGroups(updated);
      setInfoMsg(`Moved ${householdId} to selected group.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to adjust group membership.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRoute = async () => {
    if (!ashaId) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const grp = groups.find((g) => g.group_id === filterGroupId);
      const created = await dataService.createPrioritySafeRoutePlan({
        ashaId,
        name: grp ? `Route: ${grp.name}` : undefined,
        householdIds: grp ? grp.member_household_ids : undefined,
      });
      setSelectedRouteId(created.route_id);
      setInfoMsg(
        `Saved priority-safe route (${created.stops.length} stop(s), ${created.total_straight_line_km.toFixed(2)} km straight-line).`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create route plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveStop = async (index: number, delta: -1 | 1) => {
    if (!activeRoute || !ashaId) return;
    const target = index + delta;
    if (target < 0 || target >= activeRoute.stops.length) return;
    const nextIds = activeRoute.stops.map((s) => s.stop_id);
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(target, 0, moved);

    setBusy(true);
    setErrorMsg(null);
    try {
      await dataService.reorderRouteStops({
        routeId: activeRoute.route_id,
        ashaId,
        orderedStopIds: nextIds,
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder stop.');
    } finally {
      setBusy(false);
    }
  };

  const handleStopStatus = async (stopId: string, status: 'VISITED' | 'SKIPPED') => {
    if (!activeRoute || !ashaId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await dataService.updateRouteStopStatus({
        routeId: activeRoute.route_id,
        stopId,
        ashaId,
        visitStatus: status,
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update stop status.');
    } finally {
      setBusy(false);
    }
  };

  if (!isOfflineSqlite) {
    return (
      <Card padding={20}>
        <EmptyState
          title="Offline Geographic Planning requires Offline SQLite Mode"
          description="Switch to Offline SQLite mode to capture GPS locations, group verified households, and plan priority-safe visit routes."
        />
      </Card>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Compact Mobile-First Header */}
      <Card padding={14} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="ss-doc-section-hdr">
          <div>
            <h2 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Compass size={18} /> Field Map &amp; Routes
            </h2>
            <p className="ss-text-xs ss-text-muted" style={{ marginTop: 2 }}>
              Verified: {verifiedLocations.length} • Unverified: {unverifiedLocations.length} • Missing: {missingLocations.length}
            </p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={() => void loadAll()}>
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>

        <div className="ss-doc-safety-banner" style={{ padding: '6px 10px', fontSize: 12 }}>
          <ShieldAlert size={14} />
          <span>
            Straight-line WGS84 distance only (not road distance). P1 urgent households stay prioritized before P2/P3.
          </span>
        </div>

        {errorMsg && <div className="ss-inline-error">{errorMsg}</div>}
        {infoMsg && <div className="ss-inline-success">{infoMsg}</div>}
      </Card>

      {loading ? (
        <LoadingSkeleton rows={3} height={90} />
      ) : (
        <>
          {/* Section 1: Interactive Offline Map + Filters */}
          <Card padding={14} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="ss-geo-filter-bar" role="search" aria-label="Map filters">
              <input
                type="search"
                className="ss-input"
                placeholder="Search house no, head, ID..."
                aria-label="Search mapped households"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
              <select
                aria-label="Filter by village"
                className="ss-select"
                value={villageFilter}
                onChange={(e) => setVillageFilter(e.target.value)}
              >
                <option value="">All Villages</option>
                {villageOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by visit status"
                className="ss-select"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="">All Visit Statuses</option>
                <option value="P1">P1 Urgent</option>
                <option value="P2">P2 Routine</option>
                <option value="P3">P3 Follow-up</option>
                <option value="DUE">Any Due Visits</option>
                <option value="NO_DUE">No Due Items</option>
              </select>
              {hasActiveFilters && (
                <Button type="button" size="sm" variant="secondary" onClick={clearAllFilters}>
                  Clear Filters
                </Button>
              )}
            </div>

            <OfflineHouseholdMapCanvas
              verifiedLocations={filteredVerifiedLocations}
              totalVerifiedCount={verifiedLocations.length}
              groups={groups}
              routeStops={activeRoute?.stops ?? []}
              selectedHouseholdId={selectedHouseholdId}
              onSelectHousehold={(id) => setSelectedHouseholdId(id)}
              currentPosition={currentGps}
              onRequestCurrentLocation={() => void handleRequestCurrentLocation()}
              locatingGps={locatingGps}
              zoom={mapZoom}
              onZoomChange={setMapZoom}
              pan={mapPan}
              onPanChange={setMapPan}
            />

            {selectedLocation && (
              <div className="ss-geo-selected-sheet" role="region" aria-label="Selected household summary">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <strong>
                      House {selectedLocation.house_no} · {selectedLocation.head_name}
                    </strong>
                    <div className="ss-text-xs ss-text-muted">
                      {selectedLocation.household_id} • {selectedLocation.village} • GPS ±
                      {selectedLocation.accuracy_m ?? '—'} m
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ss-geo-ctrl-btn"
                    style={{ width: 32, height: 32, minWidth: 32, minHeight: 32 }}
                    aria-label="Close household summary"
                    onClick={() => setSelectedHouseholdId(null)}
                  >
                    <X size={16} />
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {selectedLocation.highest_priority ? (
                      <PriorityBadge priority={selectedLocation.highest_priority} />
                    ) : (
                      <span className="ss-badge ss-badge-neutral">No Due Items</span>
                    )}
                    <span className="ss-badge ss-badge-soft">
                      Due Visits: {selectedLocation.due_items_count ?? 0}
                    </span>
                    <span className="ss-badge ss-badge-neutral">
                      Open Tasks: {selectedLocation.open_followup_tasks_count ?? 0}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => navigate(`/asha/households/${selectedLocation.household_id}`)}
                  >
                    Open Household
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Section 2: Missing / Unverified Coordinates */}
          {(unverifiedLocations.length > 0 || missingLocations.length > 0) && (
            <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={16} /> Households Without Verified Coordinates ({unverifiedLocations.length + missingLocations.length})
              </h3>
              <p className="ss-text-xs ss-text-muted">
                These households are excluded from spatial clusters and routes until GPS coordinates are captured and verified.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 230, overflowY: 'auto' }}>
                {[...unverifiedLocations, ...missingLocations].slice(0, 25).map((loc) => (
                  <div key={loc.household_id} className="ss-verified-obs-row">
                    <div>
                      <strong>
                        House {loc.house_no} · {loc.head_name}
                      </strong>
                      <div className="ss-text-xs ss-text-muted">
                        {loc.household_id} • {loc.village}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className={
                          loc.verification_status === 'UNVERIFIED'
                            ? 'ss-badge ss-badge-p2'
                            : 'ss-badge ss-badge-p1'
                        }
                      >
                        {loc.verification_status}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate(`/asha/households/${loc.household_id}`)}
                      >
                        Capture GPS
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Section 3: Geographic Grouping */}
          <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="ss-doc-section-hdr">
              <div>
                <h3 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Layers size={16} /> Geographic Grouping (Verified Coordinates Only)
                </h3>
                <p className="ss-text-xs ss-text-muted">
                  Connected-component clustering within straight-line radius
                </p>
              </div>
              <div className="ss-doc-actions-row">
                <select
                  aria-label="Grouping radius km"
                  className="ss-select"
                  style={{ width: 'auto' }}
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                >
                  <option value={0.5}>0.5 km radius</option>
                  <option value={1}>1.0 km radius</option>
                  <option value={2}>2.0 km radius</option>
                  <option value={5}>5.0 km radius</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={busy || verifiedLocations.length === 0}
                  onClick={() => void handleAutoGroup()}
                >
                  Group Verified
                </Button>
              </div>
            </div>

            {groups.length === 0 ? (
              <p className="ss-text-xs ss-text-muted">
                No geographic groups saved yet. Verify 1+ household GPS positions and click Group Verified.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {groups.map((grp) => (
                  <div key={grp.group_id} className="ss-neu-inset" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="ss-doc-section-hdr">
                      <strong>
                        {grp.name} ({grp.member_household_ids.length} household
                        {grp.member_household_ids.length === 1 ? '' : 's'})
                      </strong>
                      <span className="ss-badge ss-badge-neutral">
                        {grp.is_manual ? 'Manual Adjusted' : `${grp.radius_km} km`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {grp.member_household_ids.map((hid) => (
                        <div key={hid} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <span className="ss-badge ss-badge-soft">{hid}</span>
                          {groups.length > 1 && (
                            <select
                              aria-label={`Move ${hid} to another group`}
                              className="ss-select"
                              style={{ width: 'auto', padding: '2px 6px', fontSize: 11.5 }}
                              value={grp.group_id}
                              onChange={(e) => void handleMoveGroup(hid, e.target.value)}
                            >
                              {groups.map((target) => (
                                <option key={target.group_id} value={target.group_id}>
                                  {target.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Section 4: Priority-Safe Route Planning */}
          <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="ss-doc-section-hdr">
              <div>
                <h3 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <RouteIcon size={16} /> Offline Route Planning
                </h3>
                <p className="ss-text-xs ss-text-muted">
                  Orders P1 urgent stops before P2/P3 using straight-line distances
                </p>
              </div>
              <div className="ss-doc-actions-row">
                {groups.length > 0 && (
                  <select
                    aria-label="Filter route by group"
                    className="ss-select"
                    style={{ width: 'auto' }}
                    value={filterGroupId}
                    onChange={(e) => setFilterGroupId(e.target.value)}
                  >
                    <option value="">All Verified Households</option>
                    {groups.map((g) => (
                      <option key={g.group_id} value={g.group_id}>
                        {g.name} ({g.member_household_ids.length})
                      </option>
                    ))}
                  </select>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={busy || verifiedLocations.length === 0}
                  onClick={() => void handleGenerateRoute()}
                >
                  <Navigation size={14} /> Generate Route Plan
                </Button>
              </div>
            </div>

            {routes.length > 1 && (
              <div className="ss-doc-field">
                <span className="ss-text-xs ss-text-muted">Saved Route History ({routes.length})</span>
                <select
                  aria-label="Select saved route plan"
                  className="ss-select"
                  value={selectedRouteId}
                  onChange={(e) => setSelectedRouteId(e.target.value)}
                >
                  {routes.map((rt) => (
                    <option key={rt.route_id} value={rt.route_id}>
                      {rt.name} · {rt.status} · {rt.stops.length} stops · {rt.total_straight_line_km.toFixed(2)} km (straight-line)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!activeRoute ? (
              <p className="ss-text-xs ss-text-muted">
                No saved route plans yet. Tap Generate Route Plan once at least one household has VERIFIED coordinates.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="ss-neu-inset" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span className="ss-text-xs">
                    <strong>{activeRoute.name}</strong> • Total straight-line:{' '}
                    <strong>{activeRoute.total_straight_line_km.toFixed(2)} km</strong> (not road distance)
                  </span>
                  <span className="ss-badge ss-badge-soft">
                    {activeRoute.status} • {activeRoute.sync_status}
                  </span>
                </div>

                {activeRoute.stops.map((stop, idx) => (
                  <div key={stop.stop_id} className="ss-doc-cand-row">
                    <div className="ss-doc-cand-meta">
                      <strong>
                        #{stop.stop_order} · House {stop.house_no ?? stop.household_id} ({stop.head_name ?? stop.household_id})
                      </strong>
                      {stop.highest_priority_snapshot ? (
                        <PriorityBadge priority={stop.highest_priority_snapshot} />
                      ) : (
                        <span className="ss-badge ss-badge-neutral">No Due</span>
                      )}
                      <span className="ss-badge ss-badge-neutral">{stop.visit_status}</span>
                      <span className="ss-text-xs ss-text-muted">
                        Leg straight-line: {stop.straight_line_from_prev_km.toFixed(2)} km
                      </span>
                      <span className="ss-badge ss-badge-soft">
                        Live Due: {stop.live_pending_visits_count ?? stop.due_count_snapshot}
                        {stop.live_highest_priority ? ` (P${stop.live_highest_priority})` : ''}
                      </span>
                      <span className="ss-badge ss-badge-neutral">
                        Tasks: {stop.live_open_followup_tasks_count ?? 0}
                      </span>
                      {(stop.live_verified_observations_count ?? 0) > 0 && (
                        <span className="ss-badge ss-badge-neutral">
                          OCR: {stop.live_verified_observations_count}
                        </span>
                      )}
                    </div>

                    <div className="ss-doc-actions-row">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate(`/asha/households/${stop.household_id}`)}
                      >
                        Open Household
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy || idx === 0}
                        aria-label={`Move stop ${stop.stop_order} up`}
                        onClick={() => void handleMoveStop(idx, -1)}
                      >
                        <ArrowUp size={13} /> Up
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy || idx === activeRoute.stops.length - 1}
                        aria-label={`Move stop ${stop.stop_order} down`}
                        onClick={() => void handleMoveStop(idx, 1)}
                      >
                        <ArrowDown size={13} /> Down
                      </Button>
                      {stop.visit_status === 'PENDING' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={busy}
                            onClick={() => void handleStopStatus(stop.stop_id, 'VISITED')}
                          >
                            <CheckCircle2 size={13} /> Mark Visited
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void handleStopStatus(stop.stop_id, 'SKIPPED')}
                          >
                            <SkipForward size={13} /> Skip
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};
