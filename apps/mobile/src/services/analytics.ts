/**
 * Privacy-safe PostHog product analytics helper (Expo Web / Android).
 * Only sends non-PII event names & metadata when EXPO_PUBLIC_POSTHOG_KEY is set.
 */

const BLOCKED_KEYS = /password|token|secret|email|phone|otp|pin|prompt|body|text/i;

export function isAnalyticsEnabled(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim());
}

export function trackEvent(
  event: string,
  distinctId: string,
  properties?: Record<string, string | number | boolean>,
): void {
  const apiKey = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim();
  if (!apiKey || !distinctId) return;

  const host = (process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com").replace(
    /\/+$/,
    "",
  );
  const safeProps: Record<string, string | number | boolean> = {};
  if (properties) {
    for (const [k, v] of Object.entries(properties)) {
      if (!BLOCKED_KEYS.test(k)) safeProps[k] = v;
    }
  }

  void fetch(`${host}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      event: event.slice(0, 80),
      distinct_id: distinctId.slice(0, 120),
      properties: { ...safeProps, $lib: "day-to-dech-client" },
      timestamp: new Date().toISOString(),
    }),
  }).catch(() => {
    // Analytics must never interrupt UX
  });
}
