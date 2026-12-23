/**
 * Upstash Redis REST adapter (caching, temporary OTP storage, and rate limiting).
 * Uses official Upstash REST API with zero extra dependencies and graceful
 * in-memory TTL fallback when UPSTASH_REDIS_REST_URL / TOKEN are unset.
 */

const memCache = new Map<string, { value: string; expiresAt: number }>();

function getConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isUpstashConfigured(): boolean {
  return Boolean(getConfig());
}

async function execRedis<T = unknown>(command: Array<string | number>): Promise<T | null> {
  const cfg = getConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify(command),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json: any = await res.json();
    return (json?.result ?? null) as T | null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function cacheGet(key: string): Promise<string | null> {
  if (isUpstashConfigured()) {
    const res = await execRedis<string>(["GET", key]);
    if (res !== null) return res;
  }
  const hit = memCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return hit.value;
}

export async function cacheSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  const ttl = Math.max(1, Math.floor(ttlSeconds));
  if (isUpstashConfigured()) {
    await execRedis(["SET", key, value, "EX", ttl]);
    return;
  }
  memCache.set(key, { value, expiresAt: Date.now() + ttl * 1000 });
}

export async function cacheDel(key: string): Promise<void> {
  if (isUpstashConfigured()) {
    await execRedis(["DEL", key]);
    return;
  }
  memCache.delete(key);
}

/**
 * Sliding fixed-window rate limiter backed by Upstash INCR + EXPIRE (or in-memory fallback).
 */
export async function checkDistributedRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; count: number; backend: "upstash" | "memory" }> {
  const key = `rl:${bucketKey}`;
  if (isUpstashConfigured()) {
    const count = await execRedis<number>(["INCR", key]);
    if (typeof count === "number") {
      if (count === 1) await execRedis(["EXPIRE", key, Math.max(1, windowSeconds)]);
      return { allowed: count <= maxRequests, count, backend: "upstash" };
    }
  }
  const now = Date.now();
  const hit = memCache.get(key);
  if (!hit || now > hit.expiresAt) {
    memCache.set(key, { value: "1", expiresAt: now + windowSeconds * 1000 });
    return { allowed: true, count: 1, backend: "memory" };
  }
  const next = Number(hit.value || 0) + 1;
  memCache.set(key, { value: String(next), expiresAt: hit.expiresAt });
  return { allowed: next <= maxRequests, count: next, backend: "memory" };
}

/** Store hashed OTP temporarily with automatic TTL expiration. */
export async function storeTempOtpHash(
  scopeKey: string,
  codeHash: string,
  ttlSeconds = 900,
): Promise<void> {
  await cacheSet(`otp:${scopeKey}`, codeHash, ttlSeconds);
}

export async function consumeTempOtpHash(scopeKey: string): Promise<string | null> {
  const val = await cacheGet(`otp:${scopeKey}`);
  if (val) await cacheDel(`otp:${scopeKey}`);
  return val;
}
