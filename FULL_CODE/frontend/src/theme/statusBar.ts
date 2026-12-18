import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { ResolvedTheme } from './ThemeProvider';

function resolveCanvasHex(resolvedTheme: ResolvedTheme): string {
  if (typeof document !== 'undefined') {
    const tokenColor = getComputedStyle(document.documentElement)
      .getPropertyValue('--bg-canvas')
      .trim();
    if (/^#[0-9a-fA-F]{6}$/.test(tokenColor)) {
      return tokenColor;
    }
  }
  return resolvedTheme === 'dark' ? '#000000' : '#f6fafc';
}

/**
 * Configure native Android/iOS status bar on Capacitor builds without affecting web browsers.
 */
export async function syncNativeStatusBar(resolvedTheme: ResolvedTheme): Promise<void> {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) {
    return;
  }

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({
      style: resolvedTheme === 'dark' ? Style.Dark : Style.Light,
    });
    await StatusBar.setBackgroundColor({
      color: resolveCanvasHex(resolvedTheme),
    });
  } catch {
    // Safely ignore if host WebView/platform restricts a status bar call
  }
}
