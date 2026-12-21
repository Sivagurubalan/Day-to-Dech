import { Platform } from "react-native";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  AdherenceChoice,
  AdherenceEvent,
  AuthSession,
  BackdropScene,
  BackupReceipt,
  buildInsightDataset,
  CompanionMessage,
  ConnectedAccount,
  Contact,
  EmailCategory,
  EmailMessage,
  EmailVaultConfig,
  HabitLog,
  LocalNewsItem,
  Note,
  NotificationCategory,
  NotificationItem,
  NotificationPrefs,
  PriorityTier,
  QuietHours,
  Reminder,
  SyncQueueItem,
  TaskCategory,
  ThemeMode,
  UnsavedDrafts,
  UserLocation,
  WorkSession,
} from "@routine/shared";
import {
  ApiAuthError,
  authGoogleCallbackApi,
  authGoogleStartApi,
  authLoginApi,
  authLogoutApi,
  authNameSessionApi,
  authOtpRequestApi,
  authOtpVerifyApi,
  authRefreshApi,
  authRegisterApi,
  authResendVerificationApi,
  authResetConfirmApi,
  authResetRequestApi,
  authVerifyEmailOtpApi,
  authVerifyEmailTokenApi,
  deleteRemoteAccountApi,
  fetchLatestCloudBackupApi,
  fetchNotificationsApi,
  flushSyncQueue,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  notifyUserMobileApi,
  registerPushDeviceApi,
  triggerInboxSync,
  uploadCloudBackupApi,
} from "../services/apiSync";
import { askYourCompanion } from "../services/companionAi";
import { verifyBiometricIdentity } from "../services/capacitorBridge";
import { fetchLocalAndDistrictNews, requestGpsAndAddress } from "../services/locationNews";
import { resilientStateStorage } from "../services/nativeStorage";
import { setSyncInProgress } from "../services/network";
import { sendLocalNotification } from "../services/notifications";

function id(prefix: string) {
  return `${prefix}_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Deterministic salted 64-bit hash for Email Vault PINs so plaintext PINs
 * are never written to AsyncStorage / localStorage.
 */
export function hashVaultPin(pin: string): string {
  const input = `dtd_vault_salt_v1::${pin.trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `dtd_v1_${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

const DEFAULT_VAULT_PIN_HASH = hashVaultPin("2468");

function verifyVaultPin(vault: EmailVaultConfig, candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  if (vault.pinHash) {
    return hashVaultPin(trimmed) === vault.pinHash;
  }
  return trimmed === (vault.pin ?? "2468");
}

const EMPTY_DRAFTS: UnsavedDrafts = {
  morningPromptOne: "",
  morningPromptTwo: "",
  habitNoteBody: "",
  companionInput: "",
};

export function classifyEmailInput(
  sender: string,
  subject: string,
  snippet: string,
  categories: EmailCategory[],
): {
  categoryId: string;
  confidence: number;
  needsReview: boolean;
  isImportant: boolean;
  importanceReason?: string;
} {
  const text = `${sender} ${subject} ${snippet}`.toLowerCase();
  const findCat = (stableKey: string) =>
    categories.find((c) => !c.mergedIntoId && c.stableKey === stableKey)?.id;

  const isImportantPattern =
    /(urgent|due|invoice|bill|payment|prescription|dosage|lab|security|verify|sign-in|deadline|tomorrow|architecture|critical|flight|appointment)/.test(
      text,
    );

  if (/(security|password|sign-in|2fa|verification|alert|unauthorized)/.test(text)) {
    return {
      categoryId: findCat("security_alerts") ?? findCat("client_threads") ?? "cat-security",
      confidence: 0.95,
      needsReview: false,
      isImportant: true,
      importanceReason: "Account security alert",
    };
  }

  if (/(doctor|clinic|lab|medication|dosage|prescription|appointment|health|patient)/.test(text)) {
    return {
      categoryId: findCat("health_care") ?? findCat("client_threads") ?? "cat-health",
      confidence: 0.94,
      needsReview: false,
      isImportant: true,
      importanceReason: "Health & medical update",
    };
  }

  if (/(bill|invoice|payment|statement|due|utility|electric|water|tax|receipt)/.test(text)) {
    return {
      categoryId: findCat("utility_bills") ?? "cat-bills",
      confidence: 0.96,
      needsReview: false,
      isImportant: true,
      importanceReason: "Payment or billing notice",
    };
  }

  if (/(client|review|meeting|deliverable|project|contract|proposal|re:|architecture)/.test(text)) {
    const suspicious = /(unverified|unknown|lottery|wire|claim prize)/.test(text);
    if (suspicious) {
      return {
        categoryId: findCat("needs_review") ?? "cat-review",
        confidence: 0.42,
        needsReview: true,
        isImportant: false,
      };
    }
    return {
      categoryId: findCat("client_threads") ?? "cat-clients",
      confidence: 0.91,
      needsReview: false,
      isImportant: isImportantPattern,
      importanceReason: isImportantPattern ? "Client action item" : undefined,
    };
  }

  if (/(digest|newsletter|weekly|subscribe|pulse|roundup|promo)/.test(text)) {
    return {
      categoryId: findCat("newsletters") ?? "cat-news",
      confidence: 0.93,
      needsReview: false,
      isImportant: false,
    };
  }

  return {
    categoryId: findCat("needs_review") ?? "cat-review",
    confidence: 0.54,
    needsReview: true,
    isImportant: isImportantPattern,
    importanceReason: isImportantPattern ? "Flagged for user review" : undefined,
  };
}

function buildDigest(emails: EmailMessage[], categories: EmailCategory[]): string {
  const active = categories.filter((c) => !c.mergedIntoId);
  const importantCount = emails.filter((e) => e.isImportant).length;
  const parts = active
    .map((c) => {
      const count = emails.filter((m) =>
        m.needsReview ? c.stableKey === "needs_review" : m.categoryId === c.id,
      ).length;
      return count > 0 ? `${count} ${c.name}` : null;
    })
    .filter(Boolean);
  return `${emails.length} emails (${importantCount} important) — ${parts.join(", ") || "All clear"}`;
}

function buildDefaultEmailCategories(userId = "user_local"): EmailCategory[] {
  return [
    { id: "cat-bills", userId, name: "Utility Bills", stableKey: "utility_bills" },
    { id: "cat-clients", userId, name: "Client Threads", stableKey: "client_threads" },
    { id: "cat-health", userId, name: "Health & Care", stableKey: "health_care" },
    { id: "cat-security", userId, name: "Security & Alerts", stableKey: "security_alerts" },
    { id: "cat-news", userId, name: "Newsletters", stableKey: "newsletters" },
    { id: "cat-review", userId, name: "Needs Review", stableKey: "needs_review" },
  ];
}

function buildCleanInitialState() {
  return {
    account: null as ConnectedAccount | null,
    emailCategories: buildDefaultEmailCategories(),
    emails: [] as EmailMessage[],
    reminders: [] as Reminder[],
    events: [] as AdherenceEvent[],
    habits: [] as HabitLog[],
    sessions: [] as WorkSession[],
    notes: [] as Note[],
    contacts: [] as Contact[],
    digest: null as string | null,
  };
}

const initialCleanState = buildCleanInitialState();

export interface PendingEmailVerification {
  email: string;
  name?: string;
  deliveredVia: string;
  nextResendAt: number;
}

export interface MobileAlertDispatchLog {
  id: string;
  phoneNumber: string;
  title: string;
  message: string;
  deliveredVia: string;
  at: string;
}

export interface PendingOtpChallenge {
  phoneNumber: string;
  deliveredVia: "supabase" | "twilio";
  expiresAt: number;
}

export interface AppState {
  reminders: Reminder[];
  events: AdherenceEvent[];
  habits: HabitLog[];
  notes: Note[];
  sessions: WorkSession[];
  activeSession: WorkSession | null;
  emails: EmailMessage[];
  emailCategories: EmailCategory[];
  account: ConnectedAccount | null;
  contacts: Contact[];
  quietHours: QuietHours;
  syncQueue: SyncQueueItem[];
  digest: string | null;
  emailVault: EmailVaultConfig;
  lastFocusCategory: TaskCategory;
  themeMode: ThemeMode;
  userLocation: UserLocation;
  localNews: LocalNewsItem[];
  userReferenceImageUri: string | null;
  companionMessages: CompanionMessage[];
  geminiApiKey: string;
  openaiApiKey: string;
  backdropScene: BackdropScene;
  lastSyncSuccessAt: string | null;
  drafts: UnsavedDrafts;
  authSession: AuthSession | null;
  appLockEnabled: boolean;
  appLocked: boolean;
  biometricLockEnabled: boolean;
  lastBackupReceipt: BackupReceipt | null;
  notifications: NotificationItem[];
  notificationPrefs: NotificationPrefs;
  fcmToken: string | null;
  mobileNumber: string;
  pendingOtp: PendingOtpChallenge | null;
  pendingEmailVerification: PendingEmailVerification | null;
  authRedirectBusy: boolean;
  authBannerMessage: { tone: "success" | "error"; text: string } | null;
  mobileAlertsLog: MobileAlertDispatchLog[];

  // Actions
  setThemeMode: (mode: ThemeMode) => void;
  setBackdropScene: (scene: BackdropScene) => void;
  setDraft: (partial: Partial<UnsavedDrafts>) => void;
  setMobileNumber: (phone: string) => void;
  requestMobileOtp: (
    phoneNumber: string,
    name?: string,
  ) => Promise<{
    ok: boolean;
    phoneNumber?: string;
    deliveredVia?: "supabase" | "twilio";
    message: string;
  }>;
  verifyMobileOtp: (
    phoneNumber: string,
    code: string,
    name?: string,
  ) => Promise<{ ok: boolean; message: string }>;
  notifyMobileNumber: (params: {
    title: string;
    message: string;
    context?: "focus" | "address" | "caregiver";
  }) => Promise<{ ok: boolean; phoneNumber?: string; deliveredVia?: string; message: string }>;
  clearPendingEmailVerification: () => void;
  clearAuthBanner: () => void;
  registerAccount: (
    email: string,
    password: string,
    name?: string,
  ) => Promise<{ ok: boolean; pendingVerification?: boolean; message: string }>;
  verifyEmailCode: (email: string, code: string) => Promise<{ ok: boolean; message: string }>;
  resendEmailVerification: (
    email: string,
  ) => Promise<{ ok: boolean; retryAfterSec?: number; message: string }>;
  startGoogleSignIn: () => Promise<{ ok: boolean; message?: string }>;
  handleOAuthRedirectUrl: (rawUrl: string) => Promise<{ handled: boolean; ok?: boolean; message?: string }>;
  loginWithName: (
    name: string,
    opts?: { deferEntry?: boolean; allowOfflineFallback?: boolean },
  ) => Promise<{
    ok: boolean;
    session?: AuthSession;
    isReturning?: boolean;
    offlineMode?: boolean;
    message: string;
  }>;
  commitNameSession: (session: AuthSession, openingFocus?: string) => void;
  loginAccount: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; requiresVerification?: boolean; managedByGoogle?: boolean; message: string }>;
  logoutAccount: () => Promise<void>;
  refreshAuthSession: () => Promise<boolean>;
  requestPasswordReset: (
    email: string,
  ) => Promise<{ ok: boolean; managedByProvider?: "google"; devResetCode?: string; message: string }>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<{ ok: boolean; message: string }>;
  setAppLockEnabled: (enabled: boolean) => void;
  setBiometricLockEnabled: (enabled: boolean) => void;
  unlockAppWithBiometric: () => Promise<{ ok: boolean; error?: string }>;
  unlockAppWithVaultPin: (pin: string) => boolean;
  lockApp: () => void;
  pushNotificationRecord: (item: {
    title: string;
    body: string;
    category: NotificationCategory;
    priority: PriorityTier;
    deepLink?: string | null;
  }) => void;
  markNotificationRead: (notifId: string) => void;
  markAllNotificationsRead: () => void;
  setNotificationPrefs: (partial: Partial<NotificationPrefs>) => void;
  syncNotificationsWithApi: () => Promise<void>;
  setFcmToken: (token: string | null) => Promise<void>;
  setGeminiApiKey: (key: string) => void;
  setOpenaiApiKey: (key: string) => void;
  askCompanion: (question: string) => Promise<CompanionMessage>;
  clearCompanionChat: () => void;
  dispatchCaregiverCheckin: (note?: string) => void;
  saveUserLocation: (loc: Partial<UserLocation>) => Promise<void>;
  detectGpsLocation: () => Promise<{ ok: boolean; message: string; location: UserLocation }>;
  refreshLocalNews: () => Promise<LocalNewsItem[]>;
  markNewsRead: (newsId: string) => void;
  saveNewsToJournal: (newsId: string) => void;
  setNewsCustomImage: (newsId: string, uri: string | null) => void;
  setUserReferenceImage: (uri: string | null) => void;
  resolveAlert: (eventId: string, choice: AdherenceChoice, reason?: string) => void;
  reopenAlert: (eventId: string) => void;
  quickLog: (category: TaskCategory) => HabitLog;
  undoHabitLog: (habitId: string) => void;
  addNote: (category: TaskCategory, body: string) => void;
  deleteNote: (noteId: string) => Note | null;
  restoreNote: (note: Note) => void;
  startSession: (category: TaskCategory) => void;
  stopSession: () => void;

  // Email & Vault Actions
  renameCategory: (catId: string, name: string) => void;
  mergeCategories: (fromId: string, intoId: string) => void;
  splitToReview: (messageId: string) => void;
  assignEmailCategory: (messageId: string, categoryId: string) => void;
  toggleEmailImportant: (messageId: string) => void;
  checkAndCategorizeEmails: () => Promise<{ checked: number; newCount: number; importantCount: number }>;
  addCustomEmailCheck: (sender: string, subject: string, snippet: string) => EmailMessage;
  disconnectMail: () => void;
  connectMailbox: (provider: "gmail" | "outlook", email: string) => void;
  unlockEmailVault: (pin: string) => boolean;
  lockEmailVault: () => void;
  setEmailVaultPin: (currentPin: string, newPin: string) => boolean;
  toggleEmailVaultEnabled: (enabled: boolean) => void;

  // System & Reminder Actions
  setQuietHours: (q: Partial<QuietHours>) => void;
  addContact: (c: Omit<Contact, "id">) => void;
  deleteContact: (id: string) => void;
  addReminder: (r: Omit<Reminder, "id">) => void;
  toggleReminder: (id: string) => void;
  fireReminderNow: (reminderId: string) => void;
  triggerEscalateEvent: (eventId: string) => void;
  clearLocalWorkspace: () => void;
  enqueue: (type: string, payload: any) => void;
  clearQueue: () => void;
  flushQueueWithApi: () => Promise<{ flushed: number; remaining: number }>;
  exportBundle: () => string;
  importBackupBundle: (jsonStr: string) => { ok: boolean; message: string };
  syncCloudBackup: () => Promise<{ ok: boolean; receipt?: BackupReceipt; message: string }>;
  restoreLatestCloudBackup: () => Promise<{ ok: boolean; message: string }>;
  deleteAccountAndWipe: () => Promise<{ ok: boolean; message: string }>;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      reminders: initialCleanState.reminders,
      events: initialCleanState.events,
      habits: initialCleanState.habits,
      notes: initialCleanState.notes,
      sessions: initialCleanState.sessions,
      activeSession: null,
      emails: initialCleanState.emails,
      emailCategories: initialCleanState.emailCategories,
      account: initialCleanState.account,
      contacts: initialCleanState.contacts,
      quietHours: {
        enabled: true,
        start: "22:00",
        end: "07:00",
        criticalBypass: true,
      },
      syncQueue: [],
      digest: initialCleanState.digest,
      emailVault: {
        enabled: true,
        locked: true,
        pinHash: DEFAULT_VAULT_PIN_HASH,
        pinLength: 4,
      },
      lastFocusCategory: "work",
      themeMode: "dark",
      lastSyncSuccessAt: null,
      drafts: { ...EMPTY_DRAFTS },
      authSession: null,
      appLockEnabled: false,
      appLocked: false,
      biometricLockEnabled: false,
      lastBackupReceipt: null,
      fcmToken: null,
      mobileNumber: "",
      pendingOtp: null,
      pendingEmailVerification: null,
      authRedirectBusy: false,
      authBannerMessage: null,
      mobileAlertsLog: [],
      notificationPrefs: {
        accountAlerts: true,
        securityAlerts: true,
        reminderAlerts: true,
        newsAlerts: true,
      },
      notifications: [],
      userLocation: {
        streetAddress: "",
        neighborhood: "",
        city: "",
        district: "",
        state: "",
        postalCode: "",
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        gpsEnabled: false,
        permissionStatus: "prompt",
        updatedAt: null,
      },
      localNews: [],
      userReferenceImageUri: null,
      companionMessages: [
        {
          id: "cmp_welcome",
          role: "assistant",
          text: "Hello! I am Your Companion inside Day-to-Dech — One Life, One Ecosystem. Ask me any doubt about your day, pending alerts, protected bills/emails, nearby news, or habits, and I will predict the clearest next step for you.",
          createdAt: new Date().toISOString(),
          engine: "companion-local",
          suggestedActionLabel: "Explore Services",
          suggestedRoute: "Services",
        },
      ],
      geminiApiKey: "",
      openaiApiKey: "",
      backdropScene: "hybrid",

      setThemeMode: (mode) => set({ themeMode: mode }),

      setBackdropScene: (scene) => set({ backdropScene: scene }),

      setDraft: (partial) =>
        set((s) => ({ drafts: { ...s.drafts, ...partial } })),

      setMobileNumber: (phone) => set({ mobileNumber: phone.trim() }),

      requestMobileOtp: async (phoneNumber, name) => {
        const digits = phoneNumber.replace(/\D/g, "");
        if (digits.length < 7 || digits.length > 15) {
          return {
            ok: false,
            message: "Enter a valid mobile number with country code (e.g. +91 98765 43210).",
          };
        }
        const normalized = phoneNumber.trim().startsWith("+") ? `+${digits}` : `+${digits}`;

        try {
          const res = await authOtpRequestApi({ phoneNumber: normalized, name });
          set({
            mobileNumber: res.phoneNumber,
            pendingOtp: {
              phoneNumber: res.phoneNumber,
              deliveredVia: res.deliveredVia,
              expiresAt: Date.now() + (res.expiresInSec || 300) * 1000,
            },
          });
          sendLocalNotification(
            "Day-to-Dech OTP Sent",
            `Verification OTP sent via ${res.deliveredVia === "supabase" ? "Supabase SMS" : "SMS"} to ${res.phoneNumber}.`,
          );
          return {
            ok: true,
            phoneNumber: res.phoneNumber,
            deliveredVia: res.deliveredVia,
            message: `OTP sent via ${res.deliveredVia === "supabase" ? "Supabase Auth" : "SMS"} to ${res.phoneNumber}. Enter the 6-digit code received on your phone.`,
          };
        } catch (err: any) {
          // Strict mobile verification: do NOT allow local/fake OTP bypass when server SMS fails
          set({ pendingOtp: null });
          return {
            ok: false,
            message:
              err?.message ||
              "Unable to reach the SMS verification server. Check your internet/API connection and SMS provider configuration.",
          };
        }
      },

      verifyMobileOtp: async (phoneNumber, code, name) => {
        const cleanCode = code.trim();
        if (!/^\d{6}$/.test(cleanCode)) {
          return { ok: false, message: "Enter the exact 6-digit OTP received on your mobile." };
        }
        const digits = phoneNumber.replace(/\D/g, "");
        if (digits.length < 7 || digits.length > 15) {
          return { ok: false, message: "Invalid mobile number." };
        }
        const normalized = `+${digits}`;

        try {
          const session = await authOtpVerifyApi({
            phoneNumber: normalized,
            code: cleanCode,
            name: name?.trim() || undefined,
            deviceInfo: "Day-to-Dech Mobile",
          });
          set({
            authSession: session,
            mobileNumber: session.user.phoneNumber || normalized,
            pendingOtp: null,
            lastSyncSuccessAt: new Date().toISOString(),
          });
          get().pushNotificationRecord({
            title: "Mobile Device Verified",
            body: `Confirmed SMS OTP sign-in for ${session.user.phoneNumber || normalized}.`,
            category: "security",
            priority: "important",
            deepLink: "daytodech://today",
          });
          return { ok: true, message: `Signed in with verified mobile ${normalized}.` };
        } catch (err: any) {
          // Strictly deny entry if OTP was not received/verified on backend
          return {
            ok: false,
            message: err?.message || "Incorrect or expired OTP. Login denied.",
          };
        }
      },

      notifyMobileNumber: async ({ title, message, context = "focus" }) => {
        const state = get();
        const phone = state.mobileNumber || state.authSession?.user?.phoneNumber || "";
        const loc = state.userLocation;
        const addressParts = [loc.streetAddress, loc.neighborhood, loc.city, loc.district]
          .map((p) => p?.trim())
          .filter(Boolean);
        const addressLabel = addressParts.join(", ");
        const fullBody = addressLabel ? `${message} · Address: ${addressLabel}` : message;

        sendLocalNotification(title, fullBody);
        get().pushNotificationRecord({
          title,
          body: phone ? `[To ${phone}] ${fullBody}` : fullBody,
          category: context === "caregiver" ? "security" : "reminder",
          priority: context === "caregiver" ? "critical" : "important",
          deepLink: "daytodech://alerts",
        });

        const logId = id("mob");
        const initialLog: MobileAlertDispatchLog = {
          id: logId,
          phoneNumber: phone || "device-notification",
          title,
          message: fullBody,
          deliveredVia: "device-local",
          at: new Date().toISOString(),
        };
        set((s) => ({
          mobileAlertsLog: [initialLog, ...s.mobileAlertsLog].slice(0, 30),
        }));

        let deliveredVia = "device-local";
        let session = state.authSession;
        if (session && session.accessToken && phone) {
          if (new Date(session.expiresAt).getTime() - Date.now() < 45_000) {
            const refreshed = await get().refreshAuthSession();
            session = refreshed ? get().authSession : null;
          }
          if (session && session.accessToken) {
            try {
              const res = await notifyUserMobileApi(session.user.id, session.accessToken, {
                phoneNumber: phone,
                title,
                message,
                context,
                addressLabel: addressLabel || undefined,
              });
              deliveredVia = res.deliveredVia;
              set((s) => ({
                mobileAlertsLog: s.mobileAlertsLog.map((item) =>
                  item.id === logId ? { ...item, deliveredVia } : item,
                ),
              }));
            } catch {
              deliveredVia = "device-local";
            }
          }
        }

        return {
          ok: true,
          phoneNumber: phone || undefined,
          deliveredVia,
          message: phone
            ? `Alert dispatched to ${phone} (${deliveredVia}).`
            : "Local notification recorded (add mobile number for SMS dispatch).",
        };
      },

      clearPendingEmailVerification: () => set({ pendingEmailVerification: null }),
      clearAuthBanner: () => set({ authBannerMessage: null }),

      registerAccount: async (email, password, name) => {
        try {
          const redirectTo =
            Platform.OS === "web" && typeof window !== "undefined"
              ? window.location.origin
              : "daytodech://auth/callback";
          const res = await authRegisterApi({ email, password, name, redirectTo });
          const cleanEmail = res.email || email.trim().toLowerCase();
          set({
            pendingEmailVerification: {
              email: cleanEmail,
              name: name?.trim() || undefined,
              deliveredVia: res.deliveredVia || "email",
              nextResendAt: Date.now() + (res.cooldownSeconds || 60) * 1000,
            },
          });
          return {
            ok: true,
            pendingVerification: true,
            message: `Verification email sent to ${cleanEmail}. Verify your email before signing in.`,
          };
        } catch (err: any) {
          if (err instanceof ApiAuthError && err.code === "VERIFICATION_COOLDOWN") {
            const cleanEmail = email.trim().toLowerCase();
            set({
              pendingEmailVerification: {
                email: cleanEmail,
                name: name?.trim() || undefined,
                deliveredVia: "email",
                nextResendAt: Date.now() + (err.retryAfterSec || 60) * 1000,
              },
            });
          }
          return { ok: false, message: err?.message || "Could not register account." };
        }
      },

      verifyEmailCode: async (email, code) => {
        const cleanCode = code.trim();
        if (!/^\d{6}$/.test(cleanCode)) {
          return { ok: false, message: "Enter the exact 6-digit verification code sent to your email." };
        }
        try {
          const session = await authVerifyEmailOtpApi({
            email: email.trim().toLowerCase(),
            code: cleanCode,
            deviceInfo: Platform.OS === "web" ? "Day-to-Dech Web" : "Day-to-Dech Android",
          });
          set({
            authSession: session,
            pendingEmailVerification: null,
            authBannerMessage: {
              tone: "success",
              text: `Email verified! Welcome ${session.user.email}.`,
            },
            lastSyncSuccessAt: new Date().toISOString(),
          });
          get().pushNotificationRecord({
            title: "Email Verified",
            body: `Your email (${session.user.email}) is confirmed and your account is active.`,
            category: "security",
            priority: "important",
            deepLink: "daytodech://settings",
          });
          return { ok: true, message: `Email verified! Signed in as ${session.user.email}.` };
        } catch (err: any) {
          return { ok: false, message: err?.message || "Invalid or expired verification code." };
        }
      },

      resendEmailVerification: async (email) => {
        const cleanEmail = email.trim().toLowerCase();
        try {
          const redirectTo =
            Platform.OS === "web" && typeof window !== "undefined"
              ? window.location.origin
              : "daytodech://auth/callback";
          const res = await authResendVerificationApi({ email: cleanEmail, redirectTo });
          if (res.alreadyVerified) {
            set({ pendingEmailVerification: null });
            return {
              ok: true,
              message: res.message || "Email is already verified. You can sign in now.",
            };
          }
          set({
            pendingEmailVerification: {
              email: cleanEmail,
              deliveredVia: res.deliveredVia || "email",
              nextResendAt: Date.now() + (res.cooldownSeconds || 60) * 1000,
            },
          });
          return {
            ok: true,
            message: `Fresh verification email sent to ${cleanEmail}. Check inbox or spam folder.`,
          };
        } catch (err: any) {
          const retryAfterSec =
            err instanceof ApiAuthError ? err.retryAfterSec : undefined;
          if (retryAfterSec) {
            set((s) => ({
              pendingEmailVerification: s.pendingEmailVerification
                ? { ...s.pendingEmailVerification, nextResendAt: Date.now() + retryAfterSec * 1000 }
                : null,
            }));
          }
          return {
            ok: false,
            retryAfterSec,
            message: err?.message || "Could not resend verification email.",
          };
        }
      },

      loginWithName: async (rawName, opts) => {
        const cleanName = rawName.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
        if (!cleanName) {
          return { ok: false, message: "Please enter your name to continue." };
        }
        try {
          const res = await authNameSessionApi({
            name: cleanName,
            deviceInfo: Platform.OS === "web" ? "Day-to-Dech Web" : "Day-to-Dech Android",
          });
          const { isReturning, ...session } = res;
          if (!opts?.deferEntry) {
            get().commitNameSession(session);
          }
          return {
            ok: true,
            session,
            isReturning: Boolean(isReturning),
            message: isReturning
              ? `Welcome back, ${cleanName}!`
              : `Private space saved for ${cleanName}.`,
          };
        } catch (err: any) {
          const isValidationErr = err instanceof ApiAuthError && err.status >= 400 && err.status < 500;
          if (opts?.allowOfflineFallback && !isValidationErr) {
            const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "user";
            const nowIso = new Date().toISOString();
            const offlineSession: AuthSession = {
              user: {
                id: `local_${slug}`,
                name: cleanName,
                authProvider: "name",
                emailVerified: true,
                createdAt: nowIso,
                lastLoginAt: nowIso,
                role: "user",
              },
              accessToken: "",
              refreshToken: "",
              expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            };
            if (!opts?.deferEntry) {
              get().commitNameSession(offlineSession);
            }
            return {
              ok: true,
              session: offlineSession,
              offlineMode: true,
              message: `Opened private offline vault for ${cleanName}. Connect a server anytime in Settings.`,
            };
          }
          return {
            ok: false,
            message: err?.message || "Could not save your profile to the database.",
          };
        }
      },

      commitNameSession: (session, openingFocus) => {
        const displayName = session.user.name?.trim() || "Friend";
        set((s) => ({
          authSession: session,
          pendingEmailVerification: null,
          pendingOtp: null,
          lastSyncSuccessAt: new Date().toISOString(),
          notes:
            openingFocus && openingFocus.trim()
              ? [
                  {
                    id: id("note"),
                    category: "focus",
                    body: openingFocus.trim(),
                    at: new Date().toISOString(),
                  },
                  ...s.notes,
                ]
              : s.notes,
        }));
        get().pushNotificationRecord({
          title: `Welcome, ${displayName}`,
          body: "Your profile and data are locked inside Day-to-Dech's encrypted database.",
          category: "security",
          priority: "important",
          deepLink: "daytodech://today",
        });
      },

      startGoogleSignIn: async () => {
        try {
          const redirectTo =
            Platform.OS === "web" && typeof window !== "undefined"
              ? window.location.origin
              : "daytodech://auth/callback";
          const res = await authGoogleStartApi(redirectTo);

          if (typeof window !== "undefined" && window.sessionStorage) {
            try {
              window.sessionStorage.setItem("day_to_dech_oauth_state", res.state);
              window.sessionStorage.setItem("day_to_dech_oauth_redirect", redirectTo);
            } catch {
              // ignore storage restriction
            }
          }

          if (Platform.OS === "web" && typeof window !== "undefined") {
            window.location.assign(res.url);
            return { ok: true };
          }

          const { Linking } = await import("react-native");
          await Linking.openURL(res.url);
          return { ok: true };
        } catch (err: any) {
          return {
            ok: false,
            message: err?.message || "Unable to start Google Sign-In.",
          };
        }
      },

      handleOAuthRedirectUrl: async (rawUrl) => {
        try {
          const parsed = new URL(rawUrl);
          const searchParams = parsed.searchParams;
          const hashStr = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash;
          const hashParams = new URLSearchParams(hashStr);

          const oauthErr =
            searchParams.get("error_description") ||
            hashParams.get("error_description") ||
            searchParams.get("error") ||
            hashParams.get("error");
          if (oauthErr) {
            const cleanErr = decodeURIComponent(oauthErr.replace(/\+/g, " "));
            set({
              authRedirectBusy: false,
              authBannerMessage: {
                tone: "error",
                text: cleanErr.toLowerCase().includes("access_denied")
                  ? "Google Sign-In was cancelled before completion."
                  : `Authentication cancelled or failed: ${cleanErr}`,
              },
            });
            return { handled: true, ok: false, message: cleanErr };
          }

          const verifyToken = searchParams.get("verify_token");
          const verifyEmail = searchParams.get("email");
          const tokenHash = searchParams.get("token_hash") || hashParams.get("token_hash");
          const flowType = (searchParams.get("type") || hashParams.get("type") || "") as any;
          const code = searchParams.get("code");
          const urlState = searchParams.get("state");
          const accessToken = hashParams.get("access_token") || searchParams.get("access_token");

          if (!verifyToken && !tokenHash && !code && !accessToken) {
            return { handled: false };
          }

          set({ authRedirectBusy: true, authBannerMessage: null });

          if (verifyToken && verifyEmail) {
            const session = await authVerifyEmailTokenApi({
              email: verifyEmail,
              token: verifyToken,
              deviceInfo: Platform.OS === "web" ? "Day-to-Dech Web" : "Day-to-Dech Android",
            });
            set({
              authSession: session,
              pendingEmailVerification: null,
              authRedirectBusy: false,
              authBannerMessage: {
                tone: "success",
                text: `Email verified cleanly for ${session.user.email}.`,
              },
              lastSyncSuccessAt: new Date().toISOString(),
            });
            return { handled: true, ok: true };
          }

          if (tokenHash || flowType === "signup" || flowType === "email" || flowType === "magiclink") {
            const session = await authVerifyEmailTokenApi({
              tokenHash: tokenHash || undefined,
              accessToken: accessToken || undefined,
              type: flowType || "email",
              deviceInfo: Platform.OS === "web" ? "Day-to-Dech Web" : "Day-to-Dech Android",
            });
            set({
              authSession: session,
              pendingEmailVerification: null,
              authRedirectBusy: false,
              authBannerMessage: {
                tone: "success",
                text: `Email confirmed! Signed in as ${session.user.email}.`,
              },
              lastSyncSuccessAt: new Date().toISOString(),
            });
            return { handled: true, ok: true };
          }

          let savedState = urlState || undefined;
          let savedRedirect: string | undefined;
          if (typeof window !== "undefined" && window.sessionStorage) {
            try {
              if (!savedState) {
                savedState = window.sessionStorage.getItem("day_to_dech_oauth_state") || undefined;
              }
              savedRedirect =
                window.sessionStorage.getItem("day_to_dech_oauth_redirect") || undefined;
              window.sessionStorage.removeItem("day_to_dech_oauth_state");
              window.sessionStorage.removeItem("day_to_dech_oauth_redirect");
            } catch {
              // ignore
            }
          }

          const session = await authGoogleCallbackApi({
            code: code || undefined,
            state: savedState,
            accessToken: accessToken || undefined,
            redirectTo: savedRedirect,
            deviceInfo: Platform.OS === "web" ? "Day-to-Dech Web" : "Day-to-Dech Android",
          });

          set({
            authSession: session,
            pendingEmailVerification: null,
            authRedirectBusy: false,
            authBannerMessage: {
              tone: "success",
              text: session.isNewUser
                ? `Google account verified & created (${session.user.email}).`
                : `Welcome back via Google (${session.user.email}).`,
            },
            lastSyncSuccessAt: new Date().toISOString(),
          });
          return { handled: true, ok: true };
        } catch (err: any) {
          set({
            authRedirectBusy: false,
            authBannerMessage: {
              tone: "error",
              text: err?.message || "Could not complete authentication redirect.",
            },
          });
          return { handled: true, ok: false, message: err?.message };
        }
      },

      loginAccount: async (email, password) => {
        try {
          const session = await authLoginApi({ email, password });
          set({
            authSession: session,
            pendingEmailVerification: null,
            authBannerMessage: null,
            lastSyncSuccessAt: new Date().toISOString(),
          });
          get().pushNotificationRecord({
            title: "Account Signed In",
            body: `Authenticated session started for ${session.user.email}.`,
            category: "security",
            priority: "important",
            deepLink: "daytodech://settings",
          });
          return { ok: true, message: `Signed in as ${session.user.email}` };
        } catch (err: any) {
          if (err instanceof ApiAuthError && err.code === "EMAIL_NOT_VERIFIED") {
            const cleanEmail = err.email || email.trim().toLowerCase();
            set({
              pendingEmailVerification: {
                email: cleanEmail,
                deliveredVia: "email",
                nextResendAt: 0,
              },
            });
            return {
              ok: false,
              requiresVerification: true,
              message: err.message,
            };
          }
          if (err instanceof ApiAuthError && err.code === "GOOGLE_MANAGED_ACCOUNT") {
            return {
              ok: false,
              managedByGoogle: true,
              message: err.message,
            };
          }
          return { ok: false, message: err?.message || "Invalid credentials or offline." };
        }
      },

      logoutAccount: async () => {
        const token = get().authSession?.accessToken;
        if (token) {
          await authLogoutApi(token).catch(() => {});
        }
        set((s) => ({
          authSession: null,
          appLocked: s.appLockEnabled,
          emailVault: { ...s.emailVault, locked: s.emailVault.enabled },
        }));
      },

      refreshAuthSession: async () => {
        const cur = get().authSession;
        if (!cur?.refreshToken) return false;
        try {
          const nextSession = await authRefreshApi(cur.refreshToken);
          set({ authSession: nextSession });
          return true;
        } catch {
          // Session expired/revoked on server: require re-login
          set({ authSession: null });
          return false;
        }
      },

      requestPasswordReset: async (email) => {
        try {
          const redirectTo =
            Platform.OS === "web" && typeof window !== "undefined"
              ? window.location.origin
              : "daytodech://auth/callback";
          const res = await authResetRequestApi(email, redirectTo);
          if (res.managedByProvider === "google") {
            return {
              ok: false,
              managedByProvider: "google",
              message:
                res.message ||
                "This account uses Google Sign-In. Click Continue with Google instead of resetting a password.",
            };
          }
          return {
            ok: true,
            devResetCode: res.devResetCode,
            message: res.devResetCode
              ? `Reset code issued (dev preview): ${res.devResetCode}`
              : "If this email is registered, a password reset code/link has been sent.",
          };
        } catch (err: any) {
          return { ok: false, message: err?.message || "Reset request failed." };
        }
      },

      confirmPasswordReset: async (email, code, newPassword) => {
        try {
          await authResetConfirmApi({ email, code, newPassword });
          set({ authSession: null });
          return {
            ok: true,
            message: "Password updated cleanly. Please sign in with your new password.",
          };
        } catch (err: any) {
          return { ok: false, message: err?.message || "Recovery verification failed." };
        }
      },

      setAppLockEnabled: (enabled) =>
        set({
          appLockEnabled: enabled,
          appLocked: false,
        }),

      setBiometricLockEnabled: (enabled) => set({ biometricLockEnabled: enabled }),

      unlockAppWithBiometric: async () => {
        const res = await verifyBiometricIdentity("Unlock Day-to-Dech Ecosystem");
        if (res.ok) {
          set({ appLocked: false });
        }
        return res;
      },

      unlockAppWithVaultPin: (pin) => {
        if (verifyVaultPin(get().emailVault, pin)) {
          set({ appLocked: false });
          return true;
        }
        return false;
      },

      lockApp: () =>
        set((s) => ({
          appLocked: s.appLockEnabled,
          emailVault: { ...s.emailVault, locked: s.emailVault.enabled },
        })),

      pushNotificationRecord: (item) => {
        const prefs = get().notificationPrefs;
        const allowed =
          (item.category === "account" && prefs.accountAlerts) ||
          (item.category === "security" && prefs.securityAlerts) ||
          (item.category === "reminder" && prefs.reminderAlerts) ||
          (item.category === "news" && prefs.newsAlerts);
        if (!allowed) return;
        const record: NotificationItem = {
          id: id("notif"),
          title: item.title,
          body: item.body,
          category: item.category,
          priority: item.priority,
          deepLink: item.deepLink ?? null,
          readAt: null,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ notifications: [record, ...s.notifications].slice(0, 60) }));
      },

      markNotificationRead: (notifId) => {
        const now = new Date().toISOString();
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === notifId && !n.readAt ? { ...n, readAt: now } : n,
          ),
        }));
        const session = get().authSession;
        if (session?.accessToken) {
          markNotificationReadApi(session.user.id, notifId, session.accessToken).catch(() => {});
        }
      },

      markAllNotificationsRead: () => {
        const now = new Date().toISOString();
        set((s) => ({
          notifications: s.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        }));
        const session = get().authSession;
        if (session?.accessToken) {
          markAllNotificationsReadApi(session.user.id, session.accessToken).catch(() => {});
        }
      },

      setNotificationPrefs: (partial) =>
        set((s) => ({ notificationPrefs: { ...s.notificationPrefs, ...partial } })),

      syncNotificationsWithApi: async () => {
        let session = get().authSession;
        if (!session?.accessToken) return;
        if (new Date(session.expiresAt).getTime() - Date.now() < 45_000) {
          const refreshed = await get().refreshAuthSession();
          session = refreshed ? get().authSession : null;
          if (!session?.accessToken) return;
        }
        try {
          const { items } = await fetchNotificationsApi(session.user.id, session.accessToken);
          if (Array.isArray(items) && items.length > 0) {
            set({ notifications: items });
          }
        } catch {
          // Keep cached notifications offline
        }
      },

      setFcmToken: async (token) => {
        set({ fcmToken: token });
        const session = get().authSession;
        if (token && session?.accessToken) {
          await registerPushDeviceApi(session.user.id, "android", token, session.accessToken).catch(
            () => {},
          );
        }
      },

      setGeminiApiKey: (key) => set({ geminiApiKey: key.trim() }),

      setOpenaiApiKey: (key) => set({ openaiApiKey: key.trim() }),

      askCompanion: async (question) => {
        const clean = question.trim();
        const userMsg: CompanionMessage = {
          id: id("cmp_u"),
          role: "user",
          text: clean,
          createdAt: new Date().toISOString(),
          engine: "companion-local",
        };
        set((s) => ({ companionMessages: [...s.companionMessages, userMsg] }));

        const state = get();
        let activeSession = state.authSession;
        if (
          activeSession?.accessToken &&
          new Date(activeSession.expiresAt).getTime() - Date.now() < 45_000
        ) {
          const refreshed = await get().refreshAuthSession();
          activeSession = refreshed ? get().authSession : null;
        }
        const dataset = buildInsightDataset({
          sessions: state.sessions,
          habits: state.habits,
          adherence: state.events,
        });
        const pendingEvents = state.events.filter((e) => !e.choice);

        const reply = await askYourCompanion(
          clean,
          {
            streak: dataset.streak,
            totalMinutes: dataset.totalMinutes,
            completionRate: dataset.completionRate,
            pendingEvents,
            emails: state.emails,
            vaultLocked: state.emailVault.locked,
            userLocation: state.userLocation,
            localNews: state.localNews,
            recentNotesCount: state.notes.length,
            activeSessionCategory: state.activeSession?.category ?? null,
          },
          {
            openaiKey: state.openaiApiKey,
            geminiKey: state.geminiApiKey,
            authToken: activeSession?.accessToken || null,
          },
        );

        const assistantMsg: CompanionMessage = {
          id: id("cmp_a"),
          role: "assistant",
          text: reply.text,
          createdAt: new Date().toISOString(),
          engine: reply.engine,
          suggestedActionLabel: reply.suggestedActionLabel,
          suggestedRoute: reply.suggestedRoute,
        };
        set((s) => ({ companionMessages: [...s.companionMessages, assistantMsg] }));
        return assistantMsg;
      },

      clearCompanionChat: () =>
        set({
          companionMessages: [
            {
              id: id("cmp_welcome"),
              role: "assistant",
              text: "Chat cleared. Ask Your Companion anything about your routine, emails, local news, or decisions.",
              createdAt: new Date().toISOString(),
              engine: "companion-local",
            },
          ],
        }),

      dispatchCaregiverCheckin: (note) => {
        const loc = get().userLocation;
        const locText =
          typeof loc.latitude === "number"
            ? `GPS (${loc.latitude.toFixed(4)}, ${loc.longitude?.toFixed(4)})`
            : loc.city || loc.district || "Location pending";
        const evt: AdherenceEvent = {
          id: id("evt"),
          title: note?.trim() || `Caregiver Check-in Dispatch (${locText})`,
          category: "health",
          tier: "critical",
          firedAt: new Date().toISOString(),
          resolvedAt: null,
          choice: null,
          escalationLevel: 2,
        };
        set((s) => ({ events: [evt, ...s.events] }));
        get().enqueue("caregiver.sos", { eventId: evt.id, location: locText });
        get().notifyMobileNumber({
          title: "Urgent Check-in Dispatched",
          message: evt.title,
          context: "caregiver",
        });
      },

      saveUserLocation: async (loc) => {
        const nextLoc: UserLocation = {
          ...get().userLocation,
          ...loc,
          updatedAt: new Date().toISOString(),
        };
        set({ userLocation: nextLoc });
        const freshNews = await fetchLocalAndDistrictNews(nextLoc);
        const existingMap = new Map(get().localNews.map((n) => [n.id, n]));
        set({
          localNews: freshNews.map((item) => {
            const prev = existingMap.get(item.id);
            return prev
              ? {
                  ...item,
                  read: prev.read,
                  savedToJournal: prev.savedToJournal,
                  customImageUri: prev.customImageUri ?? get().userReferenceImageUri,
                }
              : {
                  ...item,
                  customImageUri: get().userReferenceImageUri,
                };
          }),
        });
        const label = [nextLoc.streetAddress, nextLoc.neighborhood, nextLoc.city, nextLoc.district]
          .map((x) => x?.trim())
          .filter(Boolean)
          .join(", ");
        if (label && get().mobileNumber) {
          get().notifyMobileNumber({
            title: "Address Remembered",
            message: `Saved your address (${label}) for nearby updates & focus reminders`,
            context: "address",
          });
        }
      },

      detectGpsLocation: async () => {
        try {
          const gps = await requestGpsAndAddress();
          const cur = get().userLocation;
          const nextLoc: UserLocation = {
            ...cur,
            streetAddress: gps.resolvedAddress?.streetAddress || cur.streetAddress,
            neighborhood: gps.resolvedAddress?.neighborhood || cur.neighborhood || "Downtown",
            city: gps.resolvedAddress?.city || cur.city || "Local Metro",
            district: gps.resolvedAddress?.district || cur.district || "Central District",
            state: gps.resolvedAddress?.state || cur.state || "Region",
            postalCode: gps.resolvedAddress?.postalCode || cur.postalCode,
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMeters: gps.accuracyMeters,
            gpsEnabled: true,
            permissionStatus: gps.permissionStatus,
            updatedAt: new Date().toISOString(),
          };
          set({ userLocation: nextLoc });
          const freshNews = await fetchLocalAndDistrictNews(nextLoc);
          set({
            localNews: freshNews.map((item) => ({
              ...item,
              customImageUri: get().userReferenceImageUri,
            })),
          });
          return {
            ok: true,
            message: `GPS locked (${gps.latitude.toFixed(4)}, ${gps.longitude.toFixed(4)}) — ${nextLoc.district}`,
            location: nextLoc,
          };
        } catch (err: any) {
          const perm = err?.permissionStatus ?? "unavailable";
          const nextLoc: UserLocation = {
            ...get().userLocation,
            gpsEnabled: false,
            permissionStatus: perm,
            updatedAt: new Date().toISOString(),
          };
          set({ userLocation: nextLoc });
          return {
            ok: false,
            message: err?.message || "Could not get GPS location.",
            location: nextLoc,
          };
        }
      },

      refreshLocalNews: async () => {
        const loc = get().userLocation;
        const freshNews = await fetchLocalAndDistrictNews(loc);
        const existingMap = new Map(get().localNews.map((n) => [n.id, n]));
        const merged = freshNews.map((item) => {
          const prev = existingMap.get(item.id);
          return prev
            ? {
                ...item,
                read: prev.read,
                savedToJournal: prev.savedToJournal,
                customImageUri: prev.customImageUri ?? get().userReferenceImageUri,
              }
            : {
                ...item,
                customImageUri: get().userReferenceImageUri,
              };
        });
        set({ localNews: merged });
        return merged;
      },

      markNewsRead: (newsId) =>
        set((s) => ({
          localNews: s.localNews.map((n) => (n.id === newsId ? { ...n, read: true } : n)),
        })),

      saveNewsToJournal: (newsId) => {
        const item = get().localNews.find((n) => n.id === newsId);
        if (!item) return;
        if (!item.savedToJournal) {
          get().addNote(
            "focus",
            `[${item.scope === "nearby" ? "Nearby" : "District"} News · ${item.locationLabel}] ${item.title} — ${item.summary}`,
          );
        }
        set((s) => ({
          localNews: s.localNews.map((n) =>
            n.id === newsId ? { ...n, savedToJournal: true, read: true } : n,
          ),
        }));
      },

      setNewsCustomImage: (newsId, uri) =>
        set((s) => ({
          localNews: s.localNews.map((n) =>
            n.id === newsId ? { ...n, customImageUri: uri } : n,
          ),
        })),

      setUserReferenceImage: (uri) =>
        set((s) => ({
          userReferenceImageUri: uri,
          localNews: s.localNews.map((n) => ({
            ...n,
            customImageUri: uri ?? n.customImageUri,
          })),
        })),

      enqueue: (type: string, payload: any) => {
        const entityId = payload?.id || payload?.eventId || payload?.catId;
        const item: SyncQueueItem = {
          id: id("sync"),
          type,
          payload,
          createdAt: new Date().toISOString(),
          status: "pending",
        };
        set((s) => {
          // Prevent duplicate submissions for the same entity while offline
          const filtered = entityId
            ? s.syncQueue.filter(
                (q) =>
                  !(
                    q.type === type &&
                    (q.payload?.id || q.payload?.eventId || q.payload?.catId) === entityId
                  ),
              )
            : s.syncQueue;
          return { syncQueue: [...filtered, item] };
        });
      },

      clearQueue: () => set({ syncQueue: [] }),

      flushQueueWithApi: async () => {
        const queue = get().syncQueue;
        let session = get().authSession;
        if (!session || !session.accessToken) {
          return { flushed: 0, remaining: queue.length };
        }
        // Automatically refresh access token if expired or expiring within 30s
        if (new Date(session.expiresAt).getTime() - Date.now() < 30_000) {
          const refreshed = await get().refreshAuthSession();
          session = refreshed ? get().authSession : null;
          if (!session) return { flushed: 0, remaining: queue.length };
        }
        if (queue.length === 0) {
          const now = new Date().toISOString();
          set({ lastSyncSuccessAt: now });
          return { flushed: 0, remaining: 0 };
        }
        setSyncInProgress(true);
        try {
          const processedIds = await flushSyncQueue(session.user.id, queue, session.accessToken);
          if (processedIds.length > 0) {
            const processedSet = new Set(processedIds);
            set((s) => ({
              syncQueue: s.syncQueue.filter((item) => !processedSet.has(item.id)),
              lastSyncSuccessAt: new Date().toISOString(),
            }));
          }
          return {
            flushed: processedIds.length,
            remaining: get().syncQueue.length,
          };
        } finally {
          setSyncInProgress(false);
        }
      },

      resolveAlert: (eventId, choice, reason) => {
        set((s) => ({
          events: s.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  choice,
                  reason: reason ?? null,
                  resolvedAt: new Date().toISOString(),
                }
              : e,
          ),
        }));
        get().enqueue("alert.resolve", { eventId, choice, reason });
      },

      reopenAlert: (eventId) => {
        set((s) => ({
          events: s.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  choice: null,
                  reason: null,
                  resolvedAt: null,
                  firedAt: new Date().toISOString(),
                }
              : e,
          ),
        }));
      },

      quickLog: (category) => {
        const log: HabitLog = {
          id: id("hab"),
          category,
          at: new Date().toISOString(),
          source: "quick",
        };
        set((s) => ({ habits: [log, ...s.habits] }));
        get().enqueue("habit.log", log);
        return log;
      },

      undoHabitLog: (habitId) =>
        set((s) => ({
          habits: s.habits.filter((h) => h.id !== habitId),
          syncQueue: s.syncQueue.filter(
            (q) => !(q.type === "habit.log" && q.payload?.id === habitId),
          ),
        })),

      addNote: (category, body) => {
        const trimmed = body.trim();
        if (!trimmed) return;
        const note = { id: id("note"), category, body: trimmed, at: new Date().toISOString() };
        set((s) => ({
          notes: [note, ...s.notes],
        }));
        get().enqueue("note.add", note);
      },

      deleteNote: (noteId) => {
        const target = get().notes.find((n) => n.id === noteId) ?? null;
        if (target) {
          set((s) => ({
            notes: s.notes.filter((n) => n.id !== noteId),
          }));
        }
        return target;
      },

      restoreNote: (note) =>
        set((s) => ({
          notes: [note, ...s.notes],
        })),

      startSession: (category) => {
        if (get().activeSession) return;
        const session: WorkSession = {
          id: id("ses"),
          category,
          startedAt: new Date().toISOString(),
          minutes: 0,
        };
        set({ activeSession: session, lastFocusCategory: category });
      },

      stopSession: () => {
        const active = get().activeSession;
        if (!active) return;
        const minutes = Math.max(
          1,
          Math.round((Date.now() - new Date(active.startedAt).getTime()) / 60000),
        );
        const done: WorkSession = { ...active, endedAt: new Date().toISOString(), minutes };
        set((s) => ({ activeSession: null, sessions: [done, ...s.sessions] }));
        get().enqueue("session.complete", done);
      },

      renameCategory: (catId, name) => {
        const trimmed = name.trim();
        if (trimmed.length < 2) return;
        set((s) => {
          const emailCategories = s.emailCategories.map((c) =>
            c.id === catId ? { ...c, name: trimmed } : c,
          );
          return {
            emailCategories,
            digest: buildDigest(s.emails, emailCategories),
          };
        });
        get().enqueue("category.rename", { catId, name: trimmed });
      },

      mergeCategories: (fromId, intoId) => {
        if (fromId === intoId) return;
        set((s) => {
          const target = s.emailCategories.find((c) => c.id === intoId);
          const isReviewTarget = target?.stableKey === "needs_review";
          const emails = s.emails.map((m) =>
            m.categoryId === fromId
              ? { ...m, categoryId: intoId, needsReview: isReviewTarget }
              : m,
          );
          const emailCategories = s.emailCategories.map((c) =>
            c.id === fromId ? { ...c, mergedIntoId: intoId } : c,
          );
          return {
            emails,
            emailCategories,
            digest: buildDigest(emails, emailCategories),
          };
        });
      },

      splitToReview: (messageId) =>
        set((s) => {
          const emails = s.emails.map((m) =>
            m.id === messageId ? { ...m, needsReview: true, categoryId: "cat-review" } : m,
          );
          return {
            emails,
            digest: buildDigest(emails, s.emailCategories),
          };
        }),

      assignEmailCategory: (messageId, categoryId) =>
        set((s) => {
          const cat = s.emailCategories.find((c) => c.id === categoryId);
          const isReview = cat?.stableKey === "needs_review";
          const emails = s.emails.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  categoryId,
                  needsReview: isReview,
                  confidence: isReview ? m.confidence : Math.max(m.confidence, 0.92),
                }
              : m,
          );
          return {
            emails,
            digest: buildDigest(emails, s.emailCategories),
          };
        }),

      toggleEmailImportant: (messageId) =>
        set((s) => {
          const emails = s.emails.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  isImportant: !m.isImportant,
                  importanceReason: !m.isImportant ? "Marked important by user" : undefined,
                }
              : m,
          );
          return {
            emails,
            digest: buildDigest(emails, s.emailCategories),
          };
        }),

      checkAndCategorizeEmails: async () => {
        const state = get();
        if (!state.account) return { checked: 0, newCount: 0, importantCount: 0 };

        let session = state.authSession;
        if (session?.accessToken && new Date(session.expiresAt).getTime() - Date.now() < 45_000) {
          const refreshed = await get().refreshAuthSession();
          session = refreshed ? get().authSession : null;
        }
        if (session?.accessToken && session.user.id === state.account.userId) {
          try {
            await triggerInboxSync(state.account.userId, session.accessToken);
          } catch {
            // Offline or backend not started — proceed with local classifier sync
          }
        }

        const existing = get().emails;
        const reClassified = existing.map((mail) => ({
          ...mail,
          ...classifyEmailInput(mail.sender, mail.subject, mail.snippet, state.emailCategories),
        }));

        const nowIso = new Date().toISOString();
        set((s) => ({
          emails: reClassified,
          account: s.account ? { ...s.account, lastSyncedAt: nowIso } : null,
          digest: buildDigest(reClassified, s.emailCategories),
        }));

        return {
          checked: reClassified.length,
          newCount: 0,
          importantCount: reClassified.filter((e) => e.isImportant).length,
        };
      },

      addCustomEmailCheck: (sender, subject, snippet) => {
        const state = get();
        const classification = classifyEmailInput(
          sender,
          subject,
          snippet,
          state.emailCategories,
        );
        const created: EmailMessage = {
          id: id("mail"),
          userId: state.account?.userId ?? "user_primary",
          sender: sender.trim() || "unknown@sender.com",
          subject: subject.trim(),
          snippet: snippet.trim() || "Checked and classified by Routine Email Shield.",
          receivedAt: new Date().toISOString(),
          ...classification,
        };
        set((s) => {
          const emails = [created, ...s.emails];
          return {
            emails,
            account: s.account ? { ...s.account, lastSyncedAt: new Date().toISOString() } : null,
            digest: buildDigest(emails, s.emailCategories),
          };
        });
        return created;
      },

      disconnectMail: () =>
        set((s) => ({
          account: null,
          emails: [],
          emailCategories: buildDefaultEmailCategories(),
          digest: null,
          emailVault: { ...s.emailVault, locked: s.emailVault.enabled },
        })),

      connectMailbox: (provider, email) => {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes("@")) return;
        const userId = get().authSession?.user?.id ?? "user_local";
        const cats =
          get().emailCategories.length > 0
            ? get().emailCategories
            : buildDefaultEmailCategories(userId);
        set({
          account: {
            id: id("acc"),
            userId,
            provider,
            email: cleanEmail,
            lastSyncedAt: new Date().toISOString(),
          },
          emailCategories: cats,
          digest: buildDigest(get().emails, cats),
        });
      },

      unlockEmailVault: (pin) => {
        const vault = get().emailVault;
        if (verifyVaultPin(vault, pin)) {
          set((s) => ({
            emailVault: {
              enabled: s.emailVault.enabled,
              locked: false,
              pinHash: s.emailVault.pinHash ?? hashVaultPin(pin),
              pinLength: s.emailVault.pinLength ?? Math.max(4, pin.trim().length),
            },
          }));
          return true;
        }
        return false;
      },

      lockEmailVault: () =>
        set((s) => ({
          emailVault: {
            enabled: s.emailVault.enabled,
            locked: true,
            pinHash: s.emailVault.pinHash ?? DEFAULT_VAULT_PIN_HASH,
            pinLength: s.emailVault.pinLength ?? 4,
          },
        })),

      setEmailVaultPin: (currentPin, newPin) => {
        const cleanNew = newPin.trim();
        if (!/^\d{4,6}$/.test(cleanNew)) return false;
        if (!verifyVaultPin(get().emailVault, currentPin)) return false;
        set({
          emailVault: {
            enabled: true,
            locked: false,
            pinHash: hashVaultPin(cleanNew),
            pinLength: cleanNew.length,
          },
        });
        return true;
      },

      toggleEmailVaultEnabled: (enabled) =>
        set((s) => ({
          emailVault: {
            enabled,
            locked: enabled,
            pinHash: s.emailVault.pinHash ?? DEFAULT_VAULT_PIN_HASH,
            pinLength: s.emailVault.pinLength ?? 4,
          },
        })),

      setQuietHours: (q) => set((s) => ({ quietHours: { ...s.quietHours, ...q } })),

      addContact: (c) =>
        set((s) => ({ contacts: [...s.contacts, { ...c, id: id("contact") }] })),

      deleteContact: (contactId) =>
        set((s) => ({ contacts: s.contacts.filter((c) => c.id !== contactId) })),

      addReminder: (r) => {
        const created: Reminder = { ...r, id: id("rem") };
        set((s) => ({ reminders: [...s.reminders, created] }));
        if (created.enabled) {
          get().notifyMobileNumber({
            title: `Focus Task Scheduled: ${created.title}`,
            message: `Remembered focus task "${created.title}" (${created.scheduleType === "fixed" ? created.time : `every ${created.intervalMinutes}m`})`,
            context: "focus",
          });
        }
      },

      toggleReminder: (remId) =>
        set((s) => ({
          reminders: s.reminders.map((r) => (r.id === remId ? { ...r, enabled: !r.enabled } : r)),
        })),

      fireReminderNow: (reminderId) => {
        const rem = get().reminders.find((r) => r.id === reminderId);
        if (!rem) return;
        const evt: AdherenceEvent = {
          id: id("evt"),
          reminderId: rem.id,
          title: rem.title,
          category: rem.category,
          tier: rem.tier,
          firedAt: new Date().toISOString(),
          resolvedAt: null,
          choice: null,
          escalationLevel: 0,
        };
        set((s) => ({ events: [evt, ...s.events] }));
        get().notifyMobileNumber({
          title: `Reminder Active: ${rem.title}`,
          message: `Action needed for your focus task: ${rem.title}`,
          context: "focus",
        });
      },

      triggerEscalateEvent: (eventId) => {
        set((s) => ({
          events: s.events.map((e) => {
            if (e.id === eventId) {
              const currentLevel = e.escalationLevel ?? 0;
              const nextLevel = Math.min(2, currentLevel + 1);
              return { ...e, escalationLevel: nextLevel };
            }
            return e;
          }),
        }));
      },

      clearLocalWorkspace: () => {
        const clean = buildCleanInitialState();
        set({
          reminders: clean.reminders,
          events: clean.events,
          habits: clean.habits,
          notes: clean.notes,
          sessions: clean.sessions,
          activeSession: null,
          emails: clean.emails,
          emailCategories: clean.emailCategories,
          account: clean.account,
          contacts: clean.contacts,
          quietHours: {
            enabled: true,
            start: "22:00",
            end: "07:00",
            criticalBypass: true,
          },
          syncQueue: [],
          digest: clean.digest,
          mobileAlertsLog: [],
          notifications: [],
          emailVault: {
            enabled: true,
            locked: true,
            pinHash: DEFAULT_VAULT_PIN_HASH,
          },
          drafts: { ...EMPTY_DRAFTS },
          lastSyncSuccessAt: null,
        });
      },

      exportBundle: () => {
        const s = get();
        return JSON.stringify(
          {
            app: "Day-to-Dech",
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            reminders: s.reminders,
            events: s.events,
            habits: s.habits,
            notes: s.notes,
            sessions: s.sessions,
            contacts: s.contacts,
            quietHours: s.quietHours,
            account: s.account,
            userLocation: s.userLocation,
            syncQueue: s.syncQueue,
          },
          null,
          2,
        );
      },

      importBackupBundle: (jsonStr) => {
        try {
          const parsed = JSON.parse(jsonStr);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return { ok: false, message: "Backup file must be a valid JSON object." };
          }
          const hasKnownField =
            Array.isArray(parsed.reminders) ||
            Array.isArray(parsed.habits) ||
            Array.isArray(parsed.notes) ||
            Array.isArray(parsed.events);
          if (!hasKnownField) {
            return {
              ok: false,
              message: "Backup is missing Day-to-Dech routines, notes, or habits arrays.",
            };
          }
          set((s) => ({
            reminders: Array.isArray(parsed.reminders) ? parsed.reminders : s.reminders,
            events: Array.isArray(parsed.events) ? parsed.events : s.events,
            habits: Array.isArray(parsed.habits) ? parsed.habits : s.habits,
            notes: Array.isArray(parsed.notes) ? parsed.notes : s.notes,
            sessions: Array.isArray(parsed.sessions) ? parsed.sessions : s.sessions,
            contacts: Array.isArray(parsed.contacts) ? parsed.contacts : s.contacts,
            quietHours:
              parsed.quietHours && typeof parsed.quietHours === "object"
                ? { ...s.quietHours, ...parsed.quietHours }
                : s.quietHours,
            userLocation:
              parsed.userLocation && typeof parsed.userLocation === "object"
                ? { ...s.userLocation, ...parsed.userLocation }
                : s.userLocation,
            account: parsed.account !== undefined ? parsed.account : s.account,
            syncQueue: Array.isArray(parsed.syncQueue) ? parsed.syncQueue : s.syncQueue,
            lastSyncSuccessAt: new Date().toISOString(),
          }));
          return {
            ok: true,
            message: "Backup restored safely into your local ecosystem.",
          };
        } catch (err: any) {
          return {
            ok: false,
            message: err?.message ? `Invalid JSON backup: ${err.message}` : "Invalid JSON backup.",
          };
        }
      },

      syncCloudBackup: async () => {
        let session = get().authSession;
        if (!session || !session.accessToken) {
          return {
            ok: false,
            message: "Connect a live server and sign in first to store a cloud backup.",
          };
        }
        if (new Date(session.expiresAt).getTime() - Date.now() < 30_000) {
          const refreshed = await get().refreshAuthSession();
          session = refreshed ? get().authSession : null;
          if (!session) {
            return { ok: false, message: "Session expired. Sign in again to back up." };
          }
        }
        const bundleJson = get().exportBundle();
        try {
          const res = await uploadCloudBackupApi(session.user.id, session.accessToken, bundleJson);
          if (!res?.ok) {
            return { ok: false, message: "Backend did not confirm backup receipt." };
          }
          const receipt: BackupReceipt = {
            id: res.id,
            checksum: res.checksum,
            sizeBytes: res.sizeBytes,
            confirmedAt: res.confirmedAt,
          };
          set({
            lastBackupReceipt: receipt,
            lastSyncSuccessAt: res.confirmedAt,
          });
          get().pushNotificationRecord({
            title: "Cloud Backup Confirmed",
            body: `Verified snapshot (${res.sizeBytes} bytes) stored safely.`,
            category: "account",
            priority: "routine",
            deepLink: "daytodech://settings",
          });
          return {
            ok: true,
            receipt,
            message: `Cloud backup confirmed at ${new Date(res.confirmedAt).toLocaleTimeString()}`,
          };
        } catch (err: any) {
          return {
            ok: false,
            message: err?.message || "Backup failed: backend unreachable or offline.",
          };
        }
      },

      restoreLatestCloudBackup: async () => {
        let session = get().authSession;
        if (!session || !session.accessToken) {
          return { ok: false, message: "Connect a live server and sign in first to restore your cloud backup." };
        }
        if (new Date(session.expiresAt).getTime() - Date.now() < 45_000) {
          const refreshed = await get().refreshAuthSession();
          session = refreshed ? get().authSession : null;
          if (!session || !session.accessToken) {
            return { ok: false, message: "Session expired. Sign in again to restore." };
          }
        }
        try {
          const res = await fetchLatestCloudBackupApi(session.user.id, session.accessToken);
          const imported = get().importBackupBundle(res.bundleJson);
          if (imported.ok) {
            set({
              lastBackupReceipt: {
                id: res.id,
                checksum: res.checksum,
                sizeBytes: res.sizeBytes,
                confirmedAt: res.createdAt,
              },
            });
          }
          return imported;
        } catch (err: any) {
          return { ok: false, message: err?.message || "Failed to fetch latest cloud backup." };
        }
      },

      deleteAccountAndWipe: async () => {
        const accountId = get().account?.id;
        const session = get().authSession;
        let remoteDeleted = false;
        try {
          if (session && session.accessToken) {
            await deleteRemoteAccountApi(session.user.id, accountId, session.accessToken);
            remoteDeleted = true;
          }
        } catch {
          // Offline or standalone mode: still wipe all local device data cleanly.
        }
        try {
          await resilientStateStorage.removeItem("routine-local");
        } catch {
          // Ignore storage eviction errors
        }
        set({
          reminders: [],
          events: [],
          habits: [],
          notes: [],
          sessions: [],
          activeSession: null,
          emails: [],
          emailCategories: [],
          account: null,
          contacts: [],
          quietHours: {
            enabled: false,
            start: "22:00",
            end: "07:00",
            criticalBypass: true,
          },
          syncQueue: [],
          digest: null,
          emailVault: {
            enabled: true,
            locked: true,
            pinHash: DEFAULT_VAULT_PIN_HASH,
          },
          authSession: null,
          appLockEnabled: false,
          appLocked: false,
          biometricLockEnabled: false,
          lastBackupReceipt: null,
          notifications: [],
          userLocation: {
            streetAddress: "",
            neighborhood: "",
            city: "",
            district: "",
            state: "",
            postalCode: "",
            latitude: null,
            longitude: null,
            accuracyMeters: null,
            gpsEnabled: false,
            permissionStatus: "prompt",
            updatedAt: null,
          },
          localNews: [],
          userReferenceImageUri: null,
          companionMessages: [
            {
              id: id("cmp_reset"),
              role: "assistant",
              text: "Your account and all personal records were permanently wiped from this device.",
              createdAt: new Date().toISOString(),
              engine: "companion-local",
            },
          ],
          geminiApiKey: "",
          openaiApiKey: "",
          mobileNumber: "",
          pendingOtp: null,
          mobileAlertsLog: [],
          lastSyncSuccessAt: null,
          drafts: { ...EMPTY_DRAFTS },
        });
        return {
          ok: true,
          message: remoteDeleted
            ? "Account disconnected on server and all local data wiped."
            : "All local account data, emails, notes, and keys permanently wiped.",
        };
      },
    }),
    {
      name: "routine-local",
      version: 2,
      storage: createJSONStorage(() => resilientStateStorage),
      merge: (persistedState: any, currentState: AppState): AppState => {
        if (!persistedState || typeof persistedState !== "object") {
          return currentState;
        }
        const safeArr = <T,>(val: any, fallback: T[]): T[] => (Array.isArray(val) ? val : fallback);
        return {
          ...currentState,
          ...persistedState,
          reminders: safeArr(persistedState.reminders, currentState.reminders),
          events: safeArr(persistedState.events, currentState.events),
          habits: safeArr(persistedState.habits, currentState.habits),
          notes: safeArr(persistedState.notes, currentState.notes),
          sessions: safeArr(persistedState.sessions, currentState.sessions),
          emails: safeArr(persistedState.emails, currentState.emails),
          emailCategories:
            safeArr(persistedState.emailCategories, []).length > 0
              ? persistedState.emailCategories
              : currentState.emailCategories,
          contacts: safeArr(persistedState.contacts, currentState.contacts),
          syncQueue: safeArr(persistedState.syncQueue, currentState.syncQueue),
          localNews: safeArr(persistedState.localNews, currentState.localNews),
          companionMessages:
            safeArr(persistedState.companionMessages, []).length > 0
              ? persistedState.companionMessages
              : currentState.companionMessages,
          notifications: safeArr(persistedState.notifications, currentState.notifications),
          mobileAlertsLog: safeArr(persistedState.mobileAlertsLog, currentState.mobileAlertsLog),
          drafts: {
            ...EMPTY_DRAFTS,
            ...(persistedState.drafts && typeof persistedState.drafts === "object"
              ? persistedState.drafts
              : {}),
          },
          quietHours: {
            ...currentState.quietHours,
            ...(persistedState.quietHours && typeof persistedState.quietHours === "object"
              ? persistedState.quietHours
              : {}),
          },
          userLocation: {
            ...currentState.userLocation,
            ...(persistedState.userLocation && typeof persistedState.userLocation === "object"
              ? persistedState.userLocation
              : {}),
          },
          notificationPrefs: {
            ...currentState.notificationPrefs,
            ...(persistedState.notificationPrefs &&
            typeof persistedState.notificationPrefs === "object"
              ? persistedState.notificationPrefs
              : {}),
          },
          emailVault: {
            ...currentState.emailVault,
            ...(persistedState.emailVault && typeof persistedState.emailVault === "object"
              ? persistedState.emailVault
              : {}),
            locked: Boolean(persistedState.emailVault?.enabled ?? currentState.emailVault.enabled),
            pinHash:
              persistedState.emailVault?.pinHash ??
              (persistedState.emailVault?.pin
                ? hashVaultPin(persistedState.emailVault.pin)
                : DEFAULT_VAULT_PIN_HASH),
            pinLength: persistedState.emailVault?.pinLength ?? 4,
          },
        };
      },
      partialize: (s) => ({
        reminders: s.reminders,
        events: s.events,
        habits: s.habits,
        notes: s.notes,
        sessions: s.sessions,
        activeSession: s.activeSession,
        emails: s.emails,
        emailCategories: s.emailCategories,
        account: s.account,
        contacts: s.contacts,
        quietHours: s.quietHours,
        syncQueue: s.syncQueue,
        digest: s.digest,
        lastFocusCategory: s.lastFocusCategory,
        themeMode: s.themeMode,
        userLocation: s.userLocation,
        localNews: s.localNews,
        userReferenceImageUri: s.userReferenceImageUri,
        companionMessages: s.companionMessages.slice(-20),
        backdropScene: s.backdropScene,
        lastSyncSuccessAt: s.lastSyncSuccessAt,
        drafts: s.drafts,
        authSession: s.authSession,
        mobileNumber: s.mobileNumber,
        mobileAlertsLog: s.mobileAlertsLog.slice(0, 30),
        appLockEnabled: s.appLockEnabled,
        appLocked: s.appLockEnabled,
        biometricLockEnabled: s.biometricLockEnabled,
        lastBackupReceipt: s.lastBackupReceipt,
        notificationPrefs: s.notificationPrefs,
        notifications: s.notifications.slice(0, 40),
        emailVault: {
          enabled: s.emailVault.enabled,
          locked: s.emailVault.enabled,
          pinHash: s.emailVault.pinHash ?? DEFAULT_VAULT_PIN_HASH,
          pinLength: s.emailVault.pinLength ?? 4,
        },
      }),
    },
  ),
);

export function useInsights() {
  const sessions = useAppStore((s) => s.sessions);
  const habits = useAppStore((s) => s.habits);
  const adherence = useAppStore((s) => s.events);
  return buildInsightDataset({ sessions, habits, adherence });
}
