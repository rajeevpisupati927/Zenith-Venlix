import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { ResolvedTheme } from './ThemeProvider';

const LIGHT_CANVAS_HEX = '#F6FAFC';
const DARK_CANVAS_HEX = '#000000';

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
      color: resolvedTheme === 'dark' ? DARK_CANVAS_HEX : LIGHT_CANVAS_HEX,
    });
  } catch {
    // Safely ignore if host WebView/platform restricts a status bar call
  }
}
