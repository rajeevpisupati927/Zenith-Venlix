import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Maximize2, RotateCcw } from 'lucide-react';
import { GeoGroupOut, HouseholdLocationOut, RouteStopOut, VisitPriority } from '../../types/domain';
import { haversineDistanceKm } from '../../utils/geospatial';

export interface CurrentGpsPoint {
  latitude: number;
  longitude: number;
  accuracy_m?: number;
}

interface OfflineHouseholdMapCanvasProps {
  verifiedLocations: HouseholdLocationOut[];
  totalVerifiedCount?: number;
  groups?: GeoGroupOut[];
  routeStops?: RouteStopOut[];
  selectedHouseholdId?: string | null;
  onSelectHousehold?: (householdId: string | null) => void;
  currentPosition?: CurrentGpsPoint | null;
  onRequestCurrentLocation?: () => void;
  locatingGps?: boolean;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  pan?: { x: number; y: number };
  onPanChange?: (pan: { x: number; y: number }) => void;
}

export const SVG_WIDTH = 680;
export const SVG_HEIGHT = 420;
const PAD = 52;
export const MAP_MIN_ZOOM = 0.6;
export const MAP_MAX_ZOOM = 10;
const CLUSTER_ZOOM_THRESHOLD = 1.75;
const CLUSTER_RADIUS_PX = 42;
export const TAP_MOVE_THRESHOLD_PX = 8;

export function clampZoom(z: number): number {
  return Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, Math.round(z * 1000) / 1000));
}

/**
 * Computes new (zoom, pan) keeping the SVG-space midpoint (midSvgX, midSvgY)
 * anchored to the exact same geographic coordinate during a two-finger pinch.
 */
export function computeMidpointPinchTransform(params: {
  origZoom: number;
  origPan: { x: number; y: number };
  scaleRatio: number;
  midSvgX: number;
  midSvgY: number;
}): { zoom: number; pan: { x: number; y: number } } {
  const nextZoom = clampZoom(params.origZoom * params.scaleRatio);
  const actualRatio = nextZoom / params.origZoom;
  const cx = params.midSvgX - SVG_WIDTH / 2;
  const cy = params.midSvgY - SVG_HEIGHT / 2;
  return {
    zoom: nextZoom,
    pan: {
      x: cx - (cx - params.origPan.x) * actualRatio,
      y: cy - (cy - params.origPan.y) * actualRatio,
    },
  };
}

function markerColor(priority: VisitPriority | null | undefined, selected: boolean): string {
  if (selected) return '#1d4ed8';
  if (priority === 1) return '#dc2626';
  if (priority === 2) return '#d97706';
  if (priority === 3) return '#0d9488';
  return '#64748b';
}

interface ClusterBucket {
  key: string;
  x: number;
  y: number;
  members: Array<HouseholdLocationOut & { latitude: number; longitude: number }>;
}

/**
 * 100% offline interactive WGS84 spatial coordinate plotter.
 * Gesture-first navigation: midpoint-anchored two-finger pinch-to-zoom,
 * rAF-throttled one-finger panning, pointer capture, tap-vs-drag filtering,
 * wheel zoom, Fit All, Reset View, and Current GPS marker.
 */
export const OfflineHouseholdMapCanvas: React.FC<OfflineHouseholdMapCanvasProps> = ({
  verifiedLocations,
  totalVerifiedCount,
  groups = [],
  routeStops = [],
  selectedHouseholdId = null,
  onSelectHousehold,
  currentPosition = null,
  onRequestCurrentLocation,
  locatingGps = false,
  zoom: controlledZoom,
  onZoomChange,
  pan: controlledPan,
  onPanChange,
}) => {
  const [internalZoom, setInternalZoom] = useState<number>(1);
  const [internalPan, setInternalPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const zoom = controlledZoom ?? internalZoom;
  const pan = controlledPan ?? internalPan;

  const setZoom = useCallback(
    (updater: number | ((prev: number) => number)) => {
      const next = typeof updater === 'function' ? updater(zoom) : updater;
      const clamped = clampZoom(next);
      if (onZoomChange) onZoomChange(clamped);
      else setInternalZoom(clamped);
    },
    [zoom, onZoomChange],
  );

  const setPan = useCallback(
    (next: { x: number; y: number }) => {
      if (onPanChange) onPanChange(next);
      else setInternalPan(next);
    },
    [onPanChange],
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    origZoom: number;
    origPan: { x: number; y: number };
    midSvgX: number;
    midSvgY: number;
  } | null>(null);
  const dragMovedRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const pendingTransformRef = useRef<{ zoom?: number; pan?: { x: number; y: number } } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const scheduleTransform = useCallback(
    (nextZoom: number | undefined, nextPan: { x: number; y: number } | undefined) => {
      pendingTransformRef.current = { zoom: nextZoom, pan: nextPan };
      if (rafRef.current !== null) return;
      const flush = () => {
        rafRef.current = null;
        const pending = pendingTransformRef.current;
        pendingTransformRef.current = null;
        if (!pending) return;
        if (pending.zoom !== undefined) setZoom(pending.zoom);
        if (pending.pan !== undefined) setPan(pending.pan);
      };
      if (typeof requestAnimationFrame === 'function') {
        rafRef.current = requestAnimationFrame(flush);
      } else {
        flush();
      }
    },
    [setZoom, setPan],
  );

  const clientToSvgCoords = useCallback((clientX: number, clientY: number): { x: number; y: number; sx: number; sy: number } => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: SVG_WIDTH / 2, y: SVG_HEIGHT / 2, sx: 1, sy: 1 };
    }
    const sx = SVG_WIDTH / rect.width;
    const sy = SVG_HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * sx,
      y: (clientY - rect.top) * sy,
      sx,
      sy,
    };
  }, []);

  const validPoints = useMemo(
    () =>
      verifiedLocations.filter(
        (l): l is HouseholdLocationOut & { latitude: number; longitude: number } =>
          l.latitude !== null && l.longitude !== null && Number.isFinite(l.latitude) && Number.isFinite(l.longitude),
      ),
    [verifiedLocations],
  );

  const bounds = useMemo(() => {
    const pts: Array<{ latitude: number; longitude: number }> = [...validPoints];
    if (currentPosition && pts.length === 0) {
      pts.push({ latitude: currentPosition.latitude, longitude: currentPosition.longitude });
    }
    if (pts.length === 0) return null;
    const minLat = Math.min(...pts.map((p) => p.latitude));
    const maxLat = Math.max(...pts.map((p) => p.latitude));
    const minLng = Math.min(...pts.map((p) => p.longitude));
    const maxLng = Math.max(...pts.map((p) => p.longitude));
    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const latSpan = Math.max(maxLat - minLat, 0.004);
    const cosLat = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
    const lngSpan = Math.max((maxLng - minLng) * cosLat, 0.004);
    const span = Math.max(latSpan, lngSpan);
    const scaleKmApprox = haversineDistanceKm(midLat, midLng, midLat, midLng + span / (4 * cosLat));
    return { midLat, midLng, cosLat, span, scaleKmApprox };
  }, [validPoints, currentPosition]);

  const projectBase = useCallback(
    (lat: number, lng: number): { dx: number; dy: number } => {
      if (!bounds) return { dx: 0, dy: 0 };
      const usableW = SVG_WIDTH - PAD * 2;
      const usableH = SVG_HEIGHT - PAD * 2;
      const scale = Math.min(usableW, usableH) / bounds.span;
      return {
        dx: (lng - bounds.midLng) * bounds.cosLat * scale,
        dy: (lat - bounds.midLat) * scale,
      };
    },
    [bounds],
  );

  const projectPoint = useCallback(
    (lat: number, lng: number): { x: number; y: number } => {
      const { dx, dy } = projectBase(lat, lng);
      return {
        x: SVG_WIDTH / 2 + dx * zoom + pan.x,
        y: SVG_HEIGHT / 2 - dy * zoom + pan.y,
      };
    },
    [projectBase, zoom, pan],
  );

  const fitAllMarkers = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [setZoom, setPan]);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [setZoom, setPan]);

  const centerOnPoint = useCallback(
    (lat: number, lng: number, targetZoom?: number) => {
      const z = clampZoom(targetZoom ?? Math.max(zoom, 2.2));
      const { dx, dy } = projectBase(lat, lng);
      setZoom(z);
      setPan({ x: -dx * z, y: dy * z });
    },
    [projectBase, zoom, setZoom, setPan],
  );

  const handleMyLocationClick = () => {
    if (currentPosition) {
      centerOnPoint(currentPosition.latitude, currentPosition.longitude, Math.max(zoom, 2.0));
    }
    onRequestCurrentLocation?.();
  };

  const scaleLabel = useMemo(() => {
    if (!bounds) return '';
    const km = bounds.scaleKmApprox / zoom;
    return km < 1 ? `${Math.max(10, Math.round(km * 1000))} m` : `${km.toFixed(2)} km`;
  }, [bounds, zoom]);

  const stopOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of routeStops) map.set(s.household_id, s.stop_order);
    return map;
  }, [routeStops]);

  const routePolyline = useMemo(() => {
    if (!bounds || routeStops.length < 2) return '';
    const coords: string[] = [];
    for (const stop of routeStops) {
      if (stop.latitude !== null && stop.latitude !== undefined && stop.longitude !== null && stop.longitude !== undefined) {
        const pt = projectPoint(stop.latitude, stop.longitude);
        coords.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
      }
    }
    return coords.join(' ');
  }, [bounds, routeStops, projectPoint]);

  const clusters = useMemo<ClusterBucket[]>(() => {
    if (validPoints.length === 0) return [];
    const shouldCluster = zoom < CLUSTER_ZOOM_THRESHOLD && validPoints.length > 1;
    if (!shouldCluster) {
      return validPoints.map((m) => {
        const pt = projectPoint(m.latitude, m.longitude);
        return { key: m.household_id, x: pt.x, y: pt.y, members: [m] };
      });
    }
    const bucketList: ClusterBucket[] = [];
    for (const m of validPoints) {
      const pt = projectPoint(m.latitude, m.longitude);
      if (m.household_id === selectedHouseholdId) {
        bucketList.push({ key: m.household_id, x: pt.x, y: pt.y, members: [m] });
        continue;
      }
      const match = bucketList.find(
        (b) =>
          b.members[0]?.household_id !== selectedHouseholdId &&
          Math.hypot(pt.x - b.x, pt.y - b.y) <= CLUSTER_RADIUS_PX,
      );
      if (!match) {
        bucketList.push({ key: m.household_id, x: pt.x, y: pt.y, members: [m] });
      } else {
        const n = match.members.length;
        match.x = (match.x * n + pt.x) / (n + 1);
        match.y = (match.y * n + pt.y) / (n + 1);
        match.members.push(m);
      }
    }
    return bucketList;
  }, [validPoints, zoom, projectPoint, selectedHouseholdId]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic event environments without pointer capture
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      dragMovedRef.current = false;
      panStartRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      dragMovedRef.current = true;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = clientToSvgCoords((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      pinchStartRef.current = {
        dist: Math.max(dist, 1),
        origZoom: zoom,
        origPan: { ...pan },
        midSvgX: mid.x,
        midSvgY: mid.y,
      };
      panStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchStartRef.current.dist;
      const next = computeMidpointPinchTransform({
        origZoom: pinchStartRef.current.origZoom,
        origPan: pinchStartRef.current.origPan,
        scaleRatio: ratio,
        midSvgX: pinchStartRef.current.midSvgX,
        midSvgY: pinchStartRef.current.midSvgY,
      });
      scheduleTransform(next.zoom, next.pan);
      return;
    }
    if (pointersRef.current.size === 1 && panStartRef.current) {
      const rawDx = e.clientX - panStartRef.current.startX;
      const rawDy = e.clientY - panStartRef.current.startY;
      if (Math.hypot(rawDx, rawDy) > TAP_MOVE_THRESHOLD_PX) {
        dragMovedRef.current = true;
      }
      const { sx, sy } = clientToSvgCoords(e.clientX, e.clientY);
      scheduleTransform(undefined, {
        x: panStartRef.current.origX + rawDx * sx,
        y: panStartRef.current.origY + rawDy * sy,
      });
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // Ignore synthetic environments
    }
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      panStartRef.current = null;
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      panStartRef.current = { startX: remaining.x, startY: remaining.y, origX: pan.x, origY: pan.y };
      pinchStartRef.current = null;
    }
  };

  if (!bounds) {
    const hasHiddenByFilter = (totalVerifiedCount ?? 0) > 0;
    return (
      <div className="ss-geo-map-empty" role="status">
        <p className="ss-text-sm">
          {hasHiddenByFilter ? (
            <>No verified households match the active filters. Clear filters to view all {totalVerifiedCount} mapped households.</>
          ) : (
            <>
              No households have <strong>VERIFIED</strong> GPS coordinates yet. Capture and verify household
              coordinates from any household record to plot them on the offline spatial canvas.
            </>
          )}
        </p>
      </div>
    );
  }

  const gpsPt = currentPosition ? projectPoint(currentPosition.latitude, currentPosition.longitude) : null;

  return (
    <div className="ss-geo-map-wrap">
      <div className="ss-geo-map-viewport">
        <div className="ss-geo-map-top-bar">
          <span className="ss-geo-map-pill">
            Offline WGS84 • Pinch &amp; Drag • {zoom.toFixed(1)}x ({validPoints.length})
          </span>
        </div>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="ss-geo-map-svg"
          role="img"
          aria-label="Offline Household Coordinate Map"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onWheel={(e) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
            const cur = clientToSvgCoords(e.clientX, e.clientY);
            const next = computeMidpointPinchTransform({
              origZoom: zoom,
              origPan: pan,
              scaleRatio: factor,
              midSvgX: cur.x,
              midSvgY: cur.y,
            });
            setZoom(next.zoom);
            setPan(next.pan);
          }}
        >
          {/* Subtle coordinate graticule */}
          {[1, 2, 3, 4].map((i) => (
            <g key={i}>
              <line
                x1={0}
                y1={(SVG_HEIGHT / 5) * i}
                x2={SVG_WIDTH}
                y2={(SVG_HEIGHT / 5) * i}
                stroke="rgba(148,163,184,0.22)"
                strokeDasharray="4 4"
              />
              <line
                x1={(SVG_WIDTH / 5) * i}
                y1={0}
                x2={(SVG_WIDTH / 5) * i}
                y2={SVG_HEIGHT}
                stroke="rgba(148,163,184,0.22)"
                strokeDasharray="4 4"
              />
            </g>
          ))}

          {/* Cluster group halos */}
          {groups.map((grp) => {
            if (grp.centroid_lat === null || grp.centroid_lng === null) return null;
            const pt = projectPoint(grp.centroid_lat, grp.centroid_lng);
            return (
              <g key={grp.group_id}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={26}
                  fill="rgba(14, 165, 233, 0.09)"
                  stroke="rgba(14, 165, 233, 0.4)"
                  strokeDasharray="4 3"
                />
                <text x={pt.x} y={pt.y - 30} textAnchor="middle" fontSize="10" fill="#0369a1">
                  {grp.name} ({grp.member_household_ids.length})
                </text>
              </g>
            );
          })}

          {/* Active route straight-line path */}
          {routePolyline && (
            <polyline
              fill="none"
              stroke="#0284c7"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              points={routePolyline}
            />
          )}

          {/* Clustered or individual household markers */}
          {clusters.map((bucket) => {
            if (bucket.members.length > 1) {
              const avgLat = bucket.members.reduce((s, m) => s + m.latitude, 0) / bucket.members.length;
              const avgLng = bucket.members.reduce((s, m) => s + m.longitude, 0) / bucket.members.length;
              return (
                <g
                  key={`cluster-${bucket.key}`}
                  transform={`translate(${bucket.x}, ${bucket.y})`}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Expand cluster of ${bucket.members.length} households`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragMovedRef.current) return;
                    centerOnPoint(avgLat, avgLng, Math.max(CLUSTER_ZOOM_THRESHOLD + 0.5, zoom * 1.6));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      centerOnPoint(avgLat, avgLng, Math.max(CLUSTER_ZOOM_THRESHOLD + 0.5, zoom * 1.6));
                    }
                  }}
                >
                  <circle r={26} fill="transparent" />
                  <circle r={19} fill="#0369a1" stroke="#ffffff" strokeWidth={2.5} />
                  <text y={4.5} textAnchor="middle" fontSize="12" fontWeight="700" fill="#ffffff">
                    {bucket.members.length}
                  </text>
                </g>
              );
            }

            const loc = bucket.members[0];
            const isSel = loc.household_id === selectedHouseholdId;
            const fill = markerColor(loc.highest_priority, isSel);
            const stopNum = stopOrderMap.get(loc.household_id);
            return (
              <g
                key={loc.household_id}
                transform={`translate(${bucket.x}, ${bucket.y})`}
                style={{ cursor: 'pointer' }}
                role="button"
                tabIndex={0}
                aria-label={`Select House ${loc.house_no ?? loc.household_id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragMovedRef.current) return;
                  onSelectHousehold?.(loc.household_id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectHousehold?.(loc.household_id);
                  }
                }}
              >
                <circle r={24} fill="transparent" />
                {isSel && <circle r={20} fill="rgba(37, 99, 235, 0.16)" stroke="#2563eb" strokeWidth={2.5} />}
                <circle r={stopNum ? 13.5 : 11} fill={fill} stroke="#ffffff" strokeWidth={2.2} />
                <text y={3.8} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#ffffff">
                  {stopNum ? String(stopNum) : loc.highest_priority ? `P${loc.highest_priority}` : '·'}
                </text>
                <text
                  y={25}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="currentColor"
                  stroke="#ffffff"
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {loc.house_no ?? loc.household_id}
                </text>
              </g>
            );
          })}

          {/* Current GPS position marker */}
          {gpsPt && (
            <g transform={`translate(${gpsPt.x}, ${gpsPt.y})`} aria-label="Current GPS position">
              <circle r={16} fill="rgba(14, 165, 233, 0.18)" stroke="#0284c7" strokeWidth={1.5} />
              <circle r={6.5} fill="#0284c7" stroke="#ffffff" strokeWidth={2} />
              <text y={-12} textAnchor="middle" fontSize="10" fontWeight="700" fill="#0369a1">
                You
              </text>
            </g>
          )}

          {/* Scale bar */}
          <g transform={`translate(16, ${SVG_HEIGHT - 18})`}>
            <line
              x1={0}
              y1={0}
              x2={Math.min(120, Math.round((SVG_WIDTH - PAD * 2) / 4))}
              y2={0}
              stroke="currentColor"
              strokeWidth={2}
            />
            <text x={0} y={-5} fontSize="10" fill="currentColor">
              ~{scaleLabel} straight-line
            </text>
          </g>
        </svg>

          {/* Essential Controls Only (Gesture-first: pinch to zoom, drag to pan) */}
        <div className="ss-geo-map-controls" role="group" aria-label="Map navigation controls">
          <button
            type="button"
            className="ss-geo-ctrl-btn ss-geo-ctrl-btn--labeled"
            aria-label="Fit all markers"
            title="Fit all households"
            onClick={fitAllMarkers}
          >
            <Maximize2 size={15} />
            <span>Fit</span>
          </button>
          <button
            type="button"
            className="ss-geo-ctrl-btn ss-geo-ctrl-btn--labeled"
            aria-label="Reset map view"
            title="Reset map view"
            onClick={resetView}
          >
            <RotateCcw size={15} />
            <span>Reset</span>
          </button>
          {onRequestCurrentLocation && (
            <button
              type="button"
              className="ss-geo-ctrl-btn ss-geo-ctrl-btn--labeled"
              aria-label="Center on current location"
              title="Current location"
              disabled={locatingGps}
              onClick={handleMyLocationClick}
            >
              <LocateFixed size={15} />
              <span>{locatingGps ? '...' : 'GPS'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="ss-geo-legend" aria-label="Map marker legend">
        <span className="ss-geo-legend-item">
          <span className="ss-dot" style={{ background: '#dc2626' }} /> P1 Urgent
        </span>
        <span className="ss-geo-legend-item">
          <span className="ss-dot" style={{ background: '#d97706' }} /> P2 Routine
        </span>
        <span className="ss-geo-legend-item">
          <span className="ss-dot" style={{ background: '#0d9488' }} /> P3 Follow-up
        </span>
        <span className="ss-geo-legend-item">
          <span className="ss-dot" style={{ background: '#64748b' }} /> No Due Items
        </span>
        <span className="ss-geo-legend-item">
          <span className="ss-dot" style={{ background: '#0369a1' }} /> Cluster
        </span>
        {currentPosition && (
          <span className="ss-geo-legend-item">
            <span className="ss-dot" style={{ background: '#0284c7' }} /> My GPS
          </span>
        )}
      </div>
    </div>
  );
};
