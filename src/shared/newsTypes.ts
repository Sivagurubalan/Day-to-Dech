export type SmartNewsCategoryKey =
  | 'local_government'
  | 'politics'
  | 'education'
  | 'employment'
  | 'business'
  | 'economy'
  | 'technology'
  | 'science'
  | 'health'
  | 'weather'
  | 'traffic'
  | 'crime_safety'
  | 'sports'
  | 'entertainment'
  | 'community_events'
  | 'infrastructure'
  | 'environment';

export interface SmartNewsCategoryDef {
  key: SmartNewsCategoryKey;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
}

export const SMART_NEWS_CATEGORIES: ReadonlyArray<SmartNewsCategoryDef> = [
  {
    key: 'local_government',
    label: 'Local government news',
    shortLabel: 'Local Gov',
    color: '#2563EB',
    description: 'Municipal notices, civic bodies, public schemes, and city orders.',
  },
  {
    key: 'politics',
    label: 'Politics',
    shortLabel: 'Politics',
    color: '#7C3AED',
    description: 'Elections, legislation, state assemblies, and public policy.',
  },
  {
    key: 'education',
    label: 'Education',
    shortLabel: 'Education',
    color: '#0D9488',
    description: 'Schools, universities, exams, scholarships, and academic policy.',
  },
  {
    key: 'employment',
    label: 'Employment and recruitment',
    shortLabel: 'Jobs',
    color: '#0284C7',
    description: 'Hiring drives, public recruitment, layoffs, and workforce trends.',
  },
  {
    key: 'business',
    label: 'Business',
    shortLabel: 'Business',
    color: '#1D4ED8',
    description: 'Companies, startups, trade deals, retail, and industry shifts.',
  },
  {
    key: 'economy',
    label: 'Economy',
    shortLabel: 'Economy',
    color: '#059669',
    description: 'Inflation, banking, interest rates, markets, and GDP reports.',
  },
  {
    key: 'technology',
    label: 'Technology',
    shortLabel: 'Tech',
    color: '#4F46E5',
    description: 'AI, software, telecom, semiconductors, and cybersecurity.',
  },
  {
    key: 'science',
    label: 'Science',
    shortLabel: 'Science',
    color: '#0891B2',
    description: 'Space, research discoveries, physics, biology, and innovation.',
  },
  {
    key: 'health',
    label: 'Health',
    shortLabel: 'Health',
    color: '#16A34A',
    description: 'Hospitals, public health advisories, medicine, and wellness.',
  },
  {
    key: 'weather',
    label: 'Weather',
    shortLabel: 'Weather',
    color: '#D97706',
    description: 'Forecasts, rain alerts, cyclones, heatwaves, and air quality.',
  },
  {
    key: 'traffic',
    label: 'Traffic and transportation',
    shortLabel: 'Traffic',
    color: '#EA580C',
    description: 'Metro, rail, flights, road closures, and commuter advisories.',
  },
  {
    key: 'crime_safety',
    label: 'Crime and public safety',
    shortLabel: 'Safety',
    color: '#DC2626',
    description: 'Police updates, emergency responses, courts, and safety alerts.',
  },
  {
    key: 'sports',
    label: 'Sports',
    shortLabel: 'Sports',
    color: '#15803D',
    description: 'Cricket, football, athletics, tournaments, and match results.',
  },
  {
    key: 'entertainment',
    label: 'Entertainment',
    shortLabel: 'Culture',
    color: '#C026D3',
    description: 'Cinema, music, television, streaming, and arts coverage.',
  },
  {
    key: 'community_events',
    label: 'Community events',
    shortLabel: 'Community',
    color: '#0F766E',
    description: 'Festivals, neighborhood gatherings, volunteering, and exhibitions.',
  },
  {
    key: 'infrastructure',
    label: 'Infrastructure and development',
    shortLabel: 'Infra',
    color: '#475569',
    description: 'Highways, bridges, power grids, water supply, and urban projects.',
  },
  {
    key: 'environment',
    label: 'Environmental news',
    shortLabel: 'Environment',
    color: '#166534',
    description: 'Climate, pollution, conservation, water bodies, and green energy.',
  },
];

export const SMART_NEWS_CATEGORY_MAP: Record<SmartNewsCategoryKey, SmartNewsCategoryDef> =
  SMART_NEWS_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<SmartNewsCategoryKey, SmartNewsCategoryDef>,
  );

export type ArticleLocationStatus = 'event_verified' | 'publisher_only' | 'unestablished';
export type NewsStage = 'breaking' | 'developing' | 'routine';
export type NewsVerificationStatus =
  | 'confirmed_reporting'
  | 'developing_info'
  | 'needs_verification';
export type NewsSearchScope =
  | 'worldwide'
  | 'country'
  | 'state'
  | 'district'
  | 'city'
  | 'nearby';
export type NewsDateRange = 'any' | '24h' | '7d' | '30d';
export type NewsSortMode = 'relevance' | 'recency' | 'distance' | 'importance';
export type NewsNotificationFrequency = 'realtime' | 'hourly' | 'daily' | 'off';
export type NewsNotificationKind = 'breaking' | 'local' | 'topic' | 'government' | 'weather';

export interface SmartNewsArticle {
  id: string;
  canonicalUrl: string;
  url: string;
  title: string;
  rawSnippet: string;
  summary: string;
  categoryKey: SmartNewsCategoryKey;
  categoryLabel: string;
  sourceName: string;
  sourceDomain: string;
  sourceReliability: number; // 0..100
  publisherLocationLabel: string | null;
  eventLocationLabel: string | null;
  eventCity: string | null;
  eventDistrict: string | null;
  eventState: string | null;
  eventCountry: string | null;
  eventLat: number | null;
  eventLon: number | null;
  locationStatus: ArticleLocationStatus;
  distanceKm: number | null;
  publishedAt: string;
  collectedAt: string;
  isOutdated: boolean;
  newsStage: NewsStage;
  verificationStatus: NewsVerificationStatus;
  claimNotes: string | null;
  entities: string[];
  importanceScore: number; // 0..100
  relevanceScore: number; // 0..100
  recommendationReasons: string[];
  duplicateClusterId: string | null;
  duplicateCount: number;
  relatedSources: Array<{source: string; url: string; title: string}>;
  aiAnalyzed: boolean;
  analysisEngine: 'gemini' | 'heuristic';
  saved: boolean;
  imageUrl?: string | null;
}

export interface SmartNewsMeta {
  fetchedAt: string;
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  radiusKm?: number;
  scope?: NewsSearchScope;
  sources: string[];
  warnings: string[];
  weatherLive?: boolean;
  cached?: boolean;
  aiAnalyzedCount?: number;
}

export interface LocationSuggestion {
  label: string;
  city: string;
  district: string;
  state: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
}

export interface NewsLocationPrefs {
  mode: 'gps' | 'manual' | 'unset';
  permissionStatus: 'prompt' | 'granted' | 'denied' | 'unavailable';
  city: string;
  district: string;
  state: string;
  country: string;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  radiusKm: number;
  updatedAt: string | null;
}

export interface NewsInterestProfile {
  preferredCategories: SmartNewsCategoryKey[];
  followedTopics: string[];
  followedLocations: string[];
  notificationFrequency: NewsNotificationFrequency;
  notifyCategories: NewsNotificationKind[];
  updatedAt: string | null;
}

export interface NewsSearchHistoryEntry {
  id: string;
  queryText: string;
  scope: NewsSearchScope;
  region?: string | null;
  createdAt: string;
}

export interface NewsNotificationEntry {
  id: string;
  title: string;
  body: string;
  kind: NewsNotificationKind;
  articleId: string | null;
  articleUrl?: string | null;
  read: boolean;
  createdAt: string;
}

export interface TrendingTopicItem {
  topic: string;
  count: number;
  categoryKey: SmartNewsCategoryKey;
  stage: NewsStage;
}

export function getNewsCategoryMeta(key?: string | null): SmartNewsCategoryDef {
  if (key && key in SMART_NEWS_CATEGORY_MAP) {
    return SMART_NEWS_CATEGORY_MAP[key as SmartNewsCategoryKey];
  }
  return SMART_NEWS_CATEGORY_MAP.community_events;
}

export function formatDistanceKm(km?: number | null): string {
  if (typeof km !== 'number' || !Number.isFinite(km)) return 'Location unverified';
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m away`;
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}
