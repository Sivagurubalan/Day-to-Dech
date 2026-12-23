import crypto from "node:crypto";

/**
 * Lightweight server-side Sentry error reporter using Sentry's official Envelope API.
 * Scrubs sensitive fields and no-ops cleanly when SENTRY_DSN is not configured.
 */

interface ParsedDsn {
  publicKey: string;
  endpoint: string;
}

function parseDsn(raw?: string): ParsedDsn | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const projectId = u.pathname.replace(/^\/+/, "");
    if (!u.username || !projectId) return null;
    return {
      publicKey: u.username,
      endpoint: `${u.protocol}//${u.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

export function isSentryConfigured(): boolean {
  return Boolean(parseDsn(process.env.SENTRY_DSN));
}

export async function captureSentryException(
  err: unknown,
  context?: { route?: string; method?: string; statusCode?: number },
): Promise<{ sent: boolean; eventId?: string }> {
  const parsed = parseDsn(process.env.SENTRY_DSN);
  if (!parsed) return { sent: false };

  const errorObj = err instanceof Error ? err : new Error(String(err));
  const eventId = crypto.randomBytes(16).toString("hex");
  const now = new Date().toISOString();

  const header = JSON.stringify({
    event_id: eventId,
    sent_at: now,
    dsn: process.env.SENTRY_DSN?.trim(),
  });
  const itemHeader = JSON.stringify({ type: "event" });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: now,
    level: "error",
    platform: "node",
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "production",
    release: process.env.SENTRY_RELEASE || "day-to-dech@0.2.0",
    exception: {
      values: [
        {
          type: errorObj.name || "Error",
          value: (errorObj.message || "Unhandled error").slice(0, 300),
        },
      ],
    },
    tags: {
      route: context?.route ? context.route.split("?")[0].slice(0, 100) : "unknown",
      method: context?.method || "UNKNOWN",
      status: String(context?.statusCode ?? 500),
    },
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(parsed.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=day-to-dech/0.2.0`,
      },
      signal: controller.signal,
      body: `${header}\n${itemHeader}\n${payload}\n`,
    });
    clearTimeout(timer);
    return { sent: res.ok, eventId };
  } catch {
    clearTimeout(timer);
    return { sent: false };
  }
}
