import { useEffect, useState } from "react";
import { SyncOperationalMode } from "@routine/shared";

export type ConnectionQuality = "good" | "slow" | "offline";

const API_URL_STORAGE_KEY = "dtd_api_url_override";

function isPrivateOrLoopbackUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return /^(localhost|127\.0\.0\.1|10\.0\.2\.2|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/i.test(
      u.hostname,
    );
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i.test(raw);
  }
}

export function getRuntimeApiUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage?.getItem(API_URL_STORAGE_KEY)?.trim();
    return saved || null;
  } catch {
    return null;
  }
}

export function setRuntimeApiUrl(rawUrl: string | null): string {
  const cleaned = rawUrl?.trim().replace(/\/+$/, "") || "";
  if (typeof window !== "undefined") {
    try {
      if (!cleaned) window.localStorage?.removeItem(API_URL_STORAGE_KEY);
      else window.localStorage?.setItem(API_URL_STORAGE_KEY, resolveSecureApiUrl(cleaned));
    } catch {
      // ignore storage restrictions
    }
  }
  return resolveSecureApiUrl(cleaned || undefined);
}

export function resolveSecureApiUrl(rawUrl?: string): string {
  const runtimeOverride = !rawUrl ? getRuntimeApiUrl() : null;
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  let base = (rawUrl || runtimeOverride || envUrl || "http://localhost:4000").trim();

  if (!/^https?:\/\//i.test(base)) {
    base = isPrivateOrLoopbackUrl(`http://${base}`) ? `http://${base}` : `https://${base}`;
  }

  // When served live on a hosted HTTPS website or over LAN HTTP, talk to the same host cleanly
  if (
    !rawUrl &&
    !runtimeOverride &&
    base === "http://localhost:4000" &&
    typeof window !== "undefined" &&
    window.location?.hostname &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    if (window.location.protocol === "https:") {
      base = window.location.origin;
    } else if (window.location.protocol === "http:") {
      base = `http://${window.location.hostname}:4000`;
    }
  }

  if (base.startsWith("http://") && !isPrivateOrLoopbackUrl(base)) {
    base = base.replace(/^http:\/\//i, "https://");
  }
  return base.replace(/\/+$/, "");
}

export function isCapacitorAndroidWebView(): boolean {
  if (typeof window === "undefined") return false;
  const origin = window.location?.origin || "";
  const cap = (window as any).Capacitor;
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
    return true;
  }
  return origin === "https://localhost" || origin === "capacitor://localhost";
}

export function isApkLoopbackUrl(url = resolveSecureApiUrl()): boolean {
  return isCapacitorAndroidWebView() && isPrivateOrLoopbackUrl(url);
}

export async function checkApiHealth(customUrl?: string): Promise<{
  ok: boolean;
  url: string;
  error?: string;
}> {
  const url = resolveSecureApiUrl(customUrl);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, url, error: "Device is offline" };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${url}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, url, error: `HTTP ${res.status}` };
    const data: any = await res.json().catch(() => null);
    return { ok: Boolean(data?.ok), url };
  } catch (err: any) {
    return { ok: false, url, error: err?.message || "Unreachable" };
  }
}

const inFlightGetRequests = new Map<string, Promise<Response>>();

function detectInitialQuality(): ConnectionQuality {
  if (typeof navigator !== "undefined") {
    if (navigator.onLine === false) return "offline";
    const eff = (navigator as any).connection?.effectiveType;
    if (eff === "slow-2g" || eff === "2g") return "slow";
  }
  return "good";
}

let currentQuality: ConnectionQuality = detectInitialQuality();
let isSyncingFlag = false;
const qualityListeners = new Set<(q: ConnectionQuality) => void>();
const syncFlagListeners = new Set<(syncing: boolean) => void>();
const reconnectListeners = new Set<() => void>();

function notifyQuality(q: ConnectionQuality) {
  const wasOffline = currentQuality === "offline";
  currentQuality = q;
  qualityListeners.forEach((fn) => fn(q));
  if (wasOffline && q !== "offline") {
    reconnectListeners.forEach((fn) => fn());
  }
}

export function setSyncInProgress(active: boolean) {
  isSyncingFlag = active;
  syncFlagListeners.forEach((fn) => fn(active));
}

export function onNetworkReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener);
  return () => reconnectListeners.delete(listener);
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("online", () => notifyQuality(detectInitialQuality()));
  window.addEventListener("offline", () => notifyQuality("offline"));
}

// Initialize Capacitor Network listener safely in Android WebView
let capacitorNetworkBound = false;
export function bindCapacitorNetworkListener() {
  if (capacitorNetworkBound) return;
  capacitorNetworkBound = true;
  import("@capacitor/network")
    .then(({ Network }) => {
      Network.getStatus()
        .then((status) => {
          notifyQuality(status.connected ? detectInitialQuality() : "offline");
        })
        .catch(() => {});
      Network.addListener("networkStatusChange", (status) => {
        notifyQuality(status.connected ? detectInitialQuality() : "offline");
      }).catch(() => {});
    })
    .catch(() => {});
}

export function useNetworkStatus() {
  const [quality, setQuality] = useState<ConnectionQuality>(() =>
    typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : currentQuality,
  );
  const [syncing, setSyncing] = useState<boolean>(isSyncingFlag);

  useEffect(() => {
    bindCapacitorNetworkListener();
    const syncLive = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setQuality("offline");
      } else {
        setQuality(currentQuality);
      }
    };
    syncLive();
    qualityListeners.add(setQuality);
    syncFlagListeners.add(setSyncing);
    return () => {
      qualityListeners.delete(setQuality);
      syncFlagListeners.delete(setSyncing);
    };
  }, []);

  const liveQuality: ConnectionQuality =
    typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : quality;

  const operationalMode: SyncOperationalMode =
    liveQuality === "offline" ? "offline" : syncing ? "syncing" : "online";

  return {
    isOnline: liveQuality !== "offline",
    isSlow: liveQuality === "slow",
    quality: liveQuality,
    syncing,
    operationalMode,
  };
}

export interface ResilientFetchOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  dedupeKey?: string;
}

export async function resilientFetch(
  url: string,
  options: ResilientFetchOptions = {},
): Promise<Response> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    notifyQuality("offline");
    throw new Error("Offline: no internet connection");
  }

  const method = (options.method || "GET").toUpperCase();
  const retries = options.retries ?? (method === "GET" ? 2 : 0);
  const timeoutMs = options.timeoutMs ?? 6000;
  const dedupeKey = options.dedupeKey ?? (method === "GET" ? `${method}:${url}` : undefined);

  if (dedupeKey && inFlightGetRequests.has(dedupeKey)) {
    const shared = await inFlightGetRequests.get(dedupeKey)!;
    return shared.clone();
  }

  const executeAttempt = async (): Promise<Response> => {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const started = Date.now();
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timer);
        const elapsed = Date.now() - started;
        notifyQuality(elapsed > 2600 ? "slow" : "good");
        if (res.status >= 500 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
        return res;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 650 * (attempt + 1)));
          continue;
        }
      }
    }
    const targetOrigin = (() => {
      try {
        return new URL(url).origin;
      } catch {
        return url;
      }
    })();
    if (lastErr instanceof Error) {
      const m = lastErr.message || "";
      if (
        lastErr.name === "AbortError" ||
        /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(m)
      ) {
        throw new Error(
          `Cannot reach Day-to-Dech server (${targetOrigin}). Check your internet or tap "Server settings" to connect a live API URL.`,
        );
      }
      throw lastErr;
    }
    throw new Error(
      `Cannot reach Day-to-Dech server (${targetOrigin}). Check your internet or tap "Server settings" to connect a live API URL.`,
    );
  };

  if (dedupeKey) {
    const promise = executeAttempt().finally(() => {
      inFlightGetRequests.delete(dedupeKey);
    });
    inFlightGetRequests.set(dedupeKey, promise);
    const res = await promise;
    return res.clone();
  }

  return executeAttempt();
}
