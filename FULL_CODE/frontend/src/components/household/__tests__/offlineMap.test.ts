import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HouseholdLocationOut } from '../../../types/domain';
import {
  clampZoom,
  computeMidpointPinchTransform,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  OfflineHouseholdMapCanvas,
  SVG_HEIGHT,
  SVG_WIDTH,
} from '../OfflineHouseholdMapCanvas';

function makeLoc(overrides: Partial<HouseholdLocationOut>): HouseholdLocationOut {
  return {
    household_id: 'HH-1',
    house_no: 'H-1',
    head_name: 'Sita Devi',
    village: 'Amrapur',
    highest_priority: 1,
    due_items_count: 2,
    open_followup_tasks_count: 1,
    latitude: 25.4358,
    longitude: 81.8463,
    accuracy_m: 8.5,
    captured_at: '2026-10-26T08:00:00Z',
    capture_source: 'device_gps',
    verification_status: 'VERIFIED',
    captured_by: 'ASHA-096P',
    verified_by: 'ASHA-096P',
    verified_at: '2026-10-26T08:00:00Z',
    device_ref: 'android-gnss',
    correction_reason: null,
    version: 1,
    updated_at: '2026-10-26T08:00:00Z',
    sync_status: 'local_only',
    ...overrides,
  };
}

describe('OfflineHouseholdMapCanvas Gesture-First Touch UX', () => {
  it('renders gesture-first controls (Fit, Reset, Current Location), legend, and zero external tile URLs', () => {
    const locs = [
      makeLoc({ household_id: 'HH-1', house_no: '101', latitude: 25.4358, longitude: 81.8463, highest_priority: 1 }),
      makeLoc({ household_id: 'HH-2', house_no: '102', latitude: 25.4458, longitude: 81.8563, highest_priority: 3 }),
    ];
    const html = renderToStaticMarkup(
      React.createElement(OfflineHouseholdMapCanvas, {
        verifiedLocations: locs,
        selectedHouseholdId: 'HH-1',
        currentPosition: { latitude: 25.44, longitude: 81.85, accuracy_m: 10 },
        onRequestCurrentLocation: () => {},
      }),
    );

    expect(html).toContain('Offline Household Coordinate Map');
    expect(html).toContain('Fit all markers');
    expect(html).toContain('Reset map view');
    expect(html).toContain('Center on current location');
    expect(html).not.toContain('Zoom in map');
    expect(html).not.toContain('Zoom out map');
    expect(html).toContain('P1 Urgent');
    expect(html).toContain('P2 Routine');
    expect(html).toContain('P3 Follow-up');
    expect(html).toContain('No Due Items');
    expect(html).toContain('Cluster');
    expect(html).toContain('My GPS');
    expect(html).not.toContain('tile.openstreetmap.org');
    expect(html).not.toContain('googleapis.com/maps');
  });

  it('keeps pinch midpoint anchored without jumping and enforces zoom limits', () => {
    expect(clampZoom(0.1)).toBe(MAP_MIN_ZOOM);
    expect(clampZoom(50)).toBe(MAP_MAX_ZOOM);

    // Suppose a point at world offset (dx=100, dy=-50) is under the fingers at (midSvgX, midSvgY)
    const origZoom = 1.5;
    const origPan = { x: 20, y: -10 };
    const worldDx = 100;
    const worldDy = -50;
    const midSvgX = SVG_WIDTH / 2 + worldDx * origZoom + origPan.x;
    const midSvgY = SVG_HEIGHT / 2 - worldDy * origZoom + origPan.y;

    const next = computeMidpointPinchTransform({
      origZoom,
      origPan,
      scaleRatio: 2.0,
      midSvgX,
      midSvgY,
    });

    expect(next.zoom).toBe(3.0);
    const anchoredX = SVG_WIDTH / 2 + worldDx * next.zoom + next.pan.x;
    const anchoredY = SVG_HEIGHT / 2 - worldDy * next.zoom + next.pan.y;
    expect(anchoredX).toBeCloseTo(midSvgX, 6);
    expect(anchoredY).toBeCloseTo(midSvgY, 6);
  });

  it('clusters nearby markers at low zoom and expands them when zoomed in', () => {
    const closeLocs = [
      makeLoc({ household_id: 'HH-A', house_no: 'A1', latitude: 25.4358, longitude: 81.8463 }),
      makeLoc({ household_id: 'HH-B', house_no: 'B1', latitude: 25.4359, longitude: 81.8464 }),
      makeLoc({ household_id: 'HH-FAR', house_no: 'F1', latitude: 25.4558, longitude: 81.8663 }),
    ];

    const clusteredHtml = renderToStaticMarkup(
      React.createElement(OfflineHouseholdMapCanvas, {
        verifiedLocations: closeLocs,
        zoom: 1,
      }),
    );
    expect(clusteredHtml).toContain('Expand cluster of 2 households');
    expect(clusteredHtml).toContain('Select House F1');

    const expandedHtml = renderToStaticMarkup(
      React.createElement(OfflineHouseholdMapCanvas, {
        verifiedLocations: closeLocs,
        zoom: 2.5,
      }),
    );
    expect(expandedHtml).not.toContain('Expand cluster of');
    expect(expandedHtml).toContain('Select House A1');
    expect(expandedHtml).toContain('Select House B1');
    expect(expandedHtml).toContain('Select House F1');
  });

  it('handles empty and missing-coordinate datasets cleanly', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(OfflineHouseholdMapCanvas, {
        verifiedLocations: [makeLoc({ latitude: null, longitude: null })],
      }),
    );
    expect(emptyHtml).toContain('No households have');

    const filteredEmptyHtml = renderToStaticMarkup(
      React.createElement(OfflineHouseholdMapCanvas, {
        verifiedLocations: [],
        totalVerifiedCount: 5,
      }),
    );
    expect(filteredEmptyHtml).toContain('No verified households match the active filters');
  });
});
