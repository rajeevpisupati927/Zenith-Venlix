import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { API_CONFIG } from './apiConfig';

export class ApiClientError extends Error {
  readonly status: number | null;
  readonly isNetworkError: boolean;
  readonly detail: string;

  constructor(message: string, opts?: { status?: number | null; isNetworkError?: boolean; detail?: string }) {
    super(message);
    this.name = 'ApiClientError';
    this.status = opts?.status ?? null;
    this.isNetworkError = Boolean(opts?.isNetworkError);
    this.detail = opts?.detail ?? message;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function requestJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? API_CONFIG.requestTimeoutMs,
  );

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort);
    }
  }

  try {
    if (Capacitor.isNativePlatform()) {
      const timeoutMs = options.timeoutMs ?? API_CONFIG.requestTimeoutMs;
      const res = await CapacitorHttp.request({
        url,
        method: options.method ?? 'GET',
        headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        data: options.body,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      if (res.status < 200 || res.status >= 300) {
        const errPayload = res.data as { detail?: string } | undefined;
        const detail =
          errPayload && typeof errPayload.detail === 'string'
            ? errPayload.detail
            : `HTTP ${res.status}`;
        throw new ApiClientError(detail, { status: res.status, detail });
      }
      return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as T;
    }

    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status} ${response.statusText}`;
      try {
        const errPayload = (await response.json()) as { detail?: string };
        if (errPayload && typeof errPayload.detail === 'string') {
          detail = errPayload.detail;
        }
      } catch {
        // Keep status text
      }
      throw new ApiClientError(detail, { status: response.status, detail });
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('Request timed out or was cancelled.', {
        isNetworkError: true,
        detail: 'Connection timed out while contacting the backend service.',
      });
    }
    throw new ApiClientError('Unable to reach backend service. Verify server and network connectivity.', {
      isNetworkError: true,
      detail: err instanceof Error ? err.message : 'Network failure',
    });
  } finally {
    globalThis.clearTimeout(timeout);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
