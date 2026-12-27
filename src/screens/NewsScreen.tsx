import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Bell,
  Bookmark,
  ChevronDown,
  Compass,
  Flame,
  Globe2,
  Grid,
  Home,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  Search,
  Settings2,
  Sliders,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  SMART_NEWS_CATEGORIES,
  type LocationSuggestion,
  type NewsDateRange,
  type NewsInterestProfile,
  type NewsLocationPrefs,
  type NewsNotificationEntry,
  type NewsSearchHistoryEntry,
  type NewsSearchScope,
  type NewsSortMode,
  type SmartNewsArticle,
  type SmartNewsCategoryKey,
  type SmartNewsMeta,
  type TrendingTopicItem,
} from '../shared';
import {
  clearSearchHistoryInFirestore,
  markNewsNotificationReadInFirestore,
  recordSearchHistoryToFirestore,
  syncInterestsToFirestore,
  syncLocationPrefsToFirestore,
  syncSavedArticleToFirestore,
} from '../services/newsFirestore';
import {LocationConsentModal} from '../components/news/LocationConsentModal';
import {NewsArticleCard, NewsDetailModal} from '../components/news/NewsArticleCard';
import {NewsMap} from '../components/news/NewsMap';
import {
  FollowedTopicsPanel,
  LocationSettingsPanel,
  NotificationsPanel,
  PersonalizationPanel,
} from '../components/news/NewsSettingsPanels';
import {BlurIconSwap} from '../components/MotionPrimitives';
import {Button, Card, Chip, ScreenHeader, SectionTitle} from '../components/ui';
import {useApp} from '../store/AppContext';

type NewsView =
  | 'home'
  | 'nearby'
  | 'breaking'
  | 'global'
  | 'search'
  | 'map'
  | 'categories'
  | 'saved'
  | 'topics'
  | 'notifications'
  | 'location'
  | 'personalization';

const NEWS_PRIMARY_NAV: Array<{
  key: NewsView;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {key: 'home', label: 'Home', icon: Home},
  {key: 'nearby', label: 'Nearby', icon: MapPin},
  {key: 'breaking', label: 'Breaking', icon: Flame},
  {key: 'global', label: 'Global', icon: Globe2},
  {key: 'search', label: 'Search', icon: Search},
  {key: 'map', label: 'Map', icon: MapIcon},
];

// Hick's law: secondary news views tuck into a compact "More" expanding menu
const NEWS_MORE_NAV: Array<{
  key: NewsView;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {key: 'categories', label: 'Categories', icon: Grid},
  {key: 'saved', label: 'Saved', icon: Bookmark},
  {key: 'topics', label: 'Followed Topics', icon: Tag},
  {key: 'notifications', label: 'Notifications', icon: Bell},
  {key: 'location', label: 'Location Settings', icon: Compass},
  {key: 'personalization', label: 'Personalization', icon: Sliders},
];

const DEFAULT_INTERESTS: NewsInterestProfile = {
  preferredCategories: [],
  followedTopics: [],
  followedLocations: [],
  notificationFrequency: 'realtime',
  notifyCategories: ['breaking', 'local', 'weather', 'government'],
  updatedAt: null,
};

const DEFAULT_LOC_PREFS: NewsLocationPrefs = {
  mode: 'unset',
  permissionStatus: 'prompt',
  city: '',
  district: '',
  state: '',
  country: '',
  countryCode: '',
  latitude: null,
  longitude: null,
  accuracyMeters: null,
  radiusKm: 100,
  updatedAt: null,
};

function NewsSkeletonGrid({count = 6}: {count?: number}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({length: count}).map((_, i) => (
        <div
          key={i}
          className="h-44 animate-pulse rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#1E293B] dark:bg-[#121826]"
        >
          <div className="h-3 w-24 rounded bg-[#E2E8F0] dark:bg-[#1E293B]" />
          <div className="mt-3 h-4 w-full rounded bg-[#E2E8F0] dark:bg-[#1E293B]" />
          <div className="mt-2 h-4 w-4/5 rounded bg-[#E2E8F0] dark:bg-[#1E293B]" />
          <div className="mt-4 h-3 w-full rounded bg-[#F1F5F9] dark:bg-[#182235]" />
          <div className="mt-2 h-3 w-2/3 rounded bg-[#F1F5F9] dark:bg-[#182235]" />
        </div>
      ))}
    </div>
  );
}

export function NewsScreen() {
  const {session, resolvedTheme, detectGpsLocation, saveLocation, showToast} = useApp();
  const isDark = resolvedTheme === 'dark';

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {'X-Requested-With': 'Day-to-Dech'};
    if (session?.accessToken) {
      h.Authorization = `Bearer ${session.accessToken}`;
    }
    return h;
  }, [session?.accessToken]);

  const [view, setView] = useState<NewsView>('home');
  const [locPrefs, setLocPrefs] = useState<NewsLocationPrefs>(DEFAULT_LOC_PREFS);
  const [consentOpen, setConsentOpen] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [nearbyItems, setNearbyItems] = useState<SmartNewsArticle[]>([]);
  const [nearbyMeta, setNearbyMeta] = useState<SmartNewsMeta | null>(null);
  const [nearbyUnlocatedCount, setNearbyUnlocatedCount] = useState(0);
  const [includeUnlocated, setIncludeUnlocated] = useState(true);
  const [nearbySort, setNearbySort] = useState<NewsSortMode>('distance');
  const [nearbyCat, setNearbyCat] = useState<'all' | SmartNewsCategoryKey>('all');

  const [globalItems, setGlobalItems] = useState<SmartNewsArticle[]>([]);
  const [globalMeta, setGlobalMeta] = useState<SmartNewsMeta | null>(null);
  const [globalScope, setGlobalScope] = useState<NewsSearchScope>('worldwide');
  const [globalRegion, setGlobalRegion] = useState('');
  const [globalCat, setGlobalCat] = useState<'all' | SmartNewsCategoryKey>('all');
  const [globalDate, setGlobalDate] = useState<NewsDateRange>('any');
  const [globalSource, setGlobalSource] = useState('all');

  const [searchQ, setSearchQ] = useState('');
  const [searchScope, setSearchScope] = useState<NewsSearchScope>('worldwide');
  const [searchRegion, setSearchRegion] = useState('');
  const [searchCat, setSearchCat] = useState<'all' | SmartNewsCategoryKey>('all');
  const [searchDate, setSearchDate] = useState<NewsDateRange>('any');
  const [searchSource, setSearchSource] = useState('all');
  const [searchItems, setSearchItems] = useState<SmartNewsArticle[]>([]);
  const [searchMeta, setSearchMeta] = useState<SmartNewsMeta | null>(null);
  const [searchPerformed, setSearchPerformed] = useState(false);

  const [trendingTopics, setTrendingTopics] = useState<TrendingTopicItem[]>([]);
  const [breakingItems, setBreakingItems] = useState<SmartNewsArticle[]>([]);
  const [recommendedItems, setRecommendedItems] = useState<SmartNewsArticle[]>([]);
  const [savedItems, setSavedItems] = useState<SmartNewsArticle[]>([]);
  const [interests, setInterests] = useState<NewsInterestProfile>(DEFAULT_INTERESTS);
  const [searchHistory, setSearchHistory] = useState<NewsSearchHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<NewsNotificationEntry[]>([]);
  const [catCounts, setCatCounts] = useState<Record<string, number>>({});

  const [selectedCatView, setSelectedCatView] = useState<'all' | SmartNewsCategoryKey>('all');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detailArticle, setDetailArticle] = useState<SmartNewsArticle | null>(null);
  const [detailOriginRect, setDetailOriginRect] = useState<DOMRect | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const openArticle = useCallback((article: SmartNewsArticle, originEl?: HTMLElement | null) => {
    setDetailOriginRect(originEl ? originEl.getBoundingClientRect() : null);
    setDetailArticle(article);
  }, []);

  const closeArticle = useCallback(() => {
    setDetailArticle(null);
    setDetailOriginRect(null);
  }, []);

  // Respond to contextual long-press shortcuts fired from the mobile bottom pill's News tab
  useEffect(() => {
    const onShortcut = (e: Event) => {
      const target = (e as CustomEvent<NewsView>).detail;
      if (target) {
        setView(target);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('dtd:news-shortcut', onShortcut);
    return () => window.removeEventListener('dtd:news-shortcut', onShortcut);
  }, []);

  const locLabel = useMemo(
    () =>
      [locPrefs.city, locPrefs.district !== locPrefs.city ? locPrefs.district : '', locPrefs.state]
        .filter(Boolean)
        .join(', '),
    [locPrefs.city, locPrefs.district, locPrefs.state],
  );

  // Initial load of user preferences, saved articles, categories, trending, recommendations, notifications
  const loadSideData = useCallback(async () => {
    try {
      const [catRes, trendRes, recRes] = await Promise.all([
        fetch('/api/news/categories'),
        fetch('/api/news/trending'),
        fetch('/api/recommendations', {headers: authHeaders()}),
      ]);
      if (catRes.ok) {
        const d = (await catRes.json()) as {
          categories?: Array<{key: string; articleCount: number}>;
        };
        const map: Record<string, number> = {};
        for (const c of d.categories ?? []) map[c.key] = c.articleCount;
        setCatCounts(map);
      }
      if (trendRes.ok) {
        const d = (await trendRes.json()) as {
          topics?: TrendingTopicItem[];
          breaking?: SmartNewsArticle[];
        };
        setTrendingTopics(d.topics ?? []);
        setBreakingItems(d.breaking ?? []);
      }
      if (recRes.ok) {
        const d = (await recRes.json()) as {items?: SmartNewsArticle[]};
        setRecommendedItems(d.items ?? []);
      }

      if (session?.accessToken) {
        const [locRes, prefRes, savedRes, notifRes] = await Promise.all([
          fetch('/api/location/preferences', {headers: authHeaders()}),
          fetch('/api/preferences/interests', {headers: authHeaders()}),
          fetch('/api/articles/saved', {headers: authHeaders()}),
          fetch('/api/notifications', {headers: authHeaders()}),
        ]);
        if (locRes.ok) {
          const d = (await locRes.json()) as {preferences?: NewsLocationPrefs};
          if (d.preferences) setLocPrefs(d.preferences);
        }
        if (prefRes.ok) {
          const d = (await prefRes.json()) as {
            interests?: NewsInterestProfile;
            searchHistory?: NewsSearchHistoryEntry[];
          };
          if (d.interests) setInterests(d.interests);
          setSearchHistory(d.searchHistory ?? []);
        }
        if (savedRes.ok) {
          const d = (await savedRes.json()) as {items?: SmartNewsArticle[]};
          setSavedItems(d.items ?? []);
        }
        if (notifRes.ok) {
          const d = (await notifRes.json()) as {notifications?: NewsNotificationEntry[]};
          setNotifications(d.notifications ?? []);
        }
      }
    } catch {
      // Soft failure; screen views show explicit banners on fetch errors
    }
  }, [authHeaders, session?.accessToken]);

  const fetchNearby = useCallback(
    async (opts?: {
      prefs?: NewsLocationPrefs;
      force?: boolean;
      page?: number;
      append?: boolean;
    }) => {
      const p = opts?.prefs ?? locPrefs;
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (typeof p.latitude === 'number' && typeof p.longitude === 'number') {
          params.set('lat', String(p.latitude));
          params.set('lon', String(p.longitude));
        }
        params.set('radiusKm', String(p.radiusKm || 100));
        if (p.city) params.set('city', p.city);
        if (p.district) params.set('district', p.district);
        if (p.state) params.set('state', p.state);
        if (p.country) params.set('country', p.country);
        if (p.countryCode) params.set('countryCode', p.countryCode);
        if (nearbyCat !== 'all') params.set('category', nearbyCat);
        params.set('sort', nearbySort);
        params.set('includeUnlocated', includeUnlocated ? '1' : '0');
        params.set('page', String(opts?.page ?? 1));
        params.set('limit', '24');
        if (opts?.force) params.set('force', '1');

        const res = await fetch(`/api/news/nearby?${params.toString()}`, {headers: authHeaders()});
        if (!res.ok) throw new Error('Could not load nearby news right now.');
        const data = (await res.json()) as {
          items: SmartNewsArticle[];
          unlocatedCount?: number;
          meta: SmartNewsMeta;
        };
        setNearbyItems((prev) => (opts?.append ? [...prev, ...data.items] : data.items));
        setNearbyUnlocatedCount(data.unlocatedCount ?? 0);
        setNearbyMeta(data.meta);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reach nearby news service.');
      } finally {
        setLoading(false);
      }
    },
    [authHeaders, includeUnlocated, locPrefs, nearbyCat, nearbySort],
  );

  const fetchGlobal = useCallback(
    async (opts?: {force?: boolean; page?: number; append?: boolean}) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        params.set('scope', globalScope);
        if (globalRegion.trim()) params.set('region', globalRegion.trim());
        if (globalCat !== 'all') params.set('category', globalCat);
        params.set('dateRange', globalDate);
        if (globalSource !== 'all') params.set('source', globalSource);
        if (typeof locPrefs.latitude === 'number' && typeof locPrefs.longitude === 'number') {
          params.set('lat', String(locPrefs.latitude));
          params.set('lon', String(locPrefs.longitude));
        }
        params.set('page', String(opts?.page ?? 1));
        params.set('limit', '24');
        if (opts?.force) params.set('force', '1');

        const res = await fetch(`/api/news/global?${params.toString()}`, {headers: authHeaders()});
        if (!res.ok) throw new Error('Could not load global news right now.');
        const data = (await res.json()) as {items: SmartNewsArticle[]; meta: SmartNewsMeta};
        setGlobalItems((prev) => (opts?.append ? [...prev, ...data.items] : data.items));
        setGlobalMeta(data.meta);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reach global news service.');
      } finally {
        setLoading(false);
      }
    },
    [authHeaders, globalCat, globalDate, globalRegion, globalScope, globalSource, locPrefs.latitude, locPrefs.longitude],
  );

  const runSearch = useCallback(
    async (overrideQ?: string, page = 1, append = false) => {
      const q = (overrideQ ?? searchQ).trim();
      if (!q && !searchRegion.trim()) {
        showToast('Enter a topic, person, event, or place to search.');
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      setSearchPerformed(true);
      if (view !== 'search') setView('search');
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        params.set('scope', searchScope);
        if (searchRegion.trim()) params.set('region', searchRegion.trim());
        if (searchCat !== 'all') params.set('category', searchCat);
        params.set('dateRange', searchDate);
        if (searchSource !== 'all') params.set('source', searchSource);
        if (typeof locPrefs.latitude === 'number' && typeof locPrefs.longitude === 'number') {
          params.set('lat', String(locPrefs.latitude));
          params.set('lon', String(locPrefs.longitude));
        }
        params.set('page', String(page));
        params.set('limit', '24');

        const res = await fetch(`/api/news/search?${params.toString()}`, {headers: authHeaders()});
        if (!res.ok) throw new Error('Search request failed. Please try again.');
        const data = (await res.json()) as {items: SmartNewsArticle[]; meta: SmartNewsMeta};
        setSearchItems((prev) => (append ? [...prev, ...data.items] : data.items));
        setSearchMeta(data.meta);
        if (q && page === 1) {
          void recordSearchHistoryToFirestore(q, searchScope).catch(() => {});
          void loadSideData();
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to complete news search.');
      } finally {
        setLoading(false);
      }
    },
    [authHeaders, loadSideData, locPrefs.latitude, locPrefs.longitude, searchCat, searchDate, searchQ, searchRegion, searchScope, searchSource, showToast, view],
  );

  // Boot once
  useEffect(() => {
    void loadSideData().then(() => {
      void fetchGlobal();
    });
  }, []);

  // Re-fetch nearby when location prefs or nearby filters update
  useEffect(() => {
    if (locPrefs.mode !== 'unset' && (view === 'home' || view === 'nearby' || view === 'map')) {
      void fetchNearby();
    }
  }, [locPrefs.mode, locPrefs.latitude, locPrefs.longitude, locPrefs.radiusKm, nearbySort, nearbyCat, includeUnlocated]);

  // Re-fetch global when global filters change on global view
  useEffect(() => {
    if (view === 'global') {
      void fetchGlobal();
    }
  }, [globalScope, globalCat, globalDate, globalSource, view]);

  // Persist location preferences to Express DB + Firestore
  const persistLocationPrefs = async (next: NewsLocationPrefs) => {
    setLocPrefs(next);
    if (session?.accessToken) {
      await fetch('/api/location/update', {
        method: 'POST',
        headers: {...authHeaders(), 'Content-Type': 'application/json'},
        body: JSON.stringify(next),
      }).catch(() => {});
    }
    void syncLocationPrefsToFirestore(next).catch(() => {});
    await fetchNearby({prefs: next, force: true});
    void loadSideData();
  };

  const handleAllowGps = async () => {
    setGpsBusy(true);
    setGpsError(null);
    const res = await detectGpsLocation();
    setGpsBusy(false);
    if (!res.ok || !res.location) {
      setGpsError(res.message);
      setLocPrefs((prev) => ({
        ...prev,
        permissionStatus: res.message.toLowerCase().includes('denied') ? 'denied' : 'unavailable',
      }));
      return;
    }
    const loc = res.location;
    const nextPrefs: NewsLocationPrefs = {
      mode: 'gps',
      permissionStatus: 'granted',
      city: loc.city || loc.neighborhood || '',
      district: loc.district || '',
      state: loc.state || '',
      country: loc.country || '',
      countryCode: loc.countryCode || '',
      latitude: loc.latitude ?? null,
      longitude: loc.longitude ?? null,
      accuracyMeters: loc.accuracyMeters ?? null,
      radiusKm: locPrefs.radiusKm || 100,
      updatedAt: new Date().toISOString(),
    };
    setConsentOpen(false);
    showToast(`Location locked: ${nextPrefs.city || nextPrefs.district || 'GPS active'}`);
    await persistLocationPrefs(nextPrefs);
  };

  const handleSelectManual = async (place: LocationSuggestion) => {
    await saveLocation({
      city: place.city,
      district: place.district,
      state: place.state,
      country: place.country,
      countryCode: place.countryCode,
      latitude: place.latitude,
      longitude: place.longitude,
      gpsEnabled: false,
      fixSource: 'manual',
    });
    const nextPrefs: NewsLocationPrefs = {
      mode: 'manual',
      permissionStatus: locPrefs.permissionStatus,
      city: place.city,
      district: place.district,
      state: place.state,
      country: place.country,
      countryCode: place.countryCode,
      latitude: place.latitude,
      longitude: place.longitude,
      accuracyMeters: null,
      radiusKm: locPrefs.radiusKm || 100,
      updatedAt: new Date().toISOString(),
    };
    setConsentOpen(false);
    showToast(`News location set to ${place.label}`);
    await persistLocationPrefs(nextPrefs);
  };

  const handleRevokeLocation = async () => {
    if (session?.accessToken) {
      await fetch('/api/location/revoke', {method: 'DELETE', headers: authHeaders()}).catch(() => {});
    }
    setLocPrefs({...DEFAULT_LOC_PREFS, permissionStatus: 'denied'});
    setNearbyItems([]);
    setNearbyMeta(null);
    showToast('Location access revoked and saved coordinates removed.');
  };

  const handleToggleSave = async (article: SmartNewsArticle) => {
    if (!session?.accessToken) {
      showToast('Sign in to save articles.');
      return;
    }
    const nextSaved = !article.saved;
    const patch = (list: SmartNewsArticle[]) =>
      list.map((a) => (a.id === article.id ? {...a, saved: nextSaved} : a));
    setNearbyItems(patch);
    setGlobalItems(patch);
    setSearchItems(patch);
    setBreakingItems(patch);
    setRecommendedItems(patch);
    if (detailArticle?.id === article.id) {
      setDetailArticle({...detailArticle, saved: nextSaved});
    }
    if (nextSaved) {
      setSavedItems((prev) => [{...article, saved: true}, ...prev.filter((a) => a.id !== article.id)]);
    } else {
      setSavedItems((prev) => prev.filter((a) => a.id !== article.id));
    }

    await fetch(`/api/articles/${encodeURIComponent(article.id)}/save`, {
      method: 'POST',
      headers: authHeaders(),
    }).catch(() => {});
    void syncSavedArticleToFirestore(article, nextSaved).catch(() => {});
    showToast(nextSaved ? 'Article saved' : 'Removed from saved articles');
  };

  const handleAnalyzeWithAi = async (article: SmartNewsArticle) => {
    setAnalyzingId(article.id);
    try {
      const res = await fetch('/api/news/analyze', {
        method: 'POST',
        headers: {...authHeaders(), 'Content-Type': 'application/json'},
        body: JSON.stringify({articleId: article.id}),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        showToast(d.error || 'AI analysis unavailable right now.');
        return;
      }
      const {article: updated} = (await res.json()) as {article: SmartNewsArticle};
      const merged: SmartNewsArticle = {...updated, distanceKm: article.distanceKm, saved: article.saved};
      const replace = (list: SmartNewsArticle[]) =>
        list.map((a) => (a.id === merged.id ? merged : a));
      setNearbyItems(replace);
      setGlobalItems(replace);
      setSearchItems(replace);
      setDetailArticle(merged);
      showToast('AI analysis updated');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleSaveInterests = async (next: NewsInterestProfile) => {
    setInterests(next);
    if (session?.accessToken) {
      await fetch('/api/preferences/interests', {
        method: 'POST',
        headers: {...authHeaders(), 'Content-Type': 'application/json'},
        body: JSON.stringify(next),
      }).catch(() => {});
    }
    void syncInterestsToFirestore(next).catch(() => {});
    showToast('News preferences saved');
    void loadSideData();
  };

  const handleDeleteHistoryItem = async (id: string) => {
    setSearchHistory((prev) => prev.filter((h) => h.id !== id));
    if (session?.accessToken) {
      await fetch(`/api/preferences/history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      }).catch(() => {});
    }
  };

  const handleClearAllHistory = async () => {
    setSearchHistory([]);
    if (session?.accessToken) {
      await fetch('/api/preferences/history', {method: 'DELETE', headers: authHeaders()}).catch(() => {});
    }
    void clearSearchHistoryInFirestore().catch(() => {});
    showToast('Search history cleared');
  };

  const handleMarkNotifRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? {...n, read: true} : n)));
    if (session?.accessToken) {
      await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => {});
    }
    void markNewsNotificationReadInFirestore(id).catch(() => {});
  };

  const handleMarkAllNotifsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({...n, read: true})));
    if (session?.accessToken) {
      await fetch('/api/notifications/read-all', {method: 'POST', headers: authHeaders()}).catch(() => {});
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const allCombinedArticles = useMemo(() => {
    const map = new Map<string, SmartNewsArticle>();
    for (const a of [...nearbyItems, ...globalItems, ...searchItems, ...breakingItems]) {
      if (!map.has(a.id)) map.set(a.id, a);
    }
    return Array.from(map.values());
  }, [breakingItems, globalItems, nearbyItems, searchItems]);

  const categoryFilteredArticles = useMemo(
    () =>
      selectedCatView === 'all'
        ? allCombinedArticles
        : allCombinedArticles.filter((a) => a.categoryKey === selectedCatView),
    [allCombinedArticles, selectedCatView],
  );

  const activeWarnings = [
    ...(nearbyMeta?.warnings ?? []),
    ...(globalMeta?.warnings ?? []),
    ...(searchMeta?.warnings ?? []),
  ].filter((w, i, arr) => arr.indexOf(w) === i);

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow="Location-Aware Smart News Intelligence"
        title="Smart News"
        subtitle="Discover verified news within 100 km of your consented location or search worldwide."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Button tone="secondary" size="sm" onClick={() => setConsentOpen(true)}>
              <MapPin className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#14B8A6]" />
              {locLabel || 'Set location'}
            </Button>
            <Button
              tone="primary"
              size="sm"
              disabled={loading}
              onClick={() => {
                if (view === 'global') void fetchGlobal({force: true});
                else void fetchNearby({force: true});
                void loadSideData();
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Global Search Bar + Sub-Navigation */}
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search worldwide: Chennai traffic, Tamil Nadu government, India tech, World economy…"
              className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9] dark:focus:border-[#3B82F6]"
            />
          </div>
          <select
            value={searchScope}
            onChange={(e) => setSearchScope(e.target.value as NewsSearchScope)}
            aria-label="Search region scope"
            className="h-10 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs font-medium text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
          >
            <option value="worldwide">Worldwide</option>
            <option value="country">Country</option>
            <option value="state">State</option>
            <option value="district">District</option>
            <option value="city">City</option>
          </select>
          <Button type="submit" tone="primary" size="md" disabled={loading}>
            Search news
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
          <div
            data-scroll-x="true"
            className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {NEWS_PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setView(item.key);
                    setMoreMenuOpen(false);
                    if (item.key === 'global' && globalItems.length === 0) void fetchGlobal();
                    if (item.key === 'nearby' && nearbyItems.length === 0 && locPrefs.mode !== 'unset')
                      void fetchNearby();
                  }}
                  className={`dtd-tap inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 sm:px-2.5 ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6] dark:text-white'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'dtd-icon-pop' : ''}`} />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Grows into a menu: secondary News views stay tidy behind a single More button */}
          <div className="relative shrink-0">
            {(() => {
              const activeMore = NEWS_MORE_NAV.find((i) => i.key === view);
              return (
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((o) => !o)}
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                  className={`dtd-tap inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 sm:px-2.5 ${
                    activeMore || moreMenuOpen
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <span>{activeMore ? activeMore.label : 'More'}</span>
                  {unreadNotifs > 0 && !activeMore ? (
                    <span className="h-2 w-2 rounded-full bg-[#DC2626] dark:bg-[#EF4444]" aria-hidden="true" />
                  ) : null}
                  <BlurIconSwap stateKey={moreMenuOpen}>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        moreMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </BlurIconSwap>
                </button>
              );
            })()}

            {moreMenuOpen ? (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setMoreMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="menu"
                  className="dtd-grow-menu-top absolute top-full right-0 z-30 mt-2 w-56 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl dark:border-[#1E293B] dark:bg-[#121826]"
                >
                  {NEWS_MORE_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = view === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setView(item.key);
                          setMoreMenuOpen(false);
                        }}
                        className={`dtd-tap flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6]'
                            : 'text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          {item.label}
                        </span>
                        {item.key === 'notifications' && unreadNotifs > 0 ? (
                          <span
                            className={`font-mono-num rounded-full px-1.5 text-[10px] font-bold ${
                              active ? 'bg-white text-[#2563EB]' : 'bg-[#DC2626] text-white dark:bg-[#EF4444]'
                            }`}
                          >
                            {unreadNotifs}
                          </span>
                        ) : item.key === 'saved' && savedItems.length > 0 ? (
                          <span className="font-mono-num text-[10px] opacity-80">{savedItems.length}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </Card>

      {errorMsg ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#DC2626]/35 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#DC2626] dark:border-[#EF4444]/35 dark:bg-[#EF4444]/10 dark:text-[#FCA5A5]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {activeWarnings.length > 0 ? (
        <div className="rounded-xl border border-[#D97706]/30 bg-[#FEF3C7]/45 px-4 py-2.5 text-xs text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/10 dark:text-[#FCD34D]">
          {activeWarnings[0]}
        </div>
      ) : null}

      <div key={view} className="dtd-mask-reveal space-y-6">
      {/* ---- HOME DASHBOARD ---- */}
      {view === 'home' ? (
        <div className="space-y-6">
          {/* Location prompt banner when unset */}
          {locPrefs.mode === 'unset' ? (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    <MapPin className="h-4 w-4 text-[#2563EB] dark:text-[#3B82F6]" />
                    Enable location to discover news within 100 km
                  </div>
                  <p className="max-w-xl text-xs text-[#475569] dark:text-[#94A3B8]">
                    GPS permission is completely optional. Choose automatic GPS detection or pick a
                    city manually to unlock nearby updates, distance calculations, and the News Map.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button tone="primary" size="sm" onClick={() => setConsentOpen(true)}>
                    Choose location
                  </Button>
                  <Button tone="secondary" size="sm" onClick={() => setView('global')}>
                    Browse global news
                  </Button>
                </div>
              </div>
            </Card>
          ) : null}

          {/* Nearby 100 km highlights */}
          {locPrefs.mode !== 'unset' ? (
            <section className="space-y-3">
              <SectionTitle
                title={`Nearby within ${locPrefs.radiusKm} km · ${locLabel || 'Selected area'}`}
                right={
                  <button
                    type="button"
                    onClick={() => setView('nearby')}
                    className="cursor-pointer text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                  >
                    View all nearby
                  </button>
                }
              />
              {loading && nearbyItems.length === 0 ? (
                <NewsSkeletonGrid count={3} />
              ) : nearbyItems.length === 0 ? (
                <Card>
                  <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                    No geographically verified event articles found within {locPrefs.radiusKm} km yet.
                    Switch to Nearby to include unverified regional reports or widen your radius.
                  </p>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {nearbyItems.slice(0, 6).map((a) => (
                    <NewsArticleCard
                      key={a.id}
                      article={a}
                      onToggleSave={(art) => void handleToggleSave(art)}
                      onOpen={openArticle}
                    onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {/* Breaking & Important */}
          {breakingItems.length > 0 ? (
            <section className="space-y-3">
              <SectionTitle
                title="Important & breaking news"
                icon={<Flame className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" />}
                right={
                  <button
                    type="button"
                    onClick={() => setView('breaking')}
                    className="cursor-pointer text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                  >
                    See all breaking
                  </button>
                }
              />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {breakingItems.slice(0, 3).map((a) => (
                  <NewsArticleCard
                    key={a.id}
                    article={a}
                    onToggleSave={(art) => void handleToggleSave(art)}
                    onOpen={openArticle}
                    onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* Recommended + Trending */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-3 lg:col-span-8">
              <SectionTitle
                title="Recommended for you"
                icon={<Sparkles className="h-4 w-4 text-[#2563EB] dark:text-[#3B82F6]" />}
                right={
                  <button
                    type="button"
                    onClick={() => setView('personalization')}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Manage interests
                  </button>
                }
              />
              {recommendedItems.length === 0 && globalItems.length === 0 ? (
                <NewsSkeletonGrid count={4} />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(recommendedItems.length > 0 ? recommendedItems : globalItems)
                    .slice(0, 4)
                    .map((a) => (
                      <NewsArticleCard
                        key={a.id}
                        article={a}
                        onToggleSave={(art) => void handleToggleSave(art)}
                        onOpen={openArticle}
                    onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                      />
                    ))}
                </div>
              )}
            </section>

            <Card className="lg:col-span-4">
              <SectionTitle title="Trending topics" />
              {trendingTopics.length === 0 ? (
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Trending topics appear as live feeds are analyzed.
                </p>
              ) : (
                <div className="space-y-2">
                  {trendingTopics.slice(0, 8).map((t) => (
                    <button
                      key={t.topic}
                      type="button"
                      onClick={() => {
                        setSearchQ(t.topic);
                        void runSearch(t.topic);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-left text-xs transition-colors hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]/60 dark:border-[#1E293B] dark:hover:bg-[#3B82F6]/15"
                    >
                      <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {t.topic}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {t.count} stories
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Latest Global */}
          <section className="space-y-3">
            <SectionTitle
              title="Latest worldwide headlines"
              right={
                <button
                  type="button"
                  onClick={() => setView('global')}
                  className="cursor-pointer text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                >
                  Open Global News
                </button>
              }
            />
            {loading && globalItems.length === 0 ? (
              <NewsSkeletonGrid count={6} />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {globalItems.slice(0, 6).map((a) => (
                  <NewsArticleCard
                    key={a.id}
                    article={a}
                    compact
                    onToggleSave={(art) => void handleToggleSave(art)}
                    onOpen={openArticle}
                    onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* 17-Category Quick Navigation */}
          <Card>
            <SectionTitle title="Explore all 17 news categories" />
            <div className="flex flex-wrap gap-2">
              {SMART_NEWS_CATEGORIES.map((c) => (
                <Chip
                  key={c.key}
                  label={c.shortLabel}
                  dotColor={c.color}
                  onClick={() => {
                    setSelectedCatView(c.key);
                    setView('categories');
                  }}
                />
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {/* ---- NEARBY (100 km) ---- */}
      {view === 'nearby' ? (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {locLabel || 'No location selected'}
                </span>
                <span className="font-mono-num text-[#0D9488] dark:text-[#14B8A6]">
                  Radius {locPrefs.radiusKm} km
                </span>
                {nearbyUnlocatedCount > 0 ? (
                  <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-[#475569] dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={includeUnlocated}
                      onChange={(e) => setIncludeUnlocated(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    Include unverified regional ({nearbyUnlocatedCount})
                  </label>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={nearbySort}
                  onChange={(e) => setNearbySort(e.target.value as NewsSortMode)}
                  className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
                >
                  <option value="distance">Sort: Nearest</option>
                  <option value="recency">Sort: Latest</option>
                  <option value="importance">Sort: Most important</option>
                  <option value="relevance">Sort: Most relevant</option>
                </select>
                <select
                  value={nearbyCat}
                  onChange={(e) => setNearbyCat(e.target.value as 'all' | SmartNewsCategoryKey)}
                  className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
                >
                  <option value="all">All categories</option>
                  {SMART_NEWS_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          {locPrefs.mode === 'unset' ? (
            <Card>
              <div className="py-6 text-center">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Select a location to discover news within 100 km
                </p>
                <div className="mt-3">
                  <Button tone="primary" size="sm" onClick={() => setConsentOpen(true)}>
                    Allow GPS or choose city
                  </Button>
                </div>
              </div>
            </Card>
          ) : loading && nearbyItems.length === 0 ? (
            <NewsSkeletonGrid />
          ) : nearbyItems.length === 0 ? (
            <Card>
              <p className="py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                No matching news articles found within {locPrefs.radiusKm} km. Try widening your
                radius or checking Global News.
              </p>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {nearbyItems.map((a) => (
                  <NewsArticleCard
                    key={a.id}
                    article={a}
                    onToggleSave={(art) => void handleToggleSave(art)}
                    onOpen={openArticle}
                    onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                  />
                ))}
              </div>
              {nearbyMeta?.hasMore ? (
                <div className="flex justify-center">
                  <Button
                    tone="secondary"
                    size="sm"
                    disabled={loading}
                    onClick={() =>
                      void fetchNearby({page: (nearbyMeta.page ?? 1) + 1, append: true})
                    }
                  >
                    Load more nearby news
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {/* ---- BREAKING ---- */}
      {view === 'breaking' ? (
        <div className="space-y-4">
          {breakingItems.length === 0 ? (
            <Card>
              <p className="py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                No breaking or rapidly developing stories detected right now.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {breakingItems.map((a) => (
                <NewsArticleCard
                  key={a.id}
                  article={a}
                  onToggleSave={(art) => void handleToggleSave(art)}
                  onOpen={openArticle}
                  onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ---- GLOBAL ---- */}
      {view === 'global' ? (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              {(['worldwide', 'country', 'state', 'district', 'city'] as NewsSearchScope[]).map(
                (s) => (
                  <Chip
                    key={s}
                    label={s.charAt(0).toUpperCase() + s.slice(1)}
                    selected={globalScope === s}
                    onClick={() => setGlobalScope(s)}
                  />
                ),
              )}
              <input
                type="text"
                value={globalRegion}
                onChange={(e) => setGlobalRegion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void fetchGlobal({force: true});
                }}
                placeholder="Region (e.g., India, Tamil Nadu, Europe)"
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <select
                value={globalCat}
                onChange={(e) => setGlobalCat(e.target.value as 'all' | SmartNewsCategoryKey)}
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              >
                <option value="all">All categories</option>
                {SMART_NEWS_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={globalDate}
                onChange={(e) => setGlobalDate(e.target.value as NewsDateRange)}
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              >
                <option value="any">Any date</option>
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
              </select>
              <select
                value={globalSource}
                onChange={(e) => setGlobalSource(e.target.value)}
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              >
                <option value="all">All sources</option>
                {(globalMeta?.sources ?? []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <Button tone="primary" size="sm" onClick={() => void fetchGlobal({force: true})}>
                Apply
              </Button>
            </div>
          </Card>

          {loading && globalItems.length === 0 ? (
            <NewsSkeletonGrid />
          ) : globalItems.length === 0 ? (
            <Card>
              <p className="py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                No global stories matched your filters.
              </p>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {globalItems.map((a) => (
                  <NewsArticleCard
                    key={a.id}
                    article={a}
                    onToggleSave={(art) => void handleToggleSave(art)}
                    onOpen={openArticle}
                    onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                  />
                ))}
              </div>
              {globalMeta?.hasMore ? (
                <div className="flex justify-center">
                  <Button
                    tone="secondary"
                    size="sm"
                    disabled={loading}
                    onClick={() =>
                      void fetchGlobal({page: (globalMeta.page ?? 1) + 1, append: true})
                    }
                  >
                    Load more global news
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {/* ---- SEARCH ---- */}
      {view === 'search' ? (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchRegion}
                onChange={(e) => setSearchRegion(e.target.value)}
                placeholder="Place filter (optional)"
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <select
                value={searchCat}
                onChange={(e) => setSearchCat(e.target.value as 'all' | SmartNewsCategoryKey)}
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              >
                <option value="all">All categories</option>
                {SMART_NEWS_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value as NewsDateRange)}
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              >
                <option value="any">Any date</option>
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
              </select>
              <select
                value={searchSource}
                onChange={(e) => setSearchSource(e.target.value)}
                className="h-8 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 text-xs dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              >
                <option value="all">All sources</option>
                {(searchMeta?.sources ?? []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <Button tone="secondary" size="sm" onClick={() => void runSearch()}>
                Re-run search
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#64748B] dark:text-[#94A3B8]">Try:</span>
              {[
                'Chennai traffic updates',
                'Tamil Nadu government',
                'India technology news',
                'World economy',
                'Artificial intelligence',
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setSearchQ(ex);
                    void runSearch(ex);
                  }}
                  className="cursor-pointer rounded-md border border-[#E2E8F0] px-2 py-0.5 text-[#2563EB] hover:bg-[#EFF6FF] dark:border-[#1E293B] dark:text-[#3B82F6] dark:hover:bg-[#3B82F6]/15"
                >
                  {ex}
                </button>
              ))}
            </div>
          </Card>

          {loading ? (
            <NewsSkeletonGrid />
          ) : !searchPerformed ? (
            <Card>
              <p className="py-10 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                Search any topic, person, event, organization, or place across all regions worldwide.
              </p>
            </Card>
          ) : searchItems.length === 0 ? (
            <Card>
              <p className="py-10 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                No articles matched your search. Try broadening your terms or date filter.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {searchItems.map((a) => (
                <NewsArticleCard
                  key={a.id}
                  article={a}
                  onToggleSave={(art) => void handleToggleSave(art)}
                  onOpen={openArticle}
                  onAnalyze={(art) => void handleAnalyzeWithAi(art)}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ---- NEWS MAP ---- */}
      {view === 'map' ? (
        <Card>
          <NewsMap
            centerLat={locPrefs.latitude}
            centerLon={locPrefs.longitude}
            locationLabel={locLabel}
            radiusKm={locPrefs.radiusKm || 100}
            articles={allCombinedArticles}
            isDark={isDark}
            onToggleSave={(art) => void handleToggleSave(art)}
            onSelectArticle={setDetailArticle}
            onRequestLocation={() => setConsentOpen(true)}
          />
        </Card>
      ) : null}

      {/* ---- CATEGORIES (All 17) ---- */}
      {view === 'categories' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {SMART_NEWS_CATEGORIES.map((c) => {
              const active = selectedCatView === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelectedCatView(active ? 'all' : c.key)}
                  className={`cursor-pointer rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[#2563EB] bg-[#EFF6FF] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#2563EB]/40 dark:border-[#1E293B] dark:bg-[#121826]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="h-3 w-3 rounded-full" style={{backgroundColor: c.color}} />
                    <span className="font-mono-num text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      {catCounts[c.key] ?? 0}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    {c.label}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {categoryFilteredArticles.map((a) => (
              <NewsArticleCard
                key={a.id}
                article={a}
                onToggleSave={(art) => void handleToggleSave(art)}
                onOpen={openArticle}
                  onAnalyze={(art) => void handleAnalyzeWithAi(art)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* ---- SAVED ---- */}
      {view === 'saved' ? (
        savedItems.length === 0 ? (
          <Card>
            <p className="py-10 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
              You haven&apos;t saved any news articles yet. Tap the bookmark icon on any story to keep
              it here.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {savedItems.map((a) => (
              <NewsArticleCard
                key={a.id}
                article={a}
                onToggleSave={(art) => void handleToggleSave(art)}
                onOpen={openArticle}
                  onAnalyze={(art) => void handleAnalyzeWithAi(art)}
              />
            ))}
          </div>
        )
      ) : null}

      {/* ---- FOLLOWED TOPICS ---- */}
      {view === 'topics' ? (
        <FollowedTopicsPanel interests={interests} onSave={handleSaveInterests} />
      ) : null}

      {/* ---- NOTIFICATIONS ---- */}
      {view === 'notifications' ? (
        <NotificationsPanel
          notifications={notifications}
          interests={interests}
          onSaveInterests={handleSaveInterests}
          onMarkRead={handleMarkNotifRead}
          onMarkAllRead={handleMarkAllNotifsRead}
          onNotifyToast={showToast}
        />
      ) : null}

      {/* ---- LOCATION SETTINGS ---- */}
      {view === 'location' ? (
        <LocationSettingsPanel
          prefs={locPrefs}
          busy={gpsBusy}
          onRequestGps={() => setConsentOpen(true)}
          onSelectManual={handleSelectManual}
          onUpdateRadius={async (km) => {
            await persistLocationPrefs({...locPrefs, radiusKm: km});
          }}
          onRevokeLocation={handleRevokeLocation}
        />
      ) : null}

      {/* ---- PERSONALIZATION ---- */}
      {view === 'personalization' ? (
        <PersonalizationPanel
          interests={interests}
          searchHistory={searchHistory}
          onSaveInterests={handleSaveInterests}
          onDeleteHistoryItem={handleDeleteHistoryItem}
          onClearAllHistory={handleClearAllHistory}
        />
      ) : null}

      </div>

      <LocationConsentModal
        open={consentOpen}
        busy={gpsBusy}
        errorText={gpsError}
        onClose={() => {
          setConsentOpen(false);
          setGpsError(null);
        }}
        onAllowGps={() => void handleAllowGps()}
        onSelectManual={(place) => void handleSelectManual(place)}
      />

      <NewsDetailModal
        article={detailArticle}
        analyzing={Boolean(detailArticle && analyzingId === detailArticle.id)}
        originRect={detailOriginRect}
        onClose={closeArticle}
        onToggleSave={(art) => void handleToggleSave(art)}
        onAnalyzeWithAi={(art) => void handleAnalyzeWithAi(art)}
      />
    </div>
  );
}
