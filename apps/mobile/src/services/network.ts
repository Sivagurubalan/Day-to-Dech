import { useEffect, useState } from "react";
import { SyncOperationalMode } from "@routine/shared";

export type ConnectionQuality = "good" | "slow" | "offline";

export function resolveSecureApiUrl(rawUrl?: string): string {
  const base = (rawUrl || process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000").trim();
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i.test(base);
  if (!isLocal && base.startsWith("http://")) {
    return base.replace(/^http:\/\//i, "https://");
  }
  return base.replace(/\/+$/, "");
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
    throw lastErr instanceof Error ? lastErr : new Error("Network request failed");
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
