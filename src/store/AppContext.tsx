import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  buildInsightDataset,
  classifyGpsAccuracy,
  type AdherenceChoice,
  type AdherenceEvent,
  type AuthSession,
  type BackdropScene,
  type BackupReceipt,
  type CompanionMessage,
  type CompanionSource,
  type ConnectedAccount,
  type Contact,
  type EmailCategory,
  type EmailMessage,
  type EmailVaultConfig,
  type HabitLog,
  type InsightDataset,
  type LocalNewsItem,
  type NewsFeedMeta,
  type Note,
  type NotificationItem,
  type NotificationPrefs,
  type QuietHours,
  type Reminder,
  type ResolvedTheme,
  type TaskCategory,
  type ThemeMode,
  type UnsavedDrafts,
  type UserLocation,
  type WorkSession,
} from '../shared';
import {
  clearGoogleAccessToken,
  connectGmailAccess,
  consumePendingGmailRedirect,
  formatGoogleAuthError,
  getGoogleAccessToken,
  initGoogleAuth,
  signInWithGoogle,
  signOutGoogle,
} from '../services/firebaseAuth';
import {
  buildDefaultEmailCategories,
  buildDigest,
  classifyEmailInput,
  createFallbackLocalNews,
  DEFAULT_VAULT_PIN_HASH,
  ensureSpamCategory,
  createStarterReminders,
  hashVaultPin,
  makeId,
  normalizeCategoryKey,
  predictLocalCompanionReply,
  priorityFromEmail,
  verifyVaultPin,
} from './helpers';
import type {EmailAnalysisResult} from '../shared';

export type TabKey =
  | 'Today'
  | 'News'
  | 'AI Inbox'
  | 'Queries'
  | 'Companion'
  | 'Alerts'
  | 'Services'
  | 'Habits'
  | 'Insights'
  | 'Settings';

export interface MobileAlertLog {
  id: string;
  contactName: string;
  message: string;
  at: string;
}

export interface AuthProviderInfo {
  google: {enabled: boolean};
  password?: {enabled: boolean};
}

interface PersistedWorkspace {
  themeMode: ThemeMode;
  backdropScene: BackdropScene;
  account: ConnectedAccount | null;
  emailCategories: EmailCategory[];
  emails: EmailMessage[];
  emailVault: EmailVaultConfig;
  reminders: Reminder[];
  events: AdherenceEvent[];
  habits: HabitLog[];
  sessions: WorkSession[];
  activeSession: WorkSession | null;
  lastFocusCategory: TaskCategory;
  notes: Note[];
  contacts: Contact[];
  quietHours: QuietHours;
  userLocation: UserLocation;
  localNews: LocalNewsItem[];
  companionMessages: CompanionMessage[];
  notifications: NotificationItem[];
  notificationPrefs: NotificationPrefs;
  drafts: UnsavedDrafts;
  mobileAlertsLog: MobileAlertLog[];
  lastBackup: BackupReceipt | null;
  lastSyncedAt: string | null;
  digest: string | null;
}

const STORAGE_KEY = 'day_to_dech_data_v2';

const DEFAULT_LOCATION: UserLocation = {
  streetAddress: '',
  neighborhood: '',
  city: '',
  district: '',
  state: '',
  country: '',
  countryCode: '',
  displayName: '',
  postalCode: '',
  latitude: null,
  longitude: null,
  accuracyMeters: null,
  accuracyTier: undefined,
  altitudeMeters: null,
  speedMps: null,
  headingDeg: null,
  sampleCount: null,
  fixSource: 'manual',
  geocodeSource: '',
  gpsEnabled: false,
  permissionStatus: 'prompt',
  updatedAt: null,
};

const EMPTY_DRAFTS: UnsavedDrafts = {
  morningPromptOne: '',
  morningPromptTwo: '',
  habitNoteBody: '',
  companionInput: '',
};

function createInitialWorkspace(): PersistedWorkspace {
  const emailCategories = buildDefaultEmailCategories();
  const reminders = createStarterReminders();
  const now = new Date().toISOString();
  return {
    themeMode: 'dark',
    backdropScene: 'minimal',
    account: null,
    emailCategories,
    emails: [],
    emailVault: {
      enabled: true,
      locked: true,
      pinHash: DEFAULT_VAULT_PIN_HASH,
      pinLength: 4,
    },
    reminders,
    events: [
      {
        id: 'evt_welcome_1',
        reminderId: reminders[0].id,
        title: reminders[0].title,
        category: reminders[0].category,
        tier: reminders[0].tier,
        firedAt: now,
        resolvedAt: null,
        choice: null,
        escalationLevel: 0,
      },
    ],
    habits: [],
    sessions: [],
    activeSession: null,
    lastFocusCategory: 'work',
    notes: [],
    contacts: [
      {
        id: 'cnt_primary',
        name: 'Primary Caregiver',
        relation: 'Family',
        email: 'caregiver@example.com',
        phone: '',
        notifyOnCritical: true,
      },
    ],
    quietHours: {
      enabled: true,
      start: '22:00',
      end: '07:00',
      criticalBypass: true,
    },
    userLocation: DEFAULT_LOCATION,
    localNews: createFallbackLocalNews(DEFAULT_LOCATION),
    companionMessages: [
      {
        id: 'cmp_intro',
        role: 'assistant',
        text: 'Hello. Ask what to prioritize next, summarize your emails, review local briefings, or check upcoming reminders.',
        createdAt: now,
        engine: 'companion-local',
        suggestedActionLabel: 'Open Today',
        suggestedRoute: 'Today',
      },
    ],
    notifications: [
      {
        id: 'ntf_welcome',
        title: 'Workspace ready',
        body: 'Your focus logs, reminders, and notes are ready to use.',
        category: 'account',
        priority: 'routine',
        deepLink: 'daytodech://today',
        readAt: null,
        createdAt: now,
      },
    ],
    notificationPrefs: {
      accountAlerts: true,
      securityAlerts: true,
      reminderAlerts: true,
      newsAlerts: true,
    },
    drafts: EMPTY_DRAFTS,
    mobileAlertsLog: [],
    lastBackup: null,
    lastSyncedAt: null,
    digest: null,
  };
}

function loadWorkspace(): PersistedWorkspace {
  if (typeof window === 'undefined') return createInitialWorkspace();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspace();
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    const base = createInitialWorkspace();
    const emailCategories = ensureSpamCategory(
      parsed.emailCategories && parsed.emailCategories.length > 0
        ? parsed.emailCategories
        : base.emailCategories,
    );
    const emails = Array.isArray(parsed.emails)
      ? parsed.emails.map((e) => {
          const catKey = normalizeCategoryKey(
            e.categoryKey ?? emailCategories.find((c) => c.id === e.categoryId)?.stableKey,
          );
          return {
            ...e,
            categoryKey: catKey,
            categoryId: `cat-${catKey}`,
            priority: priorityFromEmail(e),
          };
        })
      : base.emails;
    return {
      ...base,
      ...parsed,
      emailCategories,
      emails,
      digest: parsed.digest ?? (emails.length > 0 ? buildDigest(emails, emailCategories) : null),
      drafts: {...EMPTY_DRAFTS, ...(parsed.drafts ?? {})},
      userLocation: {...DEFAULT_LOCATION, ...(parsed.userLocation ?? {})},
      quietHours: {...base.quietHours, ...(parsed.quietHours ?? {})},
      notificationPrefs: {...base.notificationPrefs, ...(parsed.notificationPrefs ?? {})},
      emailVault: {
        ...base.emailVault,
        ...(parsed.emailVault ?? {}),
        locked: true,
      },
    };
  } catch {
    return createInitialWorkspace();
  }
}

export interface ToastNotice {
  id: string;
  message: string;
  undo?: () => void;
}

interface AppContextValue {
  state: PersistedWorkspace & {session: AuthSession | null};
  session: AuthSession | null;
  authProviders: AuthProviderInfo | null;
  isCheckingAuth: boolean;
  resolvedTheme: ResolvedTheme;
  insights: InsightDataset;
  activeTab: TabKey;
  toast: ToastNotice | null;
  navigate: (tab: TabKey) => void;
  showToast: (message: string, undo?: () => void) => void;
  dismissToast: () => void;

  // Auth (Account Name + Password & Google OAuth)
  registerAccount: (params: {
    name: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ok: boolean; error?: string}>;
  loginWithPassword: (params: {
    name: string;
    password: string;
  }) => Promise<{ok: boolean; error?: string}>;
  loginWithGoogle: () => Promise<{ok: boolean; error?: string}>;
  signOut: () => Promise<void>;

  // Theme & Backdrop
  setThemeMode: (mode: ThemeMode) => void;
  setBackdropScene: (scene: BackdropScene) => void;

  // Drafts
  setDraft: <K extends keyof UnsavedDrafts>(key: K, value: UnsavedDrafts[K]) => void;

  // Focus Sessions
  startSession: (category: TaskCategory) => void;
  stopSession: () => void;

  // Habits & Notes
  quickLog: (category: TaskCategory) => string;
  undoHabitLog: (habitId: string) => void;
  addNote: (category: TaskCategory, body: string) => void;

  // Reminders & Alerts
  addReminder: (r: Omit<Reminder, 'id'>) => void;
  toggleReminder: (id: string) => void;
  fireReminderNow: (id: string) => void;
  resolveAlert: (eventId: string, choice: AdherenceChoice, reason?: string) => void;
  reopenAlert: (eventId: string) => void;
  escalateAlert: (eventId: string) => void;
  dispatchCaregiverCheckin: (note?: string) => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  setNotificationPrefs: (prefs: Partial<NotificationPrefs>) => void;
  setQuietHours: (qh: Partial<QuietHours>) => void;

  // Email Intelligence, Gmail API Sync, SQLite Database & Vault
  isAnalyzingEmails: boolean;
  isSyncingGmail: boolean;
  isLoadingEmails: boolean;
  gmailConnected: boolean;
  gmailNeedsReauth: boolean;
  emailError: string | null;
  lastEmailAnalysisAt: string | null;
  connectGmailAndSync: (preferredEmail?: string) => Promise<{ok: boolean; message: string}>;
  syncGmailEmails: (options?: {rescan?: boolean}) => Promise<{ok: boolean; message: string; needsReauth?: boolean}>;
  loadOriginalEmailHtml: (emailId: string) => Promise<{ok: boolean; message?: string}>;
  loadEmailsFromDb: () => Promise<void>;
  connectMailbox: (provider: 'gmail' | 'outlook', email: string) => void;
  disconnectMailbox: () => void;
  clearEmailError: () => void;
  unlockVault: (pin: string) => boolean;
  lockVault: () => void;
  updateVaultPin: (currentPin: string, nextPin: string) => {ok: boolean; message: string};
  addCustomEmailCheck: (sender: string, subject: string, fullBody: string) => Promise<{ok: boolean; email?: EmailMessage; error?: string}>;
  importAndAnalyzeEmails: (rawBatch: string) => Promise<{
    ok: boolean;
    added: number;
    important: number;
    spam: number;
    message: string;
  }>;
  analyzeAllEmails: (overrideEmails?: EmailMessage[]) => Promise<{
    ok: boolean;
    analyzed: number;
    important: number;
    spam: number;
    engine: 'gemini' | 'local-rules';
    message: string;
  }>;
  analyzeSingleEmail: (id: string) => Promise<{ok: boolean; message: string}>;
  markEmailAsSpam: (id: string) => void;
  markEmailAsAuthentic: (id: string) => void;
  deleteEmail: (id: string) => Promise<{ok: boolean; message: string}>;
  clearSpamEmails: () => Promise<{ok: boolean; deleted: number}>;
  toggleEmailRead: (id: string) => void;
  toggleEmailImportant: (id: string) => void;
  renameEmailCategory: (categoryId: string, nextName: string) => void;

  // Location & Local News
  newsMeta: NewsFeedMeta | null;
  isNewsLoading: boolean;
  saveLocation: (loc: Partial<UserLocation>) => Promise<void>;
  detectGpsLocation: () => Promise<{ok: boolean; message: string; accuracyMeters?: number | null; location?: UserLocation}>;
  refreshLocalNews: (overrideLoc?: UserLocation, options?: {force?: boolean}) => Promise<void>;
  markNewsRead: (id: string) => void;
  saveNewsToJournal: (item: LocalNewsItem) => void;

  // Companion
  isCompanionStreaming: boolean;
  askCompanion: (question: string, options?: {useWebSearch?: boolean}) => Promise<void>;
  stopCompanionStream: () => void;
  clearCompanionChat: () => void;

  // Caregiver Contacts
  addContact: (c: Omit<Contact, 'id'>) => void;
  removeContact: (id: string) => void;

  // Cloud Sync & Encrypted Backup
  runEncryptedBackup: () => Promise<{ok: boolean; message: string}>;
  syncWorkspaceNow: () => Promise<{ok: boolean; message: string}>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({children}: {children: React.ReactNode}) {
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(() => loadWorkspace());
  // Auth session lives strictly in memory — never written to localStorage/sessionStorage
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [authProviders, setAuthProviders] = useState<AuthProviderInfo | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('Today');
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isAnalyzingEmails, setIsAnalyzingEmails] = useState(false);
  const [isSyncingGmail, setIsSyncingGmail] = useState(false);
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);
  const [gmailConnected, setGmailConnected] = useState<boolean>(() => Boolean(getGoogleAccessToken()));
  const [gmailNeedsReauth, setGmailNeedsReauth] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [lastEmailAnalysisAt, setLastEmailAnalysisAt] = useState<string | null>(null);
  const clearEmailError = useCallback(() => setEmailError(null), []);
  const [newsMeta, setNewsMeta] = useState<NewsFeedMeta | null>(null);
  const [isNewsLoading, setIsNewsLoading] = useState(false);
  const autoNewsFetchedRef = useRef(false);
  const [isCompanionStreaming, setIsCompanionStreaming] = useState(false);
  const companionAbortRef = useRef<AbortController | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  useEffect(() => {
    fetch('/v1/auth/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: AuthProviderInfo | null) => {
        if (d) setAuthProviders(d);
      })
      .catch(() => {});
  }, []);

  const isManualLoginRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let cookieRestored = false;

    const tryRestoreFromCookie = async (): Promise<boolean> => {
      try {
        const res = await fetch('/v1/auth/me', {
          credentials: 'include',
          headers: {'X-Requested-With': 'Day-to-Dech'},
        });
        if (!res.ok) return false;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return false;
        const data = (await res.json()) as AuthSession;
        if (!cancelled && data?.user && data?.accessToken) {
          cookieRestored = true;
          setSession({
            user: data.user,
            accessToken: data.accessToken,
            refreshToken: data.refreshToken || '',
            expiresAt: data.expiresAt,
          });
          setIsCheckingAuth(false);
          return true;
        }
      } catch {
        // Offline or server unavailable
      }
      return false;
    };

    // Restore immediately from HttpOnly DB session cookie (works for both password & Google accounts)
    const cookiePromise = tryRestoreFromCookie();

    const unsubscribe = initGoogleAuth(
      async (_user, idToken, accessToken) => {
        if (isManualLoginRef.current) {
          if (!cancelled) setIsCheckingAuth(false);
          return;
        }
        await cookiePromise;
        if (cookieRestored) {
          if (!cancelled) setIsCheckingAuth(false);
          return;
        }
        try {
          const apiRes = await fetch('/v1/auth/google-session', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Day-to-Dech',
            },
            body: JSON.stringify({
              idToken,
              ...(accessToken ? {accessToken} : {}),
            }),
          });
          if (apiRes.ok && (apiRes.headers.get('content-type') || '').includes('application/json')) {
            const data = (await apiRes.json()) as AuthSession;
            if (!cancelled && data?.user && data?.accessToken) {
              setSession({
                user: data.user,
                accessToken: data.accessToken,
                refreshToken: data.refreshToken || '',
                expiresAt: data.expiresAt,
              });
              if (accessToken && consumePendingGmailRedirect()) {
                setGmailConnected(true);
                setGmailNeedsReauth(false);
              }
              setIsCheckingAuth(false);
              return;
            }
          }
        } catch {
          // Already checked cookie above
        }
        if (!cancelled) setIsCheckingAuth(false);
      },
      async () => {
        await cookiePromise;
        if (!cancelled) setIsCheckingAuth(false);
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: ResolvedTheme =
    workspace.themeMode === 'system' ? (systemDark ? 'dark' : 'light') : workspace.themeMode;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
      } catch {
        // Storage unavailable
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [workspace]);

  const showToast = useCallback((message: string, undo?: () => void) => {
    setToast({id: makeId('tst'), message, undo});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const dismissToast = useCallback(() => setToast(null), []);
  const navigate = useCallback((tab: TabKey) => setActiveTab(tab), []);

  const insights = useMemo(
    () =>
      buildInsightDataset({
        sessions: workspace.sessions,
        habits: workspace.habits,
        adherence: workspace.events,
      }),
    [workspace.sessions, workspace.habits, workspace.events],
  );

  const registerAccount = useCallback(
    async (params: {name: string; password: string; confirmPassword: string}) => {
      isManualLoginRef.current = true;
      try {
        const apiRes = await fetch('/v1/auth/register', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Day-to-Dech',
          },
          body: JSON.stringify({
            name: params.name,
            password: params.password,
            confirmPassword: params.confirmPassword,
          }),
        });
        const ct = apiRes.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          return {
            ok: false,
            error:
              'Backend server is not running on this host. Deploy the full site with Render, Railway, or AI Studio Publish to enable accounts.',
          };
        }
        const data = (await apiRes.json()) as AuthSession & {error?: string};
        if (!apiRes.ok) {
          return {ok: false, error: data.error || 'Could not create account.'};
        }
        setSession({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken || '',
          expiresAt: data.expiresAt,
        });
        setActiveTab('Today');
        return {ok: true};
      } catch {
        return {ok: false, error: 'Unable to reach the server. Please try again.'};
      } finally {
        isManualLoginRef.current = false;
      }
    },
    [],
  );

  const loginWithPassword = useCallback(async (params: {name: string; password: string}) => {
    isManualLoginRef.current = true;
    try {
      const apiRes = await fetch('/v1/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Day-to-Dech',
        },
        body: JSON.stringify({
          name: params.name,
          password: params.password,
        }),
      });
      const ct = apiRes.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        return {
          ok: false,
          error:
            'Backend server is not running on this host. Deploy the full site with Render, Railway, or AI Studio Publish to enable sign-in.',
        };
      }
      const data = (await apiRes.json()) as AuthSession & {error?: string};
      if (!apiRes.ok) {
        return {ok: false, error: data.error || 'Incorrect name or password.'};
      }
      setSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken || '',
        expiresAt: data.expiresAt,
      });
      setActiveTab('Today');
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach the server. Please try again.'};
    } finally {
      isManualLoginRef.current = false;
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    isManualLoginRef.current = true;
    try {
      const googleRes = await signInWithGoogle();
      if (googleRes.redirected) {
        return {ok: true};
      }
      const apiRes = await fetch('/v1/auth/google-session', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Day-to-Dech',
        },
        body: JSON.stringify({
          ...(googleRes.accessToken ? {accessToken: googleRes.accessToken} : {}),
          idToken: googleRes.idToken,
        }),
      });
      const ct = apiRes.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        return {
          ok: false,
          error:
            'Backend server is not running on this host. Deploy the full site with Render, Railway, or AI Studio Publish to enable Google sign-in.',
        };
      }
      const data = (await apiRes.json()) as AuthSession & {error?: string};
      if (!apiRes.ok) {
        return {ok: false, error: data.error || 'Could not verify Google sign-in.'};
      }
      setSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: data.expiresAt,
      });
      setActiveTab('Today');
      return {ok: true};
    } catch (err: unknown) {
      return {ok: false, error: formatGoogleAuthError(err, 'signin')};
    } finally {
      isManualLoginRef.current = false;
    }
  }, []);

  const signOut = useCallback(async () => {
    const token = session?.accessToken;
    try {
      await fetch('/v1/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'Day-to-Dech',
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
      });
    } catch {
      // Proceed with local sign-out even if offline
    }
    await signOutGoogle();
    setGmailConnected(false);
    setGmailNeedsReauth(false);
    setEmailError(null);
    setSession(null);
    setWorkspace((prev) => ({
      ...prev,
      emailVault: {...prev.emailVault, locked: true},
    }));
  }, [session?.accessToken]);

  const setThemeMode = useCallback((themeMode: ThemeMode) => {
    setWorkspace((prev) => ({...prev, themeMode}));
  }, []);

  const setBackdropScene = useCallback((backdropScene: BackdropScene) => {
    setWorkspace((prev) => ({...prev, backdropScene}));
  }, []);

  const setDraft = useCallback(<K extends keyof UnsavedDrafts>(key: K, value: UnsavedDrafts[K]) => {
    setWorkspace((prev) => ({...prev, drafts: {...prev.drafts, [key]: value}}));
  }, []);

  const startSession = useCallback((category: TaskCategory) => {
    const newSess: WorkSession = {
      id: makeId('sess'),
      category,
      startedAt: new Date().toISOString(),
      minutes: 0,
    };
    setWorkspace((prev) => ({...prev, activeSession: newSess, lastFocusCategory: category}));
  }, []);

  const stopSession = useCallback(() => {
    setWorkspace((prev) => {
      if (!prev.activeSession) return prev;
      const elapsedMin = Math.max(
        1,
        Math.round((Date.now() - new Date(prev.activeSession.startedAt).getTime()) / 60_000),
      );
      const finished: WorkSession = {
        ...prev.activeSession,
        endedAt: new Date().toISOString(),
        minutes: elapsedMin,
      };
      return {
        ...prev,
        activeSession: null,
        sessions: [finished, ...prev.sessions],
      };
    });
  }, []);

  const quickLog = useCallback((category: TaskCategory) => {
    const hid = makeId('hab');
    const entry: HabitLog = {id: hid, category, at: new Date().toISOString(), source: 'quick'};
    setWorkspace((prev) => ({...prev, habits: [entry, ...prev.habits]}));
    return hid;
  }, []);

  const undoHabitLog = useCallback((habitId: string) => {
    setWorkspace((prev) => ({...prev, habits: prev.habits.filter((h) => h.id !== habitId)}));
  }, []);

  const addNote = useCallback((category: TaskCategory, body: string) => {
    const clean = body.trim();
    if (!clean) return;
    const note: Note = {id: makeId('note'), category, body: clean, at: new Date().toISOString()};
    setWorkspace((prev) => ({...prev, notes: [note, ...prev.notes]}));
  }, []);

  const addReminder = useCallback((r: Omit<Reminder, 'id'>) => {
    const newRem: Reminder = {...r, id: makeId('rem')};
    setWorkspace((prev) => ({...prev, reminders: [newRem, ...prev.reminders]}));
  }, []);

  const toggleReminder = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? {...r, enabled: !r.enabled} : r)),
    }));
  }, []);

  const fireReminderNow = useCallback((id: string) => {
    setWorkspace((prev) => {
      const rem = prev.reminders.find((r) => r.id === id);
      if (!rem) return prev;
      const now = new Date().toISOString();
      const evt: AdherenceEvent = {
        id: makeId('evt'),
        reminderId: rem.id,
        title: rem.title,
        category: rem.category,
        tier: rem.tier,
        firedAt: now,
        resolvedAt: null,
        choice: null,
        escalationLevel: 0,
      };
      return {
        ...prev,
        events: [evt, ...prev.events],
        notifications: [
          {
            id: makeId('ntf'),
            title: `Reminder due: ${rem.title}`,
            body: `Priority: ${rem.tier} — open Alerts to mark done, snooze, or skip.`,
            category: 'reminder',
            priority: rem.tier,
            deepLink: 'daytodech://alerts',
            readAt: null,
            createdAt: now,
          },
          ...prev.notifications,
        ],
      };
    });
  }, []);

  const resolveAlert = useCallback(
    (eventId: string, choice: AdherenceChoice, reason?: string) => {
      const now = new Date().toISOString();
      setWorkspace((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === eventId ? {...e, choice, reason: reason ?? null, resolvedAt: now} : e,
        ),
      }));
    },
    [],
  );

  const reopenAlert = useCallback((eventId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === eventId ? {...e, choice: null, reason: null, resolvedAt: null} : e,
      ),
    }));
  }, []);

  const escalateAlert = useCallback((eventId: string) => {
    setWorkspace((prev) => {
      const target = prev.events.find((e) => e.id === eventId);
      if (!target) return prev;
      const nextLevel = Math.min(2, (target.escalationLevel ?? 0) + 1);
      const caregiver = prev.contacts.find((c) => c.notifyOnCritical) ?? prev.contacts[0];
      const now = new Date().toISOString();
      const extraLog =
        nextLevel === 2 && caregiver
          ? [
              {
                id: makeId('sos'),
                contactName: caregiver.name,
                message: `Escalation triggered for "${target.title}"`,
                at: now,
              },
              ...prev.mobileAlertsLog,
            ]
          : prev.mobileAlertsLog;
      return {
        ...prev,
        events: prev.events.map((e) =>
          e.id === eventId ? {...e, escalationLevel: nextLevel} : e,
        ),
        mobileAlertsLog: extraLog,
      };
    });
  }, []);

  const dispatchCaregiverCheckin = useCallback((note?: string) => {
    setWorkspace((prev) => {
      const caregiver = prev.contacts.find((c) => c.notifyOnCritical) ?? prev.contacts[0];
      const loc =
        typeof prev.userLocation.latitude === 'number'
          ? `GPS (${prev.userLocation.latitude.toFixed(4)}, ${prev.userLocation.longitude?.toFixed(4)})`
          : prev.userLocation.city || 'Location not set';
      const now = new Date().toISOString();
      return {
        ...prev,
        mobileAlertsLog: [
          {
            id: makeId('sos'),
            contactName: caregiver?.name ?? 'Trusted Contact',
            message: note?.trim() || `Safe check-in logged · ${loc}`,
            at: now,
          },
          ...prev.mobileAlertsLog,
        ],
        notifications: [
          {
            id: makeId('ntf'),
            title: 'Caregiver check-in logged',
            body: `Recorded for ${caregiver?.name ?? 'Trusted Contact'} (${loc}).`,
            category: 'security',
            priority: 'important',
            deepLink: 'daytodech://alerts',
            readAt: null,
            createdAt: now,
          },
          ...prev.notifications,
        ],
      };
    });
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? {...n, readAt: now} : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.readAt ? n : {...n, readAt: now})),
    }));
  }, []);

  const setNotificationPrefs = useCallback((prefs: Partial<NotificationPrefs>) => {
    setWorkspace((prev) => ({
      ...prev,
      notificationPrefs: {...prev.notificationPrefs, ...prefs},
    }));
  }, []);

  const setQuietHours = useCallback((qh: Partial<QuietHours>) => {
    setWorkspace((prev) => ({...prev, quietHours: {...prev.quietHours, ...qh}}));
  }, []);

  const buildAuthHeaders = useCallback(
    (extra?: Record<string, string>) => ({
      'Content-Type': 'application/json',
      'X-Requested-With': 'Day-to-Dech',
      ...(session?.accessToken ? {Authorization: `Bearer ${session.accessToken}`} : {}),
      ...(extra ?? {}),
    }),
    [session?.accessToken],
  );

  const normalizeDbEmailList = useCallback(
    (incoming: EmailMessage[], categories: EmailCategory[]): EmailMessage[] => {
      const cats = ensureSpamCategory(categories);
      return incoming.map((e) => {
        const key = normalizeCategoryKey(
          e.categoryKey ?? cats.find((c) => c.id === e.categoryId)?.stableKey,
        );
        return {
          ...e,
          categoryKey: key,
          categoryId: `cat-${key}`,
          priority: priorityFromEmail(e),
        };
      });
    },
    [],
  );

  const loadEmailsFromDb = useCallback(async () => {
    if (!session?.accessToken) return;
    setIsLoadingEmails(true);
    try {
      const res = await fetch('/v1/emails', {
        credentials: 'include',
        headers: {
          'X-Requested-With': 'Day-to-Dech',
          Authorization: `Bearer ${session.accessToken}`,
        },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {emails?: EmailMessage[]};
      if (Array.isArray(data.emails)) {
        setWorkspace((prev) => {
          const cats = ensureSpamCategory(prev.emailCategories, session.user.id);
          const dbEmails = normalizeDbEmailList(data.emails!, cats);
          const gmailEmail = dbEmails.find((m) => m.accountEmail)?.accountEmail;
          return {
            ...prev,
            emailCategories: cats,
            emails: dbEmails,
            digest: buildDigest(dbEmails, cats),
            account:
              prev.account ??
              (gmailEmail
                ? {
                    id: `acc_gmail_${session.user.id}`,
                    userId: session.user.id,
                    provider: 'gmail',
                    email: gmailEmail,
                    lastSyncedAt: dbEmails[0]?.analyzedAt ?? new Date().toISOString(),
                  }
                : prev.account),
          };
        });
      }
    } catch {
      // Preserve last loaded state if offline
    } finally {
      setIsLoadingEmails(false);
    }
  }, [normalizeDbEmailList, session?.accessToken, session?.user.id]);

  // Load persisted analyzed emails from SQLite when the user session starts
  useEffect(() => {
    if (session?.accessToken) {
      void loadEmailsFromDb();
    }
  }, [loadEmailsFromDb, session?.accessToken]);

  const applyAnalysisToEmail = useCallback(
    (
      msg: EmailMessage,
      analysis: EmailAnalysisResult & {id?: string},
      categories: EmailCategory[],
    ): EmailMessage => {
      const cats = ensureSpamCategory(categories);
      const isFake = analysis.verdict === 'fake_spam' || normalizeCategoryKey(analysis.categoryKey) === 'spam';
      const catKey = isFake ? 'spam' : normalizeCategoryKey(analysis.categoryKey);
      const cat = cats.find((c) => normalizeCategoryKey(c.stableKey) === catKey);
      const fullBody = msg.body ?? msg.snippet;
      const priority = isFake ? 'Low' : analysis.priority ?? priorityFromEmail({
        priority: undefined,
        importanceTier: analysis.importanceTier,
        importanceScore: analysis.importanceScore,
        verdict: analysis.verdict,
      });
      return {
        ...msg,
        body: fullBody,
        categoryId: cat?.id ?? `cat-${catKey}`,
        categoryKey: catKey,
        confidence: analysis.confidence,
        needsReview: isFake ? false : analysis.needsReview,
        verdict: isFake ? 'fake_spam' : analysis.verdict,
        trustScore: analysis.trustScore,
        spamSignals: analysis.spamSignals,
        isImportant: isFake ? false : analysis.isImportant,
        priority,
        importanceScore: isFake ? Math.min(analysis.importanceScore, 15) : analysis.importanceScore,
        importanceTier: isFake ? 'low' : analysis.importanceTier,
        importanceReason: analysis.importanceReason || undefined,
        urgentSignals: isFake ? [] : analysis.urgentSignals ?? [],
        estimatedMinutes: analysis.estimatedMinutes,
        estimatedDuration: analysis.estimatedDuration,
        deadline: analysis.deadline || null,
        summary: analysis.summary || msg.snippet,
        recommendedAction: analysis.recommendedAction,
        analysisEngine: analysis.engine,
        analyzedAt: new Date().toISOString(),
      };
    },
    [],
  );

  const syncGmailEmails = useCallback(
    async (options?: {rescan?: boolean}) => {
      const token = getGoogleAccessToken();
      if (!token) {
        setGmailConnected(false);
        setGmailNeedsReauth(true);
        const msg = 'Connect your Gmail account to read and analyze new emails.';
        setEmailError(msg);
        return {ok: false, message: msg, needsReauth: true};
      }
      if (!session?.accessToken) {
        const msg = 'Please sign in first to sync Gmail emails.';
        setEmailError(msg);
        return {ok: false, message: msg};
      }

      setIsSyncingGmail(true);
      setEmailError(null);
      try {
        const res = await fetch('/v1/emails/sync-gmail', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders({'X-Gmail-Access-Token': token}),
          body: JSON.stringify({maxResults: 15, rescan: Boolean(options?.rescan)}),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          code?: string;
          accountEmail?: string;
          fetchedFromGmail?: number;
          newlyAnalyzed?: number;
          skippedExisting?: number;
          emails?: EmailMessage[];
          syncedAt?: string;
        };

        if (!res.ok) {
          const needsReauth =
            res.status === 401 ||
            data.code === 'GMAIL_AUTH_REQUIRED' ||
            data.code === 'GMAIL_SCOPE_REQUIRED';
          if (needsReauth) {
            clearGoogleAccessToken();
            setGmailConnected(false);
            setGmailNeedsReauth(true);
          }
          const errMsg = data.error || 'Failed to sync Gmail emails.';
          setEmailError(errMsg);
          return {ok: false, message: errMsg, needsReauth};
        }

        setGmailConnected(true);
        setGmailNeedsReauth(false);
        const now = data.syncedAt ?? new Date().toISOString();
        setLastEmailAnalysisAt(now);
        setWorkspace((prev) => {
          const cats = ensureSpamCategory(prev.emailCategories, session.user.id);
          const nextEmails = Array.isArray(data.emails)
            ? normalizeDbEmailList(data.emails, cats)
            : prev.emails;
          return {
            ...prev,
            emailCategories: cats,
            emails: nextEmails,
            digest: buildDigest(nextEmails, cats),
            account: {
              id: prev.account?.id ?? makeId('acc'),
              userId: session.user.id,
              provider: 'gmail',
              email: data.accountEmail || prev.account?.email || session.user.email || 'Gmail',
              lastSyncedAt: now,
            },
            emailVault: {...prev.emailVault, locked: false},
          };
        });

        const newly = data.newlyAnalyzed ?? 0;
        const skipped = data.skippedExisting ?? 0;
        const message =
          newly > 0
            ? `Synced ${newly} new Gmail message${newly === 1 ? '' : 's'} with AI classification.`
            : skipped > 0
              ? `Inbox up to date (${skipped} already analyzed).`
              : 'Connected to Gmail — no inbox messages found.';
        return {ok: true, message};
      } catch {
        const errMsg = 'Unable to reach the server while syncing Gmail.';
        setEmailError(errMsg);
        return {ok: false, message: errMsg};
      } finally {
        setIsSyncingGmail(false);
      }
    },
    [buildAuthHeaders, normalizeDbEmailList, session?.accessToken, session?.user.email, session?.user.id],
  );

  const connectGmailAndSync = useCallback(
    async (preferredEmail?: string) => {
      setEmailError(null);
      try {
        const conn = await connectGmailAccess(preferredEmail);
        if (conn.redirected) {
          return {ok: true, message: 'Redirecting to Google to connect Gmail…'};
        }
        setGmailConnected(true);
        setGmailNeedsReauth(false);
        const userId = session?.user.id ?? 'user_local';
        setWorkspace((prev) => {
          const cats = ensureSpamCategory(prev.emailCategories, userId);
          return {
            ...prev,
            emailCategories: cats,
            account: {
              id: makeId('acc'),
              userId,
              provider: 'gmail',
              email: conn.email,
              lastSyncedAt: new Date().toISOString(),
            },
            emailVault: {...prev.emailVault, locked: false},
          };
        });
        const syncRes = await syncGmailEmails();
        return syncRes;
      } catch (err: unknown) {
        const msg = formatGoogleAuthError(err, 'gmail');
        setEmailError(msg);
        return {ok: false, message: msg};
      }
    },
    [session?.user.id, syncGmailEmails],
  );

  const loadOriginalEmailHtml = useCallback(
    async (emailId: string): Promise<{ok: boolean; message?: string}> => {
      const gmailToken = getGoogleAccessToken();
      if (!session?.accessToken) {
        return {ok: false, message: 'Sign in required.'};
      }
      if (!gmailToken) {
        return {ok: false, message: 'Reconnect Gmail to load original formatting and images.'};
      }
      try {
        const res = await fetch(`/v1/emails/${encodeURIComponent(emailId)}/fetch-html`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...buildAuthHeaders(),
            'x-gmail-access-token': gmailToken,
          },
        });
        const data = (await res.json()) as {email?: EmailMessage; error?: string};
        if (!res.ok || !data.email) {
          return {ok: false, message: data.error || 'Could not load original email formatting.'};
        }
        setWorkspace((prev) => {
          const cats = ensureSpamCategory(prev.emailCategories, session.user.id);
          const updated = normalizeDbEmailList([data.email!], cats)[0];
          return {
            ...prev,
            emails: prev.emails.map((item) => (item.id === emailId ? updated : item)),
          };
        });
        return {ok: true};
      } catch {
        return {ok: false, message: 'Network error while loading original email formatting.'};
      }
    },
    [buildAuthHeaders, normalizeDbEmailList, session?.accessToken, session?.user.id],
  );

  const analyzeAllEmails = useCallback(
    async (overrideEmails?: EmailMessage[]) => {
      const targetEmails = overrideEmails ?? workspace.emails;
      if (targetEmails.length === 0) {
        return {
          ok: true,
          analyzed: 0,
          important: 0,
          spam: 0,
          engine: 'gemini' as const,
          message: 'No emails to analyze.',
        };
      }

      setIsAnalyzingEmails(true);
      setEmailError(null);
      try {
        const resultMap = new Map<string, EmailAnalysisResult>();
        let failedError: string | null = null;

        for (let i = 0; i < targetEmails.length; i += 20) {
          const chunk = targetEmails.slice(i, i + 20);
          const res = await fetch('/v1/emails/analyze-batch', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(),
            body: JSON.stringify({
              emails: chunk.map((m) => ({
                id: m.id,
                sender: m.sender,
                subject: m.subject,
                body: m.body ?? m.snippet,
                receivedAt: m.receivedAt,
                source: m.source ?? 'manual',
                gmailMessageId: m.gmailMessageId ?? null,
                threadId: m.threadId ?? null,
                accountEmail: m.accountEmail ?? null,
                read: m.read ?? false,
              })),
            }),
          });
          const data = (await res.json()) as {
            results?: Array<EmailAnalysisResult & {id: string}>;
            error?: string;
          };
          if (!res.ok) {
            failedError = data.error || 'AI classification failed.';
            break;
          }
          if (Array.isArray(data.results)) {
            for (const row of data.results) {
              if (row.id) resultMap.set(row.id, row);
            }
          }
        }

        if (failedError && resultMap.size === 0) {
          setEmailError(failedError);
          return {
            ok: false,
            analyzed: 0,
            important: 0,
            spam: 0,
            engine: 'gemini' as const,
            message: failedError,
          };
        }

        const now = new Date().toISOString();
        let nextSnapshot: EmailMessage[] = [];
        setWorkspace((prev) => {
          const cats = ensureSpamCategory(prev.emailCategories);
          const source = overrideEmails
            ? [
                ...overrideEmails,
                ...prev.emails.filter((old) => !overrideEmails.some((o) => o.id === old.id)),
              ]
            : prev.emails;
          nextSnapshot = source.map((m) => {
            const ai = resultMap.get(m.id);
            return ai ? applyAnalysisToEmail(m, ai, cats) : m;
          });
          return {
            ...prev,
            emailCategories: cats,
            emails: nextSnapshot,
            digest: buildDigest(nextSnapshot, cats),
          };
        });

        setLastEmailAnalysisAt(now);
        const spamCount = nextSnapshot.filter(
          (m) => m.verdict === 'fake_spam' || m.categoryKey === 'spam',
        ).length;
        const importantCount = nextSnapshot.filter(
          (m) => m.isImportant && m.verdict !== 'fake_spam' && m.categoryKey !== 'spam',
        ).length;
        return {
          ok: true,
          analyzed: resultMap.size,
          important: importantCount,
          spam: spamCount,
          engine: 'gemini' as const,
          message: `Analyzed ${resultMap.size} email(s): ${importantCount} important, ${spamCount} spam.`,
        };
      } catch {
        const msg = 'Unable to reach the AI classification backend.';
        setEmailError(msg);
        return {
          ok: false,
          analyzed: 0,
          important: 0,
          spam: 0,
          engine: 'gemini' as const,
          message: msg,
        };
      } finally {
        setIsAnalyzingEmails(false);
      }
    },
    [applyAnalysisToEmail, buildAuthHeaders, workspace.emails],
  );

  const connectMailbox = useCallback(
    (provider: 'gmail' | 'outlook', email: string) => {
      const clean = email.trim() || `user@${provider}.com`;
      const userId = session?.user.id ?? 'user_local';
      setWorkspace((prev) => {
        const cats = ensureSpamCategory(prev.emailCategories, userId);
        return {
          ...prev,
          emailCategories: cats,
          account: {
            id: makeId('acc'),
            userId,
            provider,
            email: clean,
            lastSyncedAt: new Date().toISOString(),
          },
          digest: buildDigest(prev.emails, cats),
          emailVault: {...prev.emailVault, locked: false},
        };
      });
    },
    [session?.user.id],
  );

  const disconnectMailbox = useCallback(() => {
    clearGoogleAccessToken();
    setGmailConnected(false);
    setGmailNeedsReauth(false);
    setEmailError(null);
    setWorkspace((prev) => ({
      ...prev,
      account: null,
      emailVault: {...prev.emailVault, locked: true},
    }));
  }, []);

  const unlockVault = useCallback(
    (pin: string) => {
      const ok = verifyVaultPin(workspace.emailVault, pin);
      if (ok) {
        setWorkspace((prev) => ({...prev, emailVault: {...prev.emailVault, locked: false}}));
      }
      return ok;
    },
    [workspace.emailVault],
  );

  const lockVault = useCallback(() => {
    setWorkspace((prev) => ({...prev, emailVault: {...prev.emailVault, locked: true}}));
  }, []);

  const updateVaultPin = useCallback(
    (currentPin: string, nextPin: string) => {
      if (!verifyVaultPin(workspace.emailVault, currentPin)) {
        return {ok: false, message: 'Current PIN does not match.'};
      }
      const clean = nextPin.trim();
      if (!/^\d{4,8}$/.test(clean)) {
        return {ok: false, message: 'New PIN must be 4 to 8 digits.'};
      }
      setWorkspace((prev) => ({
        ...prev,
        emailVault: {
          ...prev.emailVault,
          pinHash: hashVaultPin(clean),
          pinLength: clean.length,
        },
      }));
      return {ok: true, message: 'Vault PIN updated.'};
    },
    [workspace.emailVault],
  );

  const analyzeSingleEmail = useCallback(
    async (id: string) => {
      const target = workspace.emails.find((m) => m.id === id);
      if (!target) return {ok: false, message: 'Email not found.'};
      setIsAnalyzingEmails(true);
      setEmailError(null);
      try {
        const res = await fetch('/v1/emails/analyze', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            id: target.id,
            sender: target.sender,
            subject: target.subject,
            body: target.body ?? target.snippet,
            receivedAt: target.receivedAt,
            source: target.source ?? 'manual',
          }),
        });
        const data = (await res.json()) as {
          analysis?: EmailAnalysisResult;
          email?: EmailMessage;
          error?: string;
        };
        if (!res.ok || !data.analysis) {
          const errMsg = data.error || 'AI analysis failed.';
          setEmailError(errMsg);
          return {ok: false, message: errMsg};
        }
        setWorkspace((prev) => {
          const cats = ensureSpamCategory(prev.emailCategories);
          const emails = prev.emails.map((m) =>
            m.id === id ? applyAnalysisToEmail(m, data.analysis!, cats) : m,
          );
          return {...prev, emailCategories: cats, emails, digest: buildDigest(emails, cats)};
        });
        setLastEmailAnalysisAt(new Date().toISOString());
        return {
          ok: true,
          message: `Classified as ${data.analysis.categoryKey} · ${data.analysis.priority} priority`,
        };
      } catch {
        const msg = 'Unable to reach AI classification backend.';
        setEmailError(msg);
        return {ok: false, message: msg};
      } finally {
        setIsAnalyzingEmails(false);
      }
    },
    [applyAnalysisToEmail, buildAuthHeaders, workspace.emails],
  );

  const addCustomEmailCheck = useCallback(
    async (sender: string, subject: string, fullBody: string) => {
      const userId = session?.user.id ?? 'user_local';
      const cats = ensureSpamCategory(workspace.emailCategories, userId);
      const cleanBody = fullBody.trim();
      const emailId = makeId('mail');
      const now = new Date().toISOString();

      setIsAnalyzingEmails(true);
      setEmailError(null);
      try {
        const res = await fetch('/v1/emails/analyze', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            id: emailId,
            sender: sender.trim() || 'unknown@sender.com',
            subject: subject.trim() || 'Untitled Message',
            body: cleanBody || subject.trim(),
            receivedAt: now,
            source: 'manual',
          }),
        });
        const data = (await res.json()) as {
          analysis?: EmailAnalysisResult;
          email?: EmailMessage;
          error?: string;
        };
        if (!res.ok || !data.email) {
          const errMsg = data.error || 'Could not analyze this email right now.';
          setEmailError(errMsg);
          return {ok: false, error: errMsg};
        }
        const saved = normalizeDbEmailList([data.email], cats)[0];
        setWorkspace((prev) => {
          const updatedCats = ensureSpamCategory(prev.emailCategories, userId);
          const nextEmails = [saved, ...prev.emails.filter((m) => m.id !== saved.id)];
          return {
            ...prev,
            emailCategories: updatedCats,
            emails: nextEmails,
            digest: buildDigest(nextEmails, updatedCats),
            account: prev.account ?? {
              id: makeId('acc'),
              userId,
              provider: 'gmail',
              email: session?.user.email || 'Manual analysis',
              lastSyncedAt: now,
            },
          };
        });
        setLastEmailAnalysisAt(now);
        return {ok: true, email: saved};
      } catch {
        const errMsg = 'Unable to reach AI classification backend.';
        setEmailError(errMsg);
        return {ok: false, error: errMsg};
      } finally {
        setIsAnalyzingEmails(false);
      }
    },
    [buildAuthHeaders, normalizeDbEmailList, session?.user.email, session?.user.id, workspace.emailCategories],
  );

  const importAndAnalyzeEmails = useCallback(
    async (rawBatch: string) => {
      const userId = session?.user.id ?? 'user_local';
      const cats = ensureSpamCategory(workspace.emailCategories, userId);
      const blocks = rawBatch
        .split(/\n\s*---+\s*\n/)
        .map((b) => b.trim())
        .filter(Boolean);

      if (blocks.length === 0) {
        return {ok: false, added: 0, important: 0, spam: 0, message: 'Paste at least one email.'};
      }

      const parsedNew: EmailMessage[] = blocks.slice(0, 20).map((block) => {
        const lines = block.split('\n');
        let sender = 'unknown@sender.com';
        let subject = '';
        const bodyLines: string[] = [];
        let readingHeaders = true;
        for (const line of lines) {
          if (readingHeaders && /^from\s*:\s*/i.test(line)) {
            sender = line.replace(/^from\s*:\s*/i, '').trim() || sender;
          } else if (readingHeaders && /^subject\s*:\s*/i.test(line)) {
            subject = line.replace(/^subject\s*:\s*/i, '').trim();
          } else if (readingHeaders && !line.trim()) {
            readingHeaders = false;
          } else {
            readingHeaders = false;
            bodyLines.push(line);
          }
        }
        const fullBody = bodyLines.join('\n').trim() || block;
        const resolvedSubject = subject || fullBody.split('\n')[0].slice(0, 80);
        const cls = classifyEmailInput(sender, resolvedSubject, fullBody, cats);
        return {
          id: makeId('mail'),
          userId,
          source: 'manual',
          sender,
          subject: resolvedSubject,
          snippet: fullBody.slice(0, 140) + (fullBody.length > 140 ? '…' : ''),
          body: fullBody,
          receivedAt: new Date().toISOString(),
          read: false,
          ...cls,
        };
      });

      const res = await analyzeAllEmails(parsedNew);
      return {
        ok: res.ok,
        added: parsedNew.length,
        important: res.important,
        spam: res.spam,
        message: res.ok
          ? `Imported & analyzed ${parsedNew.length} email(s). ${res.message}`
          : res.message,
      };
    },
    [analyzeAllEmails, session?.user.id, workspace.emailCategories],
  );

  const patchEmailInDb = useCallback(
    async (id: string, patch: Record<string, unknown>) => {
      if (!session?.accessToken) return;
      try {
        await fetch(`/v1/emails/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify(patch),
        });
      } catch {
        // Keep optimistic UI state
      }
    },
    [buildAuthHeaders, session?.accessToken],
  );

  const markEmailAsSpam = useCallback(
    (id: string) => {
      setWorkspace((prev) => {
        const cats = ensureSpamCategory(prev.emailCategories);
        const emails = prev.emails.map((m) =>
          m.id === id
            ? {
                ...m,
                categoryId: 'cat-spam',
                categoryKey: 'spam' as const,
                verdict: 'fake_spam' as const,
                trustScore: Math.min(m.trustScore ?? 20, 15),
                isImportant: false,
                priority: 'Low' as const,
                needsReview: false,
                importanceTier: 'low' as const,
                importanceScore: 5,
                importanceReason: 'Manually moved to Spam.',
                urgentSignals: [],
                recommendedAction: 'Quarantined in Spam.',
              }
            : m,
        );
        return {...prev, emailCategories: cats, emails, digest: buildDigest(emails, cats)};
      });
      void patchEmailInDb(id, {
        categoryKey: 'spam',
        verdict: 'fake_spam',
        isImportant: false,
        priority: 'Low',
        importanceScore: 5,
        trustScore: 15,
        importanceReason: 'Manually moved to Spam.',
        recommendedAction: 'Quarantined in Spam.',
      });
    },
    [patchEmailInDb],
  );

  const markEmailAsAuthentic = useCallback(
    (id: string) => {
      setWorkspace((prev) => {
        const cats = ensureSpamCategory(prev.emailCategories);
        const emails = prev.emails.map((m) =>
          m.id === id
            ? {
                ...m,
                categoryId: 'cat-personal',
                categoryKey: 'personal' as const,
                verdict: 'authentic' as const,
                trustScore: Math.max(m.trustScore ?? 85, 85),
                spamSignals: [],
                needsReview: true,
                recommendedAction: 'Marked safe — re-analyze to re-classify.',
              }
            : m,
        );
        return {...prev, emailCategories: cats, emails, digest: buildDigest(emails, cats)};
      });
      void patchEmailInDb(id, {
        categoryKey: 'personal',
        verdict: 'authentic',
        trustScore: 85,
        spamSignals: [],
        needsReview: true,
        recommendedAction: 'Marked safe — re-analyze to re-classify.',
      });
    },
    [patchEmailInDb],
  );

  const deleteEmail = useCallback(
    async (id: string) => {
      setWorkspace((prev) => {
        const next = prev.emails.filter((m) => m.id !== id);
        return {...prev, emails: next, digest: buildDigest(next, prev.emailCategories)};
      });
      if (session?.accessToken) {
        try {
          await fetch(`/v1/emails/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(),
          });
        } catch {
          return {ok: false, message: 'Removed locally; could not sync delete to server.'};
        }
      }
      return {ok: true, message: 'Email removed from dashboard.'};
    },
    [buildAuthHeaders, session?.accessToken],
  );

  const clearSpamEmails = useCallback(async () => {
    let localRemoved = 0;
    setWorkspace((prev) => {
      const cats = ensureSpamCategory(prev.emailCategories);
      const kept = prev.emails.filter((m) => {
        const isSpam =
          m.verdict === 'fake_spam' ||
          normalizeCategoryKey(m.categoryKey ?? cats.find((c) => c.id === m.categoryId)?.stableKey) === 'spam';
        if (isSpam) localRemoved += 1;
        return !isSpam;
      });
      return {...prev, emailCategories: cats, emails: kept, digest: buildDigest(kept, cats)};
    });
    if (session?.accessToken) {
      try {
        const res = await fetch('/v1/emails/spam', {
          method: 'DELETE',
          credentials: 'include',
          headers: buildAuthHeaders(),
        });
        if (res.ok) {
          const data = (await res.json()) as {deleted?: number};
          return {ok: true, deleted: data.deleted ?? localRemoved};
        }
      } catch {
        return {ok: false, deleted: localRemoved};
      }
    }
    return {ok: true, deleted: localRemoved};
  }, [buildAuthHeaders, session?.accessToken]);

  const toggleEmailRead = useCallback(
    (id: string) => {
      const target = workspace.emails.find((e) => e.id === id);
      const nextRead = !(target?.read ?? false);
      setWorkspace((prev) => ({
        ...prev,
        emails: prev.emails.map((e) => (e.id === id ? {...e, read: nextRead} : e)),
      }));
      void patchEmailInDb(id, {read: nextRead});
    },
    [patchEmailInDb, workspace.emails],
  );

  const toggleEmailImportant = useCallback(
    (id: string) => {
      const target = workspace.emails.find((e) => e.id === id);
      const nextImp = !(target?.isImportant ?? false);
      setWorkspace((prev) => {
        const emails = prev.emails.map((e) =>
          e.id === id ? {...e, isImportant: nextImp} : e,
        );
        return {...prev, emails, digest: buildDigest(emails, prev.emailCategories)};
      });
      void patchEmailInDb(id, {isImportant: nextImp});
    },
    [patchEmailInDb, workspace.emails],
  );

  const renameEmailCategory = useCallback((categoryId: string, nextName: string) => {
    const clean = nextName.trim();
    if (!clean) return;
    setWorkspace((prev) => {
      const emailCategories = prev.emailCategories.map((c) =>
        c.id === categoryId ? {...c, name: clean} : c,
      );
      return {...prev, emailCategories, digest: buildDigest(prev.emails, emailCategories)};
    });
  }, []);

  const refreshLocalNews = useCallback(
    async (overrideLoc?: UserLocation, options?: {force?: boolean}) => {
      const loc = overrideLoc ?? workspace.userLocation;
      const area = loc.neighborhood || loc.city || '';
      const city = loc.city || area;
      const district = loc.district || '';
      const stateName = loc.state || '';
      const qs = new URLSearchParams();
      if (area) qs.set('area', area);
      if (city) qs.set('city', city);
      if (district) qs.set('district', district);
      if (stateName) qs.set('state', stateName);
      if (loc.countryCode) qs.set('countryCode', loc.countryCode);
      if (typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
        qs.set('lat', String(loc.latitude));
        qs.set('lon', String(loc.longitude));
      }
      if (options?.force) qs.set('force', '1');

      setIsNewsLoading(true);
      try {
        const res = await fetch(`/v1/news/local?${qs.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as {
            items?: LocalNewsItem[];
            meta?: NewsFeedMeta;
          };
          if (Array.isArray(data.items) && data.items.length > 0) {
            setWorkspace((prev) => ({...prev, localNews: data.items!}));
            if (data.meta) setNewsMeta(data.meta);
            setIsNewsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }
      setIsNewsLoading(false);
      setWorkspace((prev) => ({
        ...prev,
        localNews:
          prev.localNews.some((item) => item.isLive)
            ? prev.localNews
            : createFallbackLocalNews(loc),
      }));
    },
    [workspace.userLocation],
  );

  // Automatically replace legacy template headlines with live web news on first mount
  useEffect(() => {
    if (autoNewsFetchedRef.current) return;
    autoNewsFetchedRef.current = true;
    const hasLive = workspace.localNews.some((n) => n.isLive === true);
    if (!hasLive) {
      void refreshLocalNews(workspace.userLocation, {force: false});
    }
  }, [refreshLocalNews, workspace.localNews, workspace.userLocation]);

  const saveLocation = useCallback(
    async (loc: Partial<UserLocation>) => {
      const merged: UserLocation = {
        ...workspace.userLocation,
        ...loc,
        fixSource: loc.fixSource ?? 'manual',
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({...prev, userLocation: merged}));
      await refreshLocalNews(merged, {force: true});
    },
    [refreshLocalNews, workspace.userLocation],
  );

  const detectGpsLocation = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return {ok: false, message: 'Geolocation is unavailable in this browser.'};
    }

    // Multi-sample watchPosition refinement: keeps the lowest accuracy-radius reading
    const bestSample = await new Promise<{
      ok: true;
      pos: GeolocationPosition;
      sampleCount: number;
    } | {
      ok: false;
      denied: boolean;
    }>((resolve) => {
      let best: GeolocationPosition | null = null;
      let samples = 0;
      let settled = false;
      let watchId = -1;
      let stopTimer: number | null = null;

      const finish = (result: {ok: true; pos: GeolocationPosition; sampleCount: number} | {ok: false; denied: boolean}) => {
        if (settled) return;
        settled = true;
        if (stopTimer !== null) window.clearTimeout(stopTimer);
        if (watchId !== -1) {
          try {
            navigator.geolocation.clearWatch(watchId);
          } catch {
            // ignore
          }
        }
        resolve(result);
      };

      stopTimer = window.setTimeout(() => {
        if (best) {
          finish({ok: true, pos: best, sampleCount: samples});
        } else {
          finish({ok: false, denied: false});
        }
      }, 7500);

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          samples += 1;
          if (!best || pos.coords.accuracy < best.coords.accuracy) {
            best = pos;
          }
          // Stop early once we have a high-accuracy GNSS lock
          if (pos.coords.accuracy <= 8 || (samples >= 2 && pos.coords.accuracy <= 18)) {
            finish({ok: true, pos: best, sampleCount: samples});
          }
        },
        (err) => {
          if (best) {
            finish({ok: true, pos: best, sampleCount: samples});
            return;
          }
          finish({ok: false, denied: err.code === 1});
        },
        {enableHighAccuracy: true, timeout: 12_000, maximumAge: 0},
      );
    });

    if (!bestSample.ok) {
      setWorkspace((prev) => ({
        ...prev,
        userLocation: {
          ...prev.userLocation,
          permissionStatus: bestSample.denied ? 'denied' : 'unavailable',
        },
      }));
      return {
        ok: false,
        message: bestSample.denied
          ? 'Location permission denied. Enter your city manually.'
          : 'Unable to acquire GPS fix. Enter your city manually.',
      };
    }

    const {pos, sampleCount} = bestSample;
    const latitude = pos.coords.latitude;
    const longitude = pos.coords.longitude;
    const accuracyMeters = Math.max(1, Math.round(pos.coords.accuracy));
    const accuracyTier = classifyGpsAccuracy(accuracyMeters).tier;
    const altitudeMeters =
      typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
        ? Math.round(pos.coords.altitude * 10) / 10
        : null;
    const speedMps =
      typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
        ? Math.round(pos.coords.speed * 10) / 10
        : null;
    const headingDeg =
      typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading) && pos.coords.heading >= 0
        ? Math.round(pos.coords.heading)
        : null;

    let extra: Partial<UserLocation> = {};
    try {
      const revRes = await fetch(
        `/v1/location/reverse?lat=${encodeURIComponent(latitude.toFixed(6))}&lon=${encodeURIComponent(
          longitude.toFixed(6),
        )}`,
      );
      if (revRes.ok) {
        const geo = (await revRes.json()) as {
          streetAddress?: string;
          neighborhood?: string;
          city?: string;
          district?: string;
          state?: string;
          country?: string;
          countryCode?: string;
          postalCode?: string;
          displayName?: string;
          source?: string;
        };
        extra = {
          streetAddress: geo.streetAddress || '',
          neighborhood: geo.neighborhood || '',
          city: geo.city || '',
          district: geo.district || geo.city || '',
          state: geo.state || '',
          country: geo.country || '',
          countryCode: geo.countryCode || '',
          postalCode: geo.postalCode || '',
          displayName: geo.displayName || '',
          geocodeSource: geo.source || '',
        };
      }
    } catch {
      // Coordinates and accuracy telemetry still preserved
    }

    const nextLoc: UserLocation = {
      ...workspace.userLocation,
      ...extra,
      latitude,
      longitude,
      accuracyMeters,
      accuracyTier,
      altitudeMeters,
      speedMps,
      headingDeg,
      sampleCount,
      fixSource: accuracyMeters <= 60 ? 'gps' : 'network',
      gpsEnabled: true,
      permissionStatus: 'granted',
      updatedAt: new Date().toISOString(),
    };

    setWorkspace((prev) => ({...prev, userLocation: nextLoc}));
    await refreshLocalNews(nextLoc, {force: true});

    const label = nextLoc.neighborhood || nextLoc.city || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
    return {
      ok: true,
      accuracyMeters,
      location: nextLoc,
      message: `GPS locked: ${label} (±${accuracyMeters} m · ${sampleCount} ${sampleCount === 1 ? 'sample' : 'samples'})`,
    };
  }, [refreshLocalNews, workspace.userLocation]);

  const markNewsRead = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      localNews: prev.localNews.map((n) => (n.id === id ? {...n, read: true} : n)),
    }));
  }, []);

  const saveNewsToJournal = useCallback((item: LocalNewsItem) => {
    setWorkspace((prev) => ({
      ...prev,
      localNews: prev.localNews.map((n) =>
        n.id === item.id ? {...n, savedToJournal: true} : n,
      ),
      notes: [
        {
          id: makeId('note'),
          category: 'focus',
          body: `[Briefing] ${item.title} — ${item.summary}`,
          at: new Date().toISOString(),
        },
        ...prev.notes,
      ],
    }));
  }, []);

  const stopCompanionStream = useCallback(() => {
    companionAbortRef.current?.abort();
    companionAbortRef.current = null;
    setIsCompanionStreaming(false);
  }, []);

  const askCompanion = useCallback(
    async (question: string, options?: {useWebSearch?: boolean}) => {
      const clean = question.trim();
      if (!clean) return;
      companionAbortRef.current?.abort();
      const controller = new AbortController();
      companionAbortRef.current = controller;

      const userMsg: CompanionMessage = {
        id: makeId('cmp'),
        role: 'user',
        text: clean,
        createdAt: new Date().toISOString(),
        engine: 'companion-local',
      };
      const assistantId = makeId('cmp');
      const priorHistory = workspace.companionMessages
        .slice(-6)
        .map((m) => ({role: m.role, text: m.text.slice(0, 800)}));

      setWorkspace((prev) => ({
        ...prev,
        companionMessages: [...prev.companionMessages, userMsg],
      }));

      // Only compute & send workspace context when the question references the user's workspace
      const isWorkspaceTopic =
        /(email|mail|inbox|bill|spam|vault|alert|reminder|focus|streak|habit|note|news|weather|local|location|today|priorit|service|setting|my |i have|schedule|deadline)/i.test(
          clean,
        );

      const pendingEvents = isWorkspaceTopic ? workspace.events.filter((e) => !e.choice) : [];
      const localCtx = {
        pendingEvents: workspace.events.filter((e) => !e.choice),
        emails: workspace.emails,
        vaultLocked: workspace.emailVault.locked,
        localNews: workspace.localNews,
        userLocation: workspace.userLocation,
        streak: insights.streak,
        completionRate: insights.completionRate,
        totalMinutes: insights.totalMinutes,
      };

      let contextSummary = '';
      if (isWorkspaceTopic) {
        const importantEmails = workspace.emails.filter(
          (m) => m.isImportant && m.verdict !== 'fake_spam',
        );
        const spamCount = workspace.emails.filter((m) => m.verdict === 'fake_spam').length;
        const emailSummaryLine = workspace.emailVault.locked
          ? `Email vault: Locked (${workspace.emails.length} stored — do not reveal contents)`
          : `Emails: ${workspace.emails.length} total, ${importantEmails.length} important, ${spamCount} spam. Top: ${
              importantEmails
                .slice(0, 3)
                .map((m) => `"${m.subject}"`)
                .join('; ') || 'None'
            }`;

        contextSummary = [
          `User: ${session?.user.name || 'Member'}`,
          `Pending reminders: ${pendingEvents.slice(0, 6).map((e) => `${e.title} (${e.tier})`).join('; ') || 'None'}`,
          `Focus: ${insights.totalMinutes}m, Streak: ${insights.streak}d, Adherence: ${Math.round(insights.completionRate * 100)}%`,
          emailSummaryLine,
          `Notes: ${workspace.notes.slice(0, 2).map((n) => n.body.slice(0, 60)).join(' | ') || 'None'}`,
          `Location: ${[workspace.userLocation.city, workspace.userLocation.district].filter(Boolean).join(', ') || 'Not set'}`,
        ].join('\n');
      }

      const localSuggestion = isWorkspaceTopic ? predictLocalCompanionReply(clean, localCtx) : null;

      setIsCompanionStreaming(true);
      const startedAt = Date.now();
      let inserted = false;
      let streamedText = '';
      let rafId: number | null = null;

      const ensurePlaceholder = () => {
        if (inserted) return;
        inserted = true;
        setWorkspace((prev) => ({
          ...prev,
          companionMessages: [
            ...prev.companionMessages,
            {
              id: assistantId,
              role: 'assistant',
              text: '',
              createdAt: new Date().toISOString(),
              engine: 'gemini',
            },
          ],
        }));
      };

      const patchAssistant = (patch: Partial<CompanionMessage>) => {
        setWorkspace((prev) => ({
          ...prev,
          companionMessages: prev.companionMessages.map((m) =>
            m.id === assistantId ? {...m, ...patch} : m,
          ),
        }));
      };

      const scheduleDeltaFlush = () => {
        if (rafId !== null) return;
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          ensurePlaceholder();
          patchAssistant({text: streamedText});
        });
      };

      const flushPendingDelta = () => {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      try {
        const res = await fetch('/v1/companion/ask-stream', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            question: clean,
            contextSummary,
            history: priorHistory,
            useWebSearch: options?.useWebSearch ?? false,
          }),
          signal: controller.signal,
        });

        if (res.ok && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let doneReceived = false;
          let finalSources: CompanionSource[] = [];
          let finalGrounded = false;
          let finalDuration = 0;

          while (true) {
            const {value, done} = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, {stream: true});
            const events = buffer.split('\n\n');
            buffer = events.pop() ?? '';

            for (const block of events) {
              const lines = block.split('\n');
              let eventName = 'message';
              let dataLine = '';
              for (const line of lines) {
                if (line.startsWith('event:')) eventName = line.slice(6).trim();
                else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
              }
              if (!dataLine) continue;
              let payload: Record<string, unknown> = {};
              try {
                payload = JSON.parse(dataLine) as Record<string, unknown>;
              } catch {
                continue;
              }
              if (eventName === 'delta' && typeof payload.text === 'string') {
                streamedText += payload.text;
                scheduleDeltaFlush();
              } else if (eventName === 'done') {
                doneReceived = true;
                finalSources = Array.isArray(payload.sources)
                  ? (payload.sources as CompanionSource[])
                  : [];
                finalGrounded = Boolean(payload.webGrounded);
                finalDuration =
                  typeof payload.responseTimeMs === 'number'
                    ? payload.responseTimeMs
                    : Date.now() - startedAt;
              } else if (eventName === 'error') {
                throw new Error('Stream error');
              }
            }
          }

          flushPendingDelta();
          if (streamedText.trim()) {
            ensurePlaceholder();
            patchAssistant({
              text: streamedText.trim(),
              engine: 'gemini',
              sources: finalSources,
              webGrounded: finalGrounded,
              responseTimeMs: finalDuration || Date.now() - startedAt,
              suggestedActionLabel: localSuggestion?.suggestedActionLabel,
              suggestedRoute: localSuggestion?.suggestedRoute,
            });
            return;
          }
          if (doneReceived) return;
        }
      } catch (err: unknown) {
        flushPendingDelta();
        if (err instanceof DOMException && err.name === 'AbortError') {
          if (streamedText.trim()) {
            ensurePlaceholder();
            patchAssistant({
              text: streamedText.trim(),
              responseTimeMs: Date.now() - startedAt,
            });
          }
          return;
        }
      } finally {
        flushPendingDelta();
        if (companionAbortRef.current === controller) {
          companionAbortRef.current = null;
        }
        setIsCompanionStreaming(false);
      }

      // Graceful fallback if SSE stream was unavailable
      const fallback = predictLocalCompanionReply(clean, localCtx);
      if (inserted) {
        patchAssistant({
          text: streamedText.trim() || fallback.text,
          engine: streamedText.trim() ? 'gemini' : fallback.engine,
          suggestedActionLabel: fallback.suggestedActionLabel,
          suggestedRoute: fallback.suggestedRoute,
          responseTimeMs: Date.now() - startedAt,
        });
      } else {
        setWorkspace((prev) => ({
          ...prev,
          companionMessages: [
            ...prev.companionMessages,
            {
              id: assistantId,
              role: 'assistant',
              text: fallback.text,
              createdAt: new Date().toISOString(),
              engine: fallback.engine,
              suggestedActionLabel: fallback.suggestedActionLabel,
              suggestedRoute: fallback.suggestedRoute,
              responseTimeMs: Date.now() - startedAt,
            },
          ],
        }));
      }
    },
    [insights, session?.user.name, workspace],
  );

  const clearCompanionChat = useCallback(() => {
    companionAbortRef.current?.abort();
    companionAbortRef.current = null;
    setIsCompanionStreaming(false);
    setWorkspace((prev) => ({
      ...prev,
      companionMessages: [
        {
          id: makeId('cmp'),
          role: 'assistant',
          text: 'Conversation cleared. Ask me anything—general knowledge, coding, current events, math, or help with your Day-2-Dech workspace.',
          createdAt: new Date().toISOString(),
          engine: 'gemini',
        },
      ],
    }));
  }, []);

  const addContact = useCallback((c: Omit<Contact, 'id'>) => {
    setWorkspace((prev) => ({...prev, contacts: [{...c, id: makeId('cnt')}, ...prev.contacts]}));
  }, []);

  const removeContact = useCallback((id: string) => {
    setWorkspace((prev) => ({...prev, contacts: prev.contacts.filter((c) => c.id !== id)}));
  }, []);

  const runEncryptedBackup = useCallback(async () => {
    if (!session) return {ok: false, message: 'Sign in required to create backup.'};
    try {
      const res = await fetch(`/v1/backups/${encodeURIComponent(session.user.id)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          snapshot: {
            reminders: workspace.reminders,
            notes: workspace.notes,
            habits: workspace.habits,
            sessions: workspace.sessions,
            userLocation: workspace.userLocation,
          },
        }),
      });
      if (!res.ok) return {ok: false, message: 'Backup failed. Please sign in again.'};
      const receipt = (await res.json()) as BackupReceipt;
      setWorkspace((prev) => ({...prev, lastBackup: receipt}));
      return {ok: true, message: `Encrypted backup saved (${receipt.checksum.slice(0, 8)})`};
    } catch {
      return {ok: false, message: 'Server unreachable. Try again shortly.'};
    }
  }, [session, workspace]);

  const syncWorkspaceNow = useCallback(async () => {
    if (!session) return {ok: false, message: 'Sign in required to sync.'};
    try {
      const res = await fetch(`/v1/sync/${encodeURIComponent(session.user.id)}/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          snapshot: {
            reminders: workspace.reminders,
            events: workspace.events,
            habits: workspace.habits,
            sessions: workspace.sessions,
            notes: workspace.notes,
          },
        }),
      });
      if (!res.ok) return {ok: false, message: 'Sync failed. Please sign in again.'};
      const data = (await res.json()) as {syncedAt: string};
      setWorkspace((prev) => ({...prev, lastSyncedAt: data.syncedAt}));
      return {ok: true, message: 'Workspace synced.'};
    } catch {
      return {ok: false, message: 'Server unreachable. Changes kept locally.'};
    }
  }, [session, workspace]);

  const combinedState = useMemo(() => ({...workspace, session}), [workspace, session]);

  const value: AppContextValue = {
    state: combinedState,
    session,
    authProviders,
    isCheckingAuth,
    resolvedTheme,
    insights,
    activeTab,
    toast,
    navigate,
    showToast,
    dismissToast,
    registerAccount,
    loginWithPassword,
    loginWithGoogle,
    signOut,
    setThemeMode,
    setBackdropScene,
    setDraft,
    startSession,
    stopSession,
    quickLog,
    undoHabitLog,
    addNote,
    addReminder,
    toggleReminder,
    fireReminderNow,
    resolveAlert,
    reopenAlert,
    escalateAlert,
    dispatchCaregiverCheckin,
    markNotificationRead,
    markAllNotificationsRead,
    setNotificationPrefs,
    setQuietHours,
    isAnalyzingEmails,
    isSyncingGmail,
    isLoadingEmails,
    gmailConnected,
    gmailNeedsReauth,
    emailError,
    lastEmailAnalysisAt,
    connectGmailAndSync,
    syncGmailEmails,
    loadOriginalEmailHtml,
    loadEmailsFromDb,
    connectMailbox,
    disconnectMailbox,
    clearEmailError,
    unlockVault,
    lockVault,
    updateVaultPin,
    addCustomEmailCheck,
    importAndAnalyzeEmails,
    analyzeAllEmails,
    analyzeSingleEmail,
    markEmailAsSpam,
    markEmailAsAuthentic,
    deleteEmail,
    clearSpamEmails,
    toggleEmailRead,
    toggleEmailImportant,
    renameEmailCategory,
    newsMeta,
    isNewsLoading,
    saveLocation,
    detectGpsLocation,
    refreshLocalNews,
    markNewsRead,
    saveNewsToJournal,
    isCompanionStreaming,
    askCompanion,
    stopCompanionStream,
    clearCompanionChat,
    addContact,
    removeContact,
    runEncryptedBackup,
    syncWorkspaceNow,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
