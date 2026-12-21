import crypto from "crypto";

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

export interface SupabaseVerifiedProfile {
  supabaseUserId: string;
  email: string;
  emailVerified: boolean;
  name?: string | null;
  avatarUrl?: string | null;
  googleId?: string | null;
  provider: "google" | "email" | "phone";
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return {
    url,
    anonKey,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
  };
}

export interface SupabaseProviderStatus {
  supabaseConfigured: boolean;
  emailEnabled: boolean;
  googleEnabled: boolean;
  phoneEnabled: boolean;
  mailerAutoconfirm: boolean;
  directGoogleConfigured: boolean;
}

export interface SupabaseAuthAdapter {
  isConfigured: () => boolean;
  getProviderStatus: () => Promise<SupabaseProviderStatus>;
  sendPhoneOtp: (phoneNumber: string) => Promise<{ messageId?: string }>;
  verifyPhoneOtp: (
    phoneNumber: string,
    code: string,
  ) => Promise<{ userId: string; phone: string }>;
  sendEmailOtp: (
    email: string,
    options?: { createUser?: boolean; redirectTo?: string; data?: Record<string, any> },
  ) => Promise<{ messageId?: string }>;
  verifyEmailOtp: (
    email: string,
    token: string,
    type?: "email" | "signup" | "recovery",
  ) => Promise<SupabaseVerifiedProfile>;
  verifyTokenHash: (
    tokenHash: string,
    type?: "email" | "signup" | "recovery" | "magiclink",
  ) => Promise<SupabaseVerifiedProfile>;
  sendPasswordRecovery: (email: string, redirectTo?: string) => Promise<void>;
  buildGoogleAuthorizeUrl: (params: {
    redirectTo: string;
    codeChallenge: string;
  }) => Promise<{ url: string; provider: "supabase" | "google"; state?: string }>;
  exchangeSupabasePkceCode: (
    authCode: string,
    codeVerifier: string,
  ) => Promise<SupabaseVerifiedProfile>;
  getUserByAccessToken: (accessToken: string) => Promise<SupabaseVerifiedProfile>;
}

export class SupabaseHttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "SupabaseHttpError";
    this.status = status;
    this.code = code;
  }
}

async function buildSupabaseError(res: Response, fallback: string): Promise<SupabaseHttpError> {
  try {
    const json: any = await res.json();
    const message =
      json?.msg ||
      json?.error_description ||
      json?.message ||
      json?.error ||
      fallback;
    const code = typeof json?.error_code === "string" ? json.error_code : undefined;
    return new SupabaseHttpError(res.status, String(message), code);
  } catch {
    return new SupabaseHttpError(res.status, fallback);
  }
}

function mapSupabaseUser(user: any): SupabaseVerifiedProfile {
  const appMeta = user?.app_metadata || {};
  const userMeta = user?.user_metadata || {};
  const identities = Array.isArray(user?.identities) ? user.identities : [];
  const googleIdentity = identities.find((i: any) => i?.provider === "google");
  const isGoogle =
    appMeta?.provider === "google" ||
    Boolean(googleIdentity) ||
    Boolean(userMeta?.iss?.includes("accounts.google.com"));

  const email = String(user?.email || userMeta?.email || "").trim().toLowerCase();
  const googleEmailVerified =
    userMeta?.email_verified === true ||
    googleIdentity?.identity_data?.email_verified === true;
  const emailVerified = Boolean(user?.email_confirmed_at || user?.confirmed_at || googleEmailVerified);

  return {
    supabaseUserId: String(user?.id || ""),
    email,
    emailVerified,
    name: userMeta?.full_name || userMeta?.name || googleIdentity?.identity_data?.full_name || null,
    avatarUrl:
      userMeta?.avatar_url ||
      userMeta?.picture ||
      googleIdentity?.identity_data?.avatar_url ||
      googleIdentity?.identity_data?.picture ||
      null,
    googleId: isGoogle
      ? String(
          googleIdentity?.id ||
            userMeta?.provider_id ||
            userMeta?.sub ||
            googleIdentity?.identity_data?.sub ||
            user?.id ||
            "",
        ) || null
      : null,
    provider: isGoogle ? "google" : user?.phone ? "phone" : "email",
  };
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto
    .randomBytes(48)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return { codeVerifier, codeChallenge };
}

export function createSupabaseAuthAdapter(
  fetchImpl: typeof fetch = fetch,
): SupabaseAuthAdapter {
  const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs = 8000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchImpl(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const getProviderStatus = async (): Promise<SupabaseProviderStatus> => {
    const cfg = getSupabaseConfig();
    const directGoogleConfigured = Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
    );
    if (!cfg) {
      return {
        supabaseConfigured: false,
        emailEnabled: false,
        googleEnabled: false,
        phoneEnabled: false,
        mailerAutoconfirm: false,
        directGoogleConfigured,
      };
    }
    try {
      const res = await fetchWithTimeout(
        `${cfg.url}/auth/v1/settings`,
        {
          method: "GET",
          headers: { apikey: cfg.anonKey },
        },
        4500,
      );
      if (!res.ok) {
        return {
          supabaseConfigured: true,
          emailEnabled: true,
          googleEnabled: false,
          phoneEnabled: false,
          mailerAutoconfirm: false,
          directGoogleConfigured,
        };
      }
      const json: any = await res.json();
      return {
        supabaseConfigured: true,
        emailEnabled: Boolean(json?.external?.email ?? true),
        googleEnabled: Boolean(json?.external?.google),
        phoneEnabled: Boolean(json?.external?.phone),
        mailerAutoconfirm: Boolean(json?.mailer_autoconfirm),
        directGoogleConfigured,
      };
    } catch {
      return {
        supabaseConfigured: true,
        emailEnabled: true,
        googleEnabled: false,
        phoneEnabled: false,
        mailerAutoconfirm: false,
        directGoogleConfigured,
      };
    }
  };

  return {
    isConfigured: () => Boolean(getSupabaseConfig()),
    getProviderStatus,

    sendPhoneOtp: async (phoneNumber: string) => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const res = await fetchWithTimeout(`${cfg.url}/auth/v1/otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({ phone: phoneNumber, create_user: true }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(res, "Supabase failed to send SMS OTP.");
      }
      const json: any = await res.json().catch(() => ({}));
      return { messageId: json?.message_id };
    },

    verifyPhoneOtp: async (phoneNumber: string, code: string) => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const res = await fetchWithTimeout(`${cfg.url}/auth/v1/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({ phone: phoneNumber, token: code, type: "sms" }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(
          res,
          "Invalid or expired OTP from mobile number.",
        );
      }
      const json: any = await res.json();
      const uid = json?.user?.id;
      const verifiedPhone = json?.user?.phone || phoneNumber;
      if (!uid) {
        throw new Error("Supabase did not return a confirmed user session.");
      }
      return { userId: String(uid), phone: String(verifiedPhone) };
    },

    sendEmailOtp: async (email, options = {}) => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const url = options.redirectTo
        ? `${cfg.url}/auth/v1/otp?redirect_to=${encodeURIComponent(options.redirectTo)}`
        : `${cfg.url}/auth/v1/otp`;
      const res = await fetchWithTimeout(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({
          email,
          create_user: options.createUser ?? true,
          data: options.data,
        }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(
          res,
          "Failed to dispatch verification email via Supabase.",
        );
      }
      const json: any = await res.json().catch(() => ({}));
      return { messageId: json?.message_id };
    },

    verifyEmailOtp: async (email, token, type = "email") => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const res = await fetchWithTimeout(`${cfg.url}/auth/v1/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({ email, token, type }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(
          res,
          "Invalid or expired email verification code.",
        );
      }
      const json: any = await res.json();
      if (!json?.user?.id) {
        throw new Error("Supabase did not confirm the verified email user.");
      }
      return mapSupabaseUser(json.user);
    },

    verifyTokenHash: async (tokenHash, type = "email") => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const res = await fetchWithTimeout(`${cfg.url}/auth/v1/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({ token_hash: tokenHash, type }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(res, "Verification link is invalid or expired.");
      }
      const json: any = await res.json();
      if (!json?.user?.id) {
        throw new Error("Supabase did not return verified user information.");
      }
      return mapSupabaseUser(json.user);
    },

    sendPasswordRecovery: async (email, redirectTo) => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const url = redirectTo
        ? `${cfg.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`
        : `${cfg.url}/auth/v1/recover`;
      const res = await fetchWithTimeout(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(res, "Could not send password recovery email.");
      }
    },

    buildGoogleAuthorizeUrl: async ({ redirectTo, codeChallenge }) => {
      const status = await getProviderStatus();
      const cfg = getSupabaseConfig();
      if (cfg && status.googleEnabled) {
        const qs = new URLSearchParams({
          provider: "google",
          redirect_to: redirectTo,
          code_challenge: codeChallenge,
          code_challenge_method: "s256",
          scopes: "openid email profile",
        });
        return {
          url: `${cfg.url}/auth/v1/authorize?${qs.toString()}`,
          provider: "supabase",
        };
      }

      const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
      const googleSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
      if (googleClientId && googleSecret) {
        const qs = new URLSearchParams({
          client_id: googleClientId,
          redirect_uri: redirectTo,
          response_type: "code",
          scope: "openid email profile",
          access_type: "offline",
          prompt: "select_account",
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
        });
        return {
          url: `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`,
          provider: "google",
        };
      }

      throw new Error(
        "GOOGLE_PROVIDER_UNCONFIGURED: Enable Google in Supabase Dashboard → Authentication → Providers → Google (or configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in apps/api/.env.local).",
      );
    },

    exchangeSupabasePkceCode: async (authCode, codeVerifier) => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const res = await fetchWithTimeout(`${cfg.url}/auth/v1/token?grant_type=pkce`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        body: JSON.stringify({
          auth_code: authCode,
          code_verifier: codeVerifier,
        }),
      });
      if (!res.ok) {
        throw await buildSupabaseError(res, "Google OAuth code exchange failed.");
      }
      const json: any = await res.json();
      if (!json?.user?.id) {
        throw new Error("Supabase did not return a valid Google user profile.");
      }
      return mapSupabaseUser(json.user);
    },

    getUserByAccessToken: async (accessToken) => {
      const cfg = getSupabaseConfig();
      if (!cfg) throw new Error("Supabase URL or Anon Key is not configured.");
      const res = await fetchWithTimeout(`${cfg.url}/auth/v1/user`, {
        method: "GET",
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!res.ok) {
        throw await buildSupabaseError(res, "Invalid or expired OAuth access token.");
      }
      const user: any = await res.json();
      if (!user?.id) {
        throw new Error("Verified user profile missing from Supabase response.");
      }
      return mapSupabaseUser(user);
    },
  };
}
