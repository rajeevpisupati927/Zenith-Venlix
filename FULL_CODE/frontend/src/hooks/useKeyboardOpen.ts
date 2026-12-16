import { useEffect, useState } from 'react';

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * Tracks whether an on-screen soft keyboard (IME) is open:
 * 1. Primary on native Android: `swasthya:ime` dispatched by MainActivity WindowInsetsCompat listener
 * 2. Progressive fallback on mobile browsers / WebViews: `visualViewport` shrink while input focused
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let nativeAuthoritative = false;
    let baselineHeight = window.visualViewport?.height ?? window.innerHeight;

    const handleNativeIme = (evt: Event) => {
      nativeAuthoritative = true;
      const custom = evt as CustomEvent<{ open?: boolean }>;
      setOpen(Boolean(custom.detail?.open));
    };

    const evaluateVisualViewport = () => {
      if (nativeAuthoritative) return;
      const vv = window.visualViewport;
      if (!vv) return;
      if (!isEditableElementFocused()) {
        if (vv.height > baselineHeight) baselineHeight = vv.height;
        setOpen(false);
        return;
      }
      if (vv.height > baselineHeight) {
        baselineHeight = vv.height;
      }
      const shrunk = baselineHeight - vv.height > 120 || vv.height < baselineHeight * 0.78;
      setOpen(shrunk);
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        if (!isEditableElementFocused() && !nativeAuthoritative) {
          setOpen(false);
        }
      }, 80);
    };

    window.addEventListener('swasthya:ime', handleNativeIme);
    window.visualViewport?.addEventListener('resize', evaluateVisualViewport);
    window.addEventListener('focusin', evaluateVisualViewport);
    window.addEventListener('focusout', handleFocusOut);

    return () => {
      window.removeEventListener('swasthya:ime', handleNativeIme);
      window.visualViewport?.removeEventListener('resize', evaluateVisualViewport);
      window.removeEventListener('focusin', evaluateVisualViewport);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('ss-kb-open', open);
    return () => {
      document.documentElement.classList.remove('ss-kb-open');
    };
  }, [open]);

  return open;
}
