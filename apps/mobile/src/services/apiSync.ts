import {
  AdherenceChoice,
  AuthSession,
  BackupReceipt,
  ConnectedAccount,
  EmailCategory,
  EmailMessage,
  NotificationCategory,
  NotificationItem,
  PriorityTier,
  SyncQueueItem,
} from "@routine/shared";
import { resilientFetch, resolveSecureApiUrl } from "./network";

const apiBase = () => resolveSecureApiUrl();

export interface InboxResponse {
  messages: EmailMessage[];
  categories: EmailCategory[];
  account: ConnectedAccount | null;
}

async function parseErrorPayload(
  res: Response,
  fallback: string,
): Promise<{ message: string; code?: string; email?: string; retryAfterSec?: number }> {
  try {
    const json: any = await res.json();
    return {
      message: typeof json?.error === "string" && json.error ? json.error : fallback,
      code: typeof json?.code === "string" ? json.code : undefined,
      email: typeof json?.email === "string" ? json.email : undefined,
      retryAfterSec: typeof json?.retryAfterSec === "number" ? json.retryAfterSec : undefined,
    };
  } catch {
    return { message: fallback };
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  return (await parseErrorPayload(res, fallback)).message;
}

export class ApiAuthError extends Error {
  code?: string;
  email?: string;
  retryAfterSec?: number;
  status: number;
  constructor(
    message: string,
    status: number,
    extra: { code?: string; email?: string; retryAfterSec?: number } = {},
  ) {
    super(message);
    this.status = status;
    this.code = extra.code;
    this.email = extra.email;
    this.retryAfterSec = extra.retryAfterSec;
  }
}

function authHeaders(accessToken?: string | null, hasJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (hasJson) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

export interface RegisterPendingResponse {
  pendingVerification: boolean;
  requiresVerification: boolean;
  email: string;
  cooldownSeconds: number;
  expiresInSec: number;
  deliveredVia: "resend" | "supabase" | "test";
}

export interface AuthProvidersStatus {
  supabaseConfigured: boolean;
  emailEnabled: boolean;
  googleEnabled: boolean;
  phoneEnabled: boolean;
  googleReady: boolean;
  emailReady: boolean;
}

export async function authNameSessionApi(input: {
  name: string;
  deviceInfo?: string;
}): Promise<AuthSession & { isReturning?: boolean }> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/name-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 6500,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Could not create your private workspace");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authProvidersApi(): Promise<AuthProvidersStatus> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/providers`, {
    timeoutMs: 4500,
  });
  if (!res.ok) throw new Error("Could not check authentication providers");
  return res.json();
}

export async function authRegisterApi(input: {
  email: string;
  password: string;
  name?: string;
  redirectTo?: string;
}): Promise<RegisterPendingResponse> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Registration failed");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authVerifyEmailOtpApi(input: {
  email: string;
  code: string;
  deviceInfo?: string;
}): Promise<AuthSession> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/email/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 6500,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Email verification failed");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authVerifyEmailTokenApi(input: {
  email?: string;
  token?: string;
  tokenHash?: string;
  accessToken?: string;
  type?: "email" | "signup" | "magiclink" | "recovery";
  deviceInfo?: string;
}): Promise<AuthSession> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/email/verify-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 6500,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Email verification link failed");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authResendVerificationApi(input: {
  email: string;
  redirectTo?: string;
}): Promise<{ resent?: boolean; alreadyVerified?: boolean; cooldownSeconds?: number; message?: string; deliveredVia?: string }> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/email/resend`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Could not resend verification email");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authLoginApi(input: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 6500,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Sign-in failed");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authGoogleStartApi(
  redirectTo: string,
): Promise<{ url: string; state: string; provider: "supabase" | "google" }> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/google/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ redirectTo }),
    timeoutMs: 6500,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Could not start Google Sign-In");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authGoogleCallbackApi(input: {
  code?: string;
  state?: string;
  accessToken?: string;
  idToken?: string;
  redirectTo?: string;
  deviceInfo?: string;
}): Promise<AuthSession & { isNewUser?: boolean }> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/google/callback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (!res.ok) {
    const err = await parseErrorPayload(res, "Google authentication failed");
    throw new ApiAuthError(err.message, res.status, err);
  }
  return res.json();
}

export async function authRefreshApi(refreshToken: string): Promise<AuthSession> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
    timeoutMs: 5500,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Session refresh failed"));
  return res.json();
}

export async function authLogoutApi(accessToken: string): Promise<void> {
  await resilientFetch(`${apiBase()}/v1/auth/logout`, {
    method: "POST",
    headers: authHeaders(accessToken),
    timeoutMs: 4000,
  });
}

export async function authResetRequestApi(
  email: string,
  redirectTo?: string,
): Promise<{
  requested: boolean;
  managedByProvider?: "google";
  message?: string;
  devResetCode?: string;
}> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/reset-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, redirectTo }),
    timeoutMs: 6500,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Password reset request failed"));
  return res.json();
}

export async function authResetConfirmApi(input: {
  email: string;
  code?: string;
  accessToken?: string;
  newPassword: string;
}): Promise<{ reset: boolean }> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/reset-confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 6500,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Password reset failed"));
  return res.json();
}

export async function authOtpRequestApi(input: {
  phoneNumber: string;
  name?: string;
}): Promise<{
  requested: boolean;
  phoneNumber: string;
  expiresInSec: number;
  deliveredVia: "supabase" | "twilio";
}> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/otp-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Could not send OTP to mobile number"));
  return res.json();
}

export async function authOtpVerifyApi(input: {
  phoneNumber: string;
  code: string;
  name?: string;
  deviceInfo?: string;
}): Promise<AuthSession> {
  const res = await resilientFetch(`${apiBase()}/v1/auth/otp-verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs: 6500,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "OTP verification failed"));
  return res.json();
}

export async function notifyUserMobileApi(
  userId: string,
  accessToken: string,
  payload: {
    phoneNumber?: string;
    title: string;
    message: string;
    context?: "focus" | "address" | "caregiver";
    addressLabel?: string;
  },
): Promise<{
  ok: boolean;
  smsId: string;
  phoneNumber: string;
  message: string;
  deliveredVia: string;
  smsDelivered: boolean;
}> {
  const res = await resilientFetch(
    `${apiBase()}/v1/messages/${encodeURIComponent(userId)}/notify-mobile`,
    {
      method: "POST",
      headers: authHeaders(accessToken, true),
      body: JSON.stringify(payload),
      timeoutMs: 6000,
    },
  );
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Mobile notification failed"));
  return res.json();
}

export async function fetchInbox(userId: string, accessToken?: string): Promise<InboxResponse> {
  const res = await resilientFetch(`${apiBase()}/v1/inbox/${encodeURIComponent(userId)}`, {
    headers: authHeaders(accessToken),
    timeoutMs: 4500,
    retries: 2,
  });
  if (!res.ok) throw new Error(`Failed to fetch inbox: ${res.statusText}`);
  return res.json();
}

export async function triggerInboxSync(
  userId: string,
  accessToken?: string,
): Promise<{ synced: number }> {
  const res = await resilientFetch(
    `${apiBase()}/v1/inbox/${encodeURIComponent(userId)}/sync`,
    {
      method: "POST",
      headers: authHeaders(accessToken),
      timeoutMs: 4500,
      retries: 1,
    },
  );
  if (!res.ok) throw new Error(`Failed to sync mail: ${res.statusText}`);
  return res.json();
}

export async function renameCategoryApi(
  userId: string,
  categoryId: string,
  name: string,
  accessToken?: string,
) {
  const res = await resilientFetch(
    `${apiBase()}/v1/inbox/${encodeURIComponent(userId)}/categories/${encodeURIComponent(
      categoryId,
    )}/rename`,
    {
      method: "POST",
      headers: authHeaders(accessToken, true),
      body: JSON.stringify({ name }),
      timeoutMs: 4000,
      retries: 1,
    },
  );
  if (!res.ok) throw new Error(`Failed to rename category: ${res.statusText}`);
  return res.json();
}

export async function respondReminderApi(
  id: string,
  choice: AdherenceChoice,
  reason?: string,
  accessToken?: string,
) {
  const res = await resilientFetch(
    `${apiBase()}/v1/reminders/${encodeURIComponent(id)}/respond`,
    {
      method: "POST",
      headers: authHeaders(accessToken, true),
      body: JSON.stringify({ choice, reason }),
      timeoutMs: 4000,
      retries: 1,
    },
  );
  if (!res.ok) throw new Error(`Failed to record reminder adherence: ${res.statusText}`);
  return res.json();
}

export async function deleteRemoteAccountApi(
  userId: string,
  accountId?: string,
  accessToken?: string,
) {
  const path = accountId
    ? `/v1/accounts/${encodeURIComponent(userId)}/${encodeURIComponent(accountId)}`
    : `/v1/accounts/${encodeURIComponent(userId)}`;
  const res = await resilientFetch(`${apiBase()}${path}`, {
    method: "DELETE",
    headers: authHeaders(accessToken),
    timeoutMs: 4500,
  });
  if (!res.ok) throw new Error(`Failed to wipe remote account: ${res.statusText}`);
  return res.json();
}

export async function registerPushDeviceApi(
  userId: string,
  platform: "ios" | "android" | "web",
  pushToken: string,
  accessToken?: string,
) {
  const res = await resilientFetch(
    `${apiBase()}/v1/devices/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers: authHeaders(accessToken, true),
      body: JSON.stringify({ platform, pushToken }),
      timeoutMs: 4000,
    },
  );
  if (!res.ok) throw new Error(`Failed to register device: ${res.statusText}`);
  return res.json();
}

export async function pushSyncBatchApi(
  userId: string,
  accessToken: string,
  items: Array<{
    id: string;
    entityType: "reminder" | "habit" | "note" | "session" | "contact" | "alert";
    clientId: string;
    payload: Record<string, any>;
    clientUpdatedAt: string;
    deleted?: boolean;
  }>,
): Promise<{ processedIds: string[]; conflictsResolved: string[]; syncedAt: string }> {
  const res = await resilientFetch(`${apiBase()}/v1/sync/${encodeURIComponent(userId)}/push`, {
    method: "POST",
    headers: authHeaders(accessToken, true),
    body: JSON.stringify({ items }),
    timeoutMs: 6500,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Sync push failed"));
  return res.json();
}

export async function uploadCloudBackupApi(
  userId: string,
  accessToken: string,
  bundleJson: string,
): Promise<BackupReceipt & { ok: boolean }> {
  const res = await resilientFetch(`${apiBase()}/v1/backups/${encodeURIComponent(userId)}`, {
    method: "POST",
    headers: authHeaders(accessToken, true),
    body: JSON.stringify({ bundleJson }),
    timeoutMs: 8000,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Cloud backup rejected"));
  return res.json();
}

export async function fetchLatestCloudBackupApi(
  userId: string,
  accessToken: string,
): Promise<{ id: string; checksum: string; sizeBytes: number; bundleJson: string; createdAt: string }> {
  const res = await resilientFetch(
    `${apiBase()}/v1/backups/${encodeURIComponent(userId)}/latest`,
    {
      headers: authHeaders(accessToken),
      timeoutMs: 6000,
      retries: 1,
    },
  );
  if (!res.ok) throw new Error(await parseErrorMessage(res, "No cloud backup found"));
  return res.json();
}

export async function fetchNotificationsApi(
  userId: string,
  accessToken: string,
): Promise<{ items: NotificationItem[] }> {
  const res = await resilientFetch(`${apiBase()}/v1/notifications/${encodeURIComponent(userId)}`, {
    headers: authHeaders(accessToken),
    timeoutMs: 5000,
    retries: 1,
  });
  if (!res.ok) throw new Error("Failed to load notifications");
  return res.json();
}

export async function markNotificationReadApi(
  userId: string,
  notifId: string,
  accessToken: string,
) {
  await resilientFetch(
    `${apiBase()}/v1/notifications/${encodeURIComponent(userId)}/${encodeURIComponent(notifId)}/read`,
    {
      method: "POST",
      headers: authHeaders(accessToken),
      timeoutMs: 4000,
    },
  );
}

export async function markAllNotificationsReadApi(
  userId: string,
  accessToken: string,
) {
  await resilientFetch(
    `${apiBase()}/v1/notifications/${encodeURIComponent(userId)}/read-all`,
    {
      method: "POST",
      headers: authHeaders(accessToken),
      timeoutMs: 4000,
    },
  );
}

export async function sendNotificationApi(
  userId: string,
  accessToken: string,
  payload: {
    title: string;
    body: string;
    category: NotificationCategory;
    priority: PriorityTier;
    deepLink?: string;
  },
) {
  const res = await resilientFetch(
    `${apiBase()}/v1/notifications/${encodeURIComponent(userId)}/send`,
    {
      method: "POST",
      headers: authHeaders(accessToken, true),
      body: JSON.stringify(payload),
      timeoutMs: 5000,
    },
  );
  if (!res.ok) throw new Error("Failed to send notification");
  return res.json();
}

export async function flushSyncQueue(
  userId: string,
  queue: SyncQueueItem[],
  accessToken?: string,
): Promise<string[]> {
  if (!accessToken || queue.length === 0) return [];
  const entityMap: Record<
    string,
    "reminder" | "habit" | "note" | "session" | "contact" | "alert"
  > = {
    "alert.resolve": "alert",
    "habit.log": "habit",
    "note.add": "note",
    "session.complete": "session",
    "category.rename": "reminder",
    "caregiver.sos": "alert",
  };

  const batchItems: Array<{
    id: string;
    entityType: "reminder" | "habit" | "note" | "session" | "contact" | "alert";
    clientId: string;
    payload: Record<string, any>;
    clientUpdatedAt: string;
  }> = [];

  for (const item of queue) {
    batchItems.push({
      id: item.id,
      entityType: entityMap[item.type] ?? "habit",
      clientId: item.payload?.id || item.payload?.eventId || item.id,
      payload: { type: item.type, ...item.payload },
      clientUpdatedAt: item.createdAt || new Date().toISOString(),
    });
  }

  try {
    const pushRes = await pushSyncBatchApi(userId, accessToken, batchItems);
    return pushRes.processedIds;
  } catch {
    // Also attempt legacy fine-grained actions individually if needed, preserving buffer on failure
    const processedIds: string[] = [];
    for (const item of queue) {
      try {
        if (item.type === "alert.resolve") {
          await respondReminderApi(
            item.payload.eventId,
            item.payload.choice,
            item.payload.reason,
            accessToken,
          );
          processedIds.push(item.id);
        } else if (item.type === "category.rename") {
          await renameCategoryApi(userId, item.payload.catId, item.payload.name, accessToken);
          processedIds.push(item.id);
        }
      } catch {
        break;
      }
    }
    return processedIds;
  }
}
