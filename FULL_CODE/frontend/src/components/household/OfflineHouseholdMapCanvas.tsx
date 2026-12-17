import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { GeoGroupOut, HouseholdLocationOut, RouteStopOut, VisitPriority } from '../../types/domain';
import { haversineDistanceKm } from '../../utils/geospatial';
import { Button } from '../common';

interface OfflineHouseholdMapCanvasProps {
  verifiedLocations: HouseholdLocationOut[];
  groups?: GeoGroupOut[];
  routeStops?: RouteStopOut[];
  selectedHouseholdId?: string | null;
  onSelectHousehold?: (householdId: string) => void;
}

function markerColor(priority: VisitPriority | null | undefined, selected: boolean): string {
  if (selected) return '#1d4ed8';
  if (priority === 1) return '#dc2626';
  if (priority === 2) return '#d97706';
  if (priority === 3) return '#0d9488';
  return '#64748b';
}

const WIDTH = 680;
const HEIGHT = 400;
const PAD = 48;

/**
 * 100% offline interactive WGS84 spatial coordinate plotter.
 * Projects verified latitude/longitude onto a local tangent plane with pan, zoom,
 * metre/km scale bar, cluster halos, and route order polylines.
 * Does NOT request any external street tiles or online map APIs.
 */
export const OfflineHouseholdMapCanvas: React.FC<OfflineHouseholdMapCanvasProps> = ({
  verifiedLocations,
  groups = [],
  routeStops = [],
  selectedHouseholdId = null,
  onSelectHousehold,
}) => {
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const bounds = useMemo(() => {
    const pts = verifiedLocations.filter(
      (l): l is HouseholdLocationOut & { latitude: number; longitude: number } =>
        l.latitude !== null && l.longitude !== null,
    );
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
  }, [verifiedLocations]);

  const projectPoint = (lat: number, lng: number): { x: number; y: number } => {
    if (!bounds) return { x: WIDTH / 2, y: HEIGHT / 2 };
    const usableW = WIDTH - PAD * 2;
    const usableH = HEIGHT - PAD * 2;
    const scale = Math.min(usableW, usableH) / bounds.span;
    const dx = (lng - bounds.midLng) * bounds.cosLat * scale;
    const dy = (lat - bounds.midLat) * scale;
    return {
      x: WIDTH / 2 + dx * zoom + pan.x,
      y: HEIGHT / 2 - dy * zoom + pan.y,
    };
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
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
  }, [bounds, routeStops, zoom, pan]);

  if (!bounds) {
    return (
      <div className="ss-geo-map-empty">
        <p className="ss-text-sm">
          No households have <strong>VERIFIED</strong> GPS coordinates yet. Capture and verify
          household coordinates from any household record or click <strong>Capture Sample Fix</strong>{' '}
          to plot households on the offline spatial canvas.
        </p>
      </div>
    );
  }

  return (
    <div className="ss-geo-map-wrap">
      <div className="ss-geo-map-toolbar">
        <span className="ss-text-xs ss-text-muted">
          Offline Spatial Coordinate Canvas (No external street tiles) • Pan &amp; Zoom
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(0.4, Math.round((z / 1.35) * 100) / 100))}
          >
            <Minus size={14} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(8, Math.round(z * 1.35 * 100) / 100))}
          >
            <Plus size={14} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Reset map zoom"
            onClick={resetView}
          >
            <Maximize2 size={14} /> Fit
          </Button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="ss-geo-map-svg"
        role="img"
        aria-label="Offline Household Coordinate Map"
        onPointerDown={(e) => {
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        {/* Subtle coordinate graticule */}
        {[1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1={0}
              y1={(HEIGHT / 5) * i}
              x2={WIDTH}
              y2={(HEIGHT / 5) * i}
              stroke="rgba(148,163,184,0.22)"
              strokeDasharray="4 4"
            />
            <line
              x1={(WIDTH / 5) * i}
              y1={0}
              x2={(WIDTH / 5) * i}
              y2={HEIGHT}
              stroke="rgba(148,163,184,0.22)"
              strokeDasharray="4 4"
            />
          </g>
        ))}

        {/* Cluster centroids */}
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

        {/* Verified household pins */}
        {verifiedLocations.map((loc) => {
          if (loc.latitude === null || loc.longitude === null) return null;
          const pt = projectPoint(loc.latitude, loc.longitude);
          const isSel = loc.household_id === selectedHouseholdId;
          const fill = markerColor(loc.highest_priority, isSel);
          const stopNum = stopOrderMap.get(loc.household_id);
          return (
            <g
              key={loc.household_id}
              transform={`translate(${pt.x}, ${pt.y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectHousehold?.(loc.household_id)}
            >
              {isSel && (
                <circle r={17} fill="none" stroke="#2563eb" strokeWidth={2} />
              )}
              <circle r={stopNum ? 12 : 9} fill={fill} stroke="#fff" strokeWidth={2} />
              <text
                y={3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#ffffff"
              >
                {stopNum ? String(stopNum) : loc.highest_priority ? `P${loc.highest_priority}` : '·'}
              </text>
              <text
                y={22}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="currentColor"
              >
                {loc.house_no ?? loc.household_id}
              </text>
            </g>
          );
        })}

        {/* Scale bar */}
        <g transform={`translate(16, ${HEIGHT - 22})`}>
          <line x1={0} y1={0} x2={Math.min(120, Math.round((WIDTH - PAD * 2) / 4))} y2={0} stroke="currentColor" strokeWidth={2} />
          <text x={0} y={-5} fontSize="10" fill="currentColor">
            ~{scaleLabel} straight-line
          </text>
        </g>
      </svg>

      <div className="ss-geo-legend">
        <span><span className="ss-dot" style={{ background: '#dc2626' }} /> P1 Urgent</span>
        <span><span className="ss-dot" style={{ background: '#d97706' }} /> P2 Routine</span>
        <span><span className="ss-dot" style={{ background: '#0d9488' }} /> P3 Follow-up</span>
        <span><span className="ss-dot" style={{ background: '#64748b' }} /> No Due Items</span>
      </div>
    </div>
  );
};
