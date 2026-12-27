import { PriorityTier, TaskCategory } from "./taxonomy";

export interface WorkSession {
  id: string;
  category: TaskCategory;
  startedAt: string;
  endedAt?: string;
  minutes: number;
}

export interface HabitLog {
  id: string;
  category: TaskCategory;
  at: string;
  source: "quick" | "manual";
}

export type AdherenceChoice = "done" | "snooze" | "skip";

export interface AdherenceEvent {
  id: string;
  reminderId?: string;
  title: string;
  category: TaskCategory;
  tier: PriorityTier;
  firedAt: string;
  resolvedAt?: string | null;
  choice?: AdherenceChoice | null;
  reason?: string | null;
  escalationLevel?: number; // 0 = initial, 1 = 2-min nudge, 2 = caregiver
}

export type ReminderScheduleType = "fixed" | "interval" | "as_needed";

export interface Reminder {
  id: string;
  title: string;
  category: TaskCategory;
  tier: PriorityTier;
  scheduleType: ReminderScheduleType;
  time?: string; // HH:mm format
  intervalMinutes?: number;
  daysOfWeek?: number[]; // 0 = Sunday, 1 = Monday...
  timezone: string;
  enabled: boolean;
}

export interface Note {
  id: string;
  category: TaskCategory;
  body: string;
  at: string;
}

export type EmailVerdict = "authentic" | "suspicious" | "fake_spam";
export type EmailPriorityLevel = "High" | "Medium" | "Low";
export type EmailCategoryKey =
  | "work"
  | "personal"
  | "education"
  | "finance"
  | "promotions"
  | "spam";
export type ImportanceTier = "critical" | "high" | "medium" | "low";

export interface EmailAnalysisResult {
  categoryKey: EmailCategoryKey;
  confidence: number;
  needsReview: boolean;
  verdict: EmailVerdict;
  trustScore: number; // 0..100
  spamSignals: string[];
  isImportant: boolean;
  priority: EmailPriorityLevel;
  importanceScore: number; // 0..100
  importanceTier: ImportanceTier;
  importanceReason?: string;
  urgentSignals?: string[];
  estimatedMinutes: number;
  estimatedDuration: string;
  deadline?: string | null;
  summary: string;
  recommendedAction: string;
  engine: "gemini" | "local-rules";
}

export interface EmailMessage {
  id: string;
  userId: string;
  gmailMessageId?: string | null;
  threadId?: string | null;
  accountEmail?: string | null;
  source?: "gmail" | "manual";
  categoryId: string | null;
  categoryKey?: EmailCategoryKey;
  sender: string;
  toHeader?: string | null;
  subject: string;
  snippet: string;
  body?: string;
  bodyHtml?: string | null;
  attachments?: string[];
  confidence: number;
  needsReview: boolean;
  isImportant?: boolean;
  priority?: EmailPriorityLevel;
  importanceReason?: string;
  urgentSignals?: string[];
  importanceScore?: number; // 0..100
  importanceTier?: ImportanceTier;
  verdict?: EmailVerdict;
  trustScore?: number; // 0..100
  spamSignals?: string[];
  estimatedMinutes?: number;
  estimatedDuration?: string;
  deadline?: string | null;
  summary?: string;
  recommendedAction?: string;
  analysisEngine?: "gemini" | "local-rules";
  analyzedAt?: string;
  read?: boolean;
  receivedAt: string;
}

export interface EmailVaultConfig {
  enabled: boolean;
  locked: boolean;
  pin?: string;
  pinHash?: string;
  pinLength?: number;
}

export interface UnsavedDrafts {
  morningPromptOne: string;
  morningPromptTwo: string;
  habitNoteBody: string;
  companionInput: string;
}

export type LocationPermissionStatus = "prompt" | "granted" | "denied" | "unavailable";

export interface UserLocation {
  streetAddress: string;
  neighborhood: string;
  city: string;
  district: string;
  state: string;
  country?: string;
  countryCode?: string;
  displayName?: string;
  postalCode?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  accuracyTier?: "high" | "good" | "moderate" | "coarse";
  altitudeMeters?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  sampleCount?: number | null;
  fixSource?: "gps" | "network" | "manual";
  geocodeSource?: string;
  gpsEnabled: boolean;
  permissionStatus: LocationPermissionStatus;
  updatedAt?: string | null;
}

export type NewsScope = "nearby" | "district";
export type NewsCategory = "civic" | "weather" | "community" | "health" | "economy";

export interface WeatherMetrics {
  temperatureC: number;
  feelsLikeC?: number;
  humidityPct?: number;
  windKmh?: number;
  precipitationMm?: number;
  condition?: string;
  aqiUs?: number | null;
  pm25?: number | null;
}

export interface LocalNewsItem {
  id: string;
  scope: NewsScope;
  category: NewsCategory;
  title: string;
  summary: string;
  body: string;
  source: string;
  sourceDomain?: string;
  url?: string;
  imageUrl?: string;
  isLive?: boolean;
  locationLabel: string;
  distanceKm?: number;
  publishedAt: string;
  imageKey: "civic" | "weather" | "community";
  customImageUri?: string | null;
  weatherMetrics?: WeatherMetrics;
  read?: boolean;
  savedToJournal?: boolean;
}

export interface NewsFeedMeta {
  fetchedAt: string;
  sources: string[];
  liveCount: number;
  countryCode: string;
  queryArea: string;
  weatherLive?: boolean;
}

export type BackdropScene = "hybrid" | "laptop" | "nature" | "minimal";

export interface CompanionSource {
  url: string;
  title?: string;
}

export interface CompanionMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  engine: "openai" | "gemini" | "companion-local";
  suggestedActionLabel?: string;
  suggestedRoute?: string;
  sources?: CompanionSource[];
  webGrounded?: boolean;
  responseTimeMs?: number;
}

export interface EmailCategory {
  id: string;
  userId: string;
  name: string;
  stableKey: string;
  mergedIntoId?: string | null;
}

export interface ConnectedAccount {
  id: string;
  userId: string;
  provider: "gmail" | "outlook";
  email: string;
  lastSyncedAt?: string | null;
}

export interface Contact {
  id: string;
  name: string;
  relation: string;
  email: string;
  phone?: string;
  notifyOnCritical: boolean;
}

export interface QuietHours {
  enabled: boolean;
  start: string; // "22:00"
  end: string;   // "07:00"
  criticalBypass: boolean;
}

export interface SyncQueueItem {
  id: string;
  type: string;
  payload: any;
  createdAt: string;
  status: "pending" | "failed";
}

export interface InsightDay {
  date: string;
  minutes: number;
  completions: number;
}

export interface InsightSlice {
  category: TaskCategory;
  label: string;
  minutes: number;
  completions: number;
  share: number;
}

export interface InsightDataset {
  generatedAt: string;
  slices: InsightSlice[];
  thisWeek: InsightDay[];
  lastWeek: InsightDay[];
  streak: number;
  completionRate: number;
  totalMinutes: number;
}

export interface AuthUser {
  id: string;
  email?: string | null;
  phoneNumber?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  authProvider?: "google" | "password" | "email" | "phone" | "name";
  googleId?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  createdAt?: string | null;
  lastLoginAt?: string | null;
  role: string;
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export type SyncOperationalMode = "online" | "offline" | "syncing";

export type NotificationCategory = "account" | "security" | "reminder" | "news";

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  priority: PriorityTier;
  deepLink?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export interface BackupReceipt {
  id: string;
  checksum: string;
  sizeBytes: number;
  confirmedAt: string;
}

export interface NotificationPrefs {
  accountAlerts: boolean;
  securityAlerts: boolean;
  reminderAlerts: boolean;
  newsAlerts: boolean;
}
