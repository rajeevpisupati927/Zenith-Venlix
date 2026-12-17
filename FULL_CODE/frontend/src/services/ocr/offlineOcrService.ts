import { Capacitor, registerPlugin } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import type {
  ImageQualityReport,
  OcrLanguageMode,
  OcrLineResult,
} from '../../types/domain';
import { detectDominantScript } from '../../utils/ocrFieldExtractor';

export interface NativeOcrCapabilities {
  supported: boolean;
  offline: boolean;
  englishEngine: string;
  hindiEngine: string;
  teluguEngine: string;
  teluguModelBundled: boolean;
  supportedLanguages: OcrLanguageMode[];
}

export interface SavePrivateImageResult {
  documentId: string;
  privateRelPath: string;
  imageSha256: string;
  byteLength: number;
  width: number;
  height: number;
  quality: ImageQualityReport;
}

export interface NativeRecognizeResult {
  rawText: string;
  detectedScript: string;
  engine: string;
  meanConfidence: number | null;
  latencyMs: number;
  languageMode: OcrLanguageMode;
  rotationApplied: number;
  lines: OcrLineResult[];
}

interface OfflineOcrNativePlugin {
  getCapabilities(): Promise<NativeOcrCapabilities>;
  savePrivateDocumentImage(options: {
    dataUrl: string;
    householdId: string;
  }): Promise<SavePrivateImageResult>;
  loadPrivateDocumentPreview(options: {
    privateRelPath: string;
  }): Promise<{ dataUrl: string }>;
  deletePrivateDocumentFile(options: {
    privateRelPath: string;
  }): Promise<{ deleted: boolean }>;
  recognizeDocument(options: {
    privateRelPath: string;
    languageMode: OcrLanguageMode;
    rotationDegrees?: number;
  }): Promise<NativeRecognizeResult>;
}

const OfflineOcrNative = registerPlugin<OfflineOcrNativePlugin>('OfflineOcr');

// Ephemeral in-memory blob map only for non-native desktop/test fallback
const webEphemeralPreviewStore = new Map<string, string>();

async function sha256HexBrowserOrFallback(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below for jsdom/restricted contexts
  }
  let h1 = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fallback-${(h1 >>> 0).toString(16).padStart(8, '0')}-${text.length}`;
}

export async function getOcrCapabilities(): Promise<NativeOcrCapabilities> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await OfflineOcrNative.getCapabilities();
    } catch {
      return {
        supported: false,
        offline: true,
        englishEngine: 'mlkit_latin_v2_unavailable',
        hindiEngine: 'mlkit_devanagari_v2_unavailable',
        teluguEngine: 'tesseract4android_tel_unavailable',
        teluguModelBundled: false,
        supportedLanguages: ['auto', 'en', 'hi', 'te'],
      };
    }
  }
  return {
    supported: false,
    offline: true,
    englishEngine: 'android_native_only (ML Kit Latin v2 in APK)',
    hindiEngine: 'android_native_only (ML Kit Devanagari v2 in APK)',
    teluguEngine: 'android_native_only (Tesseract4Android tel in APK)',
    teluguModelBundled: false,
    supportedLanguages: ['auto', 'en', 'hi', 'te'],
  };
}

/**
 * Captures a camera photo or selects an existing gallery/file image without
 * saving to public device gallery (saveToGallery: false).
 */
export async function captureOrSelectDocumentImage(
  mode: 'camera' | 'gallery'
): Promise<{ dataUrl: string }> {
  if (Capacitor.isNativePlatform()) {
    const photo = await Camera.getPhoto({
      quality: 92,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      saveToGallery: false,
      correctOrientation: true,
      source: mode === 'camera' ? CameraSource.Camera : CameraSource.Photos,
    });
    if (!photo.dataUrl) {
      throw new Error('Captured image did not return usable image data.');
    }
    return { dataUrl: photo.dataUrl };
  }

  // Desktop/Web fallback via hidden file input
  return await new Promise<{ dataUrl: string }>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (mode === 'camera') {
      input.capture = 'environment';
    }
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        reject(new Error('No document image selected.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve({ dataUrl: reader.result });
        } else {
          reject(new Error('Failed to read selected image file.'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read selected image file.'));
      reader.readAsDataURL(file);
    };
    input.oncancel = () => reject(new Error('Image selection cancelled.'));
    input.click();
  });
}

export async function savePrivateDocumentImage(
  dataUrl: string,
  householdId: string
): Promise<SavePrivateImageResult> {
  if (Capacitor.isNativePlatform()) {
    return await OfflineOcrNative.savePrivateDocumentImage({ dataUrl, householdId });
  }

  const documentId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const privateRelPath = `scanned_docs/${householdId.replace(/[^A-Za-z0-9_-]/g, '_')}/${documentId}.jpg`;
  const imageSha256 = await sha256HexBrowserOrFallback(dataUrl);
  webEphemeralPreviewStore.set(privateRelPath, dataUrl);
  return {
    documentId,
    privateRelPath,
    imageSha256,
    byteLength: dataUrl.length,
    width: 0,
    height: 0,
    quality: {
      meanLuminance: 128,
      sharpnessScore: 100,
      width: 0,
      height: 0,
      warnings: [],
    },
  };
}

export async function loadPrivateDocumentPreview(
  privateRelPath: string
): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await OfflineOcrNative.loadPrivateDocumentPreview({ privateRelPath });
      return res.dataUrl;
    } catch {
      return null;
    }
  }
  return webEphemeralPreviewStore.get(privateRelPath) ?? null;
}

export async function deletePrivateDocumentFile(
  privateRelPath: string
): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await OfflineOcrNative.deletePrivateDocumentFile({ privateRelPath });
      return res.deleted;
    } catch {
      return false;
    }
  }
  return webEphemeralPreviewStore.delete(privateRelPath);
}

/**
 * Runs fully offline on-device OCR via Android native ML Kit / Tesseract.
 * On non-native desktop browsers, fails honestly rather than calling cloud APIs or fabricating text.
 */
export async function recognizeDocumentOffline(
  privateRelPath: string,
  languageMode: OcrLanguageMode,
  rotationDegrees: number = 0
): Promise<NativeRecognizeResult> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error(
      'Native offline OCR (ML Kit Latin/Devanagari + Tesseract Telugu) runs directly on the Android APK. On desktop web mode, please paste or manually transcribe text for verification, or test camera/OCR on Android.'
    );
  }
  const result = await OfflineOcrNative.recognizeDocument({
    privateRelPath,
    languageMode,
    rotationDegrees,
  });
  return {
    ...result,
    detectedScript: result.detectedScript || detectDominantScript(result.rawText),
  };
}
