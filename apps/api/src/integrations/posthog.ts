/**
 * Server-side PostHog analytics adapter via official Capture REST API.
 * Strictly strips sensitive keys (tokens, passwords, emails, prompts) and no-ops
 * cleanly when POSTHOG_API_KEY is not configured.
 */

const BLOCKED_PROP_RE = /password|token|secret|authorization|cookie|email|phone|otp|prompt|body|text/i;

export function isPostHogConfigured(): boolean {
  return Boolean(process.env.POSTHOG_API_KEY?.trim());
}

function sanitizeProps(props?: Record<string, unknown>): Record<string, unknown> {
  if (!props) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (BLOCKED_PROP_RE.test(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[k] = typeof v === "string" ? v.slice(0, 120) : v;
    }
  }
  return out;
}

export async function capturePostHogEvent(input: {
  distinctId: string;
  event: string;
  properties?: Record<string, unknown>;
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.POSTHOG_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "unconfigured" };

  const host = (process.env.POSTHOG_HOST || "https://us.i.posthog.com").trim().replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${host}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        api_key: apiKey,
        event: input.event.slice(0, 80),
        distinct_id: input.distinctId.slice(0, 120),
        properties: {
          ...sanitizeProps(input.properties),
          $lib: "day-to-dech-api",
        },
        timestamp: new Date().toISOString(),
      }),
    });
    clearTimeout(timer);
    return { sent: res.ok, reason: res.ok ? undefined : `http_${res.status}` };
  } catch {
    clearTimeout(timer);
    return { sent: false, reason: "network_error" };
  }
}
