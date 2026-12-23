/**
 * Lightweight client-side Sentry error reporter using Sentry's official Envelope API.
 * Strictly scrubs message length and never sends secrets or auth tokens.
 */

function parseClientDsn(raw?: string): { key: string; endpoint: string } | null {
  const val = raw?.trim();
  if (!val) return null;
  try {
    const u = new URL(val);
    const projectId = u.pathname.replace(/^\/+/, "");
    if (!u.username || !projectId) return null;
    return { key: u.username, endpoint: `${u.protocol}//${u.host}/api/${projectId}/envelope/` };
  } catch {
    return null;
  }
}

export function isClientMonitoringEnabled(): boolean {
  return Boolean(parseClientDsn(process.env.EXPO_PUBLIC_SENTRY_DSN));
}

export function reportClientError(err: unknown, screen?: string): void {
  const dsn = parseClientDsn(process.env.EXPO_PUBLIC_SENTRY_DSN);
  if (!dsn) return;

  const msg = err instanceof Error ? err.message : String(err);
  const type = err instanceof Error ? err.name : "Error";
  const now = new Date().toISOString();
  const eventId = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(
    "",
  );

  const header = JSON.stringify({ event_id: eventId, sent_at: now, dsn: process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() });
  const itemHeader = JSON.stringify({ type: "event" });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: now,
    level: "error",
    platform: "javascript",
    exception: { values: [{ type, value: msg.slice(0, 260) }] },
    tags: { screen: (screen || "unknown").slice(0, 60) },
  });

  void fetch(dsn.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=day-to-dech-client/0.2.0`,
    },
    body: `${header}\n${itemHeader}\n${payload}\n`,
  }).catch(() => {
    // Monitoring must never break the app
  });
}
