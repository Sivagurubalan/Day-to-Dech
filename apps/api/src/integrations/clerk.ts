/**
 * Optional Clerk authentication adapter.
 *
 * Day-to-Dech's primary auth uses Conversational Name Onboarding + JWT sessions
 * (plus optional Supabase Auth). Clerk stays strictly opt-in and only activates
 * when CLERK_SECRET_KEY is configured, preserving existing user flows intact.
 */

export interface ClerkSessionVerification {
  ok: boolean;
  provider: "clerk";
  userId?: string;
  email?: string;
  error?: string;
}

export function isClerkConfigured(): boolean {
  return Boolean(process.env.CLERK_SECRET_KEY?.trim());
}

/**
 * Verifies a Clerk session ID or user lookup via Clerk's official Backend REST API
 * without bundling any secret key into the frontend.
 */
export async function verifyClerkUserById(userId: string): Promise<ClerkSessionVerification> {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) {
    return { ok: false, provider: "clerk", error: "Clerk is not configured" };
  }
  const cleanId = userId.trim();
  if (!cleanId || !/^user_[A-Za-z0-9]+$/.test(cleanId)) {
    return { ok: false, provider: "clerk", error: "Invalid Clerk user id format" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(cleanId)}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, provider: "clerk", error: `Clerk API returned HTTP ${res.status}` };
    }
    const json: any = await res.json();
    const primaryEmail = Array.isArray(json?.email_addresses)
      ? json.email_addresses.find((e: any) => e.id === json.primary_email_address_id)?.email_address
      : undefined;
    return {
      ok: true,
      provider: "clerk",
      userId: json?.id,
      email: typeof primaryEmail === "string" ? primaryEmail : undefined,
    };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      ok: false,
      provider: "clerk",
      error: err?.name === "AbortError" ? "Clerk request timed out" : "Clerk request failed",
    };
  }
}
