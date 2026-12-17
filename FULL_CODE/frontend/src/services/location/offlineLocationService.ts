import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { validateCoordinates } from '../../utils/geospatial';

export interface GpsFixResult {
  latitude: number;
  longitude: number;
  accuracy_m: number;
  captured_at: string;
  capture_source: 'device_gps';
  device_ref: string;
}

/**
 * Captures offline GNSS coordinates directly from the Android device (or browser fallback)
 * without calling any external map/geocoding services and without logging raw coordinates.
 */
export async function captureOfflineDeviceGps(): Promise<GpsFixResult> {
  if (Capacitor.isNativePlatform()) {
    const perms = await Geolocation.checkPermissions();
    if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
      const req = await Geolocation.requestPermissions({
        permissions: ['location', 'coarseLocation'],
      });
      if (req.location !== 'granted' && req.coarseLocation !== 'granted') {
        throw new Error(
          'Location permission denied. Enable precise location in Android App Info to capture GPS offline.',
        );
      }
    }

    let pos;
    try {
      pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 45_000,
        maximumAge: 30_000,
      });
    } catch {
      pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 15_000,
        maximumAge: 120_000,
      });
    }
    const lat = Number(pos.coords.latitude);
    const lng = Number(pos.coords.longitude);
    const acc = Math.round(Number(pos.coords.accuracy ?? 0) * 10) / 10;
    const check = validateCoordinates({ latitude: lat, longitude: lng, accuracy_m: acc });
    if (!check.valid) {
      throw new Error(check.reason ?? 'Device returned invalid GPS coordinates.');
    }

    return {
      latitude: Math.round(lat * 1e6) / 1e6,
      longitude: Math.round(lng * 1e6) / 1e6,
      accuracy_m: acc,
      captured_at: new Date(pos.timestamp || Date.now()).toISOString(),
      capture_source: 'device_gps',
      device_ref: 'android-gnss',
    };
  }

  // Browser / desktop fallback (still strictly hardware/OS geolocation, never fabricated)
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error(
      'Hardware GPS is unavailable in this environment. Use Authorized Manual Coordinate Entry or run on Android.',
    );
  }

  return await new Promise<GpsFixResult>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        const acc = Math.round(Number(pos.coords.accuracy ?? 0) * 10) / 10;
        const check = validateCoordinates({ latitude: lat, longitude: lng, accuracy_m: acc });
        if (!check.valid) {
          reject(new Error(check.reason ?? 'Geolocation returned invalid coordinates.'));
          return;
        }
        resolve({
          latitude: Math.round(lat * 1e6) / 1e6,
          longitude: Math.round(lng * 1e6) / 1e6,
          accuracy_m: acc,
          captured_at: new Date(pos.timestamp || Date.now()).toISOString(),
          capture_source: 'device_gps',
          device_ref: 'web-geolocation',
        });
      },
      (err) => {
        reject(new Error(err.message || 'Unable to acquire device GPS fix.'));
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}
