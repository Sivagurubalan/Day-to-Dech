import {useState} from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Crosshair,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatRelativeTime,
  SMART_NEWS_CATEGORIES,
  type LocationSuggestion,
  type NewsInterestProfile,
  type NewsLocationPrefs,
  type NewsNotificationEntry,
  type NewsNotificationFrequency,
  type NewsNotificationKind,
  type NewsSearchHistoryEntry,
  type SmartNewsCategoryKey,
} from '../../shared';
import {Button, Card, Chip, SectionTitle} from '../ui';

const NOTIF_KINDS: Array<{key: NewsNotificationKind; label: string; desc: string}> = [
  {key: 'breaking', label: 'Breaking news', desc: 'Major urgent developments within your radius or globally'},
  {key: 'local', label: 'Local developments', desc: 'High-importance verified updates within 100 km'},
  {key: 'government', label: 'Government announcements', desc: 'Civic notices, public orders, and municipal alerts'},
  {key: 'weather', label: 'Weather alerts', desc: 'Live rain, wind, heatwave, and storm advisories'},
  {key: 'topic', label: 'Followed topics', desc: 'New stories matching topics you explicitly follow'},
];

interface FollowedTopicsPanelProps {
  interests: NewsInterestProfile;
  onSave: (next: NewsInterestProfile) => Promise<void>;
}

export function FollowedTopicsPanel({interests, onSave}: FollowedTopicsPanelProps) {
  const [topicInput, setTopicInput] = useState('');
  const [locInput, setLocInput] = useState('');

  const addTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = topicInput.trim();
    if (!val || interests.followedTopics.includes(val)) return;
    await onSave({...interests, followedTopics: [...interests.followedTopics, val].slice(0, 25)});
    setTopicInput('');
  };

  const addLoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = locInput.trim();
    if (!val || interests.followedLocations.includes(val)) return;
    await onSave({
      ...interests,
      followedLocations: [...interests.followedLocations, val].slice(0, 15),
    });
    setLocInput('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <SectionTitle title="Followed topics" />
        <p className="mb-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          Track subjects, organizations, or events to boost them in your recommendations.
        </p>
        <form onSubmit={addTopic} className="mb-4 flex gap-2">
          <input
            type="text"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder="e.g., ISRO, AI regulation, Chennai Metro"
            className="h-9 flex-1 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 text-sm text-[#09090B] dark:border-[#32323A] dark:bg-[#09090B] dark:text-[#E4E4E7]"
          />
          <Button type="submit" tone="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Follow
          </Button>
        </form>
        {interests.followedTopics.length === 0 ? (
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            No topics followed yet. Add a topic above to personalize your feed.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {interests.followedTopics.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1 text-xs font-medium text-[#09090B] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
              >
                {t}
                <button
                  type="button"
                  onClick={() =>
                    void onSave({
                      ...interests,
                      followedTopics: interests.followedTopics.filter((x) => x !== t),
                    })
                  }
                  aria-label={`Unfollow ${t}`}
                  className="cursor-pointer text-[#71717A] hover:text-[#DC2626] dark:hover:text-[#EF4444]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle title="Followed locations" />
        <p className="mb-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          Receive recommendations for additional cities, districts, or states beyond your 100 km radius.
        </p>
        <form onSubmit={addLoc} className="mb-4 flex gap-2">
          <input
            type="text"
            value={locInput}
            onChange={(e) => setLocInput(e.target.value)}
            placeholder="e.g., Madurai, Bengaluru, London"
            className="h-9 flex-1 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 text-sm text-[#09090B] dark:border-[#32323A] dark:bg-[#09090B] dark:text-[#E4E4E7]"
          />
          <Button type="submit" tone="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
        {interests.followedLocations.length === 0 ? (
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            No extra locations followed yet.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {interests.followedLocations.map((loc) => (
              <span
                key={loc}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A]/30 bg-[#F4F4F5] px-2.5 py-1 text-xs font-medium text-[#27272A] dark:border-[#E4E4E7]/35 dark:bg-white/15 dark:text-[#E4E4E7]"
              >
                <MapPin className="h-3 w-3" />
                {loc}
                <button
                  type="button"
                  onClick={() =>
                    void onSave({
                      ...interests,
                      followedLocations: interests.followedLocations.filter((x) => x !== loc),
                    })
                  }
                  aria-label={`Remove ${loc}`}
                  className="cursor-pointer opacity-75 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

interface NotificationsPanelProps {
  notifications: NewsNotificationEntry[];
  interests: NewsInterestProfile;
  onSaveInterests: (next: NewsInterestProfile) => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onNotifyToast: (msg: string) => void;
}

export function NotificationsPanel({
  notifications,
  interests,
  onSaveInterests,
  onMarkRead,
  onMarkAllRead,
  onNotifyToast,
}: NotificationsPanelProps) {
  const [browserPerm, setBrowserPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const requestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotifyToast('Browser notifications are not supported on this device.');
      return;
    }
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    onNotifyToast(
      perm === 'granted'
        ? 'Browser news alerts enabled'
        : perm === 'denied'
          ? 'Browser notifications blocked in browser settings'
          : 'Notification request dismissed',
    );
  };

  const toggleKind = (kind: NewsNotificationKind) => {
    const exists = interests.notifyCategories.includes(kind);
    const nextKinds = exists
      ? interests.notifyCategories.filter((k) => k !== kind)
      : [...interests.notifyCategories, kind];
    void onSaveInterests({...interests, notifyCategories: nextKinds});
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <SectionTitle
          title={`News alerts (${unreadCount} unread)`}
          right={
            unreadCount > 0 ? (
              <Button tone="ghost" size="sm" onClick={() => void onMarkAllRead()}>
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </Button>
            ) : null
          }
        />
        {notifications.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
            No news alerts yet. High-importance local, breaking, weather, and followed-topic updates
            will appear here without repeating duplicates.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#222228]">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => void onMarkRead(n.id)}
                className={`cursor-pointer py-3.5 first:pt-0 last:pb-0 ${n.read ? 'opacity-65' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!n.read ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#09090B] dark:bg-white" />
                    ) : null}
                    <span className="text-sm font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {n.title}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium capitalize text-[#27272A] dark:text-[#E4E4E7]">
                    {n.kind}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  {n.body}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                  <span>{formatRelativeTime(n.createdAt)}</span>
                  {n.articleUrl ? (
                    <a
                      href={n.articleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-medium text-[#09090B] hover:underline dark:text-white"
                    >
                      Open source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="lg:col-span-5">
        <SectionTitle title="Alert preferences" />
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E4E4E7] bg-[#F4F4F5] p-3.5 dark:border-[#222228] dark:bg-[#09090B]">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                Browser notifications
              </div>
              <span className="text-[11px] capitalize text-[#52525B] dark:text-[#A1A1AA]">
                {browserPerm}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
              Requested separately and only when you opt in below.
            </p>
            <div className="mt-3">
              {browserPerm === 'granted' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] dark:text-[#22C55E]">
                  <Bell className="h-3.5 w-3.5" />
                  Enabled in this browser
                </span>
              ) : (
                <Button tone="primary" size="sm" onClick={() => void requestBrowserPermission()}>
                  {browserPerm === 'denied' ? (
                    <BellOff className="h-3.5 w-3.5" />
                  ) : (
                    <Bell className="h-3.5 w-3.5" />
                  )}
                  Enable browser alerts
                </Button>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[#09090B] dark:text-[#E4E4E7]">
              Alert frequency
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(['realtime', 'hourly', 'daily', 'off'] as NewsNotificationFrequency[]).map((f) => (
                <Chip
                  key={f}
                  label={
                    f === 'realtime'
                      ? 'Real-time'
                      : f === 'hourly'
                        ? 'Hourly digest'
                        : f === 'daily'
                          ? 'Daily digest'
                          : 'Off'
                  }
                  selected={interests.notificationFrequency === f}
                  onClick={() => void onSaveInterests({...interests, notificationFrequency: f})}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[#09090B] dark:text-[#E4E4E7]">
              Alert categories
            </p>
            <div className="space-y-2">
              {NOTIF_KINDS.map((k) => {
                const active = interests.notifyCategories.includes(k.key);
                return (
                  <label
                    key={k.key}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E4E4E7] p-2.5 text-xs dark:border-[#222228]"
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleKind(k.key)}
                      className="mt-0.5 accent-[#09090B]"
                    />
                    <span>
                      <span className="block font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                        {k.label}
                      </span>
                      <span className="text-[#52525B] dark:text-[#A1A1AA]">{k.desc}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

interface LocationSettingsPanelProps {
  prefs: NewsLocationPrefs;
  busy: boolean;
  onRequestGps: () => void;
  onSelectManual: (place: LocationSuggestion) => Promise<void>;
  onUpdateRadius: (radiusKm: number) => Promise<void>;
  onRevokeLocation: () => Promise<void>;
}

export function LocationSettingsPanel({
  prefs,
  busy,
  onRequestGps,
  onSelectManual,
  onUpdateRadius,
  onRevokeLocation,
}: LocationSettingsPanelProps) {
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQ.trim().length < 2) return;
    setSearching(true);
    try {
      const r = await fetch(`/api/location/search?q=${encodeURIComponent(searchQ.trim())}`);
      if (r.ok) {
        const d = (await r.json()) as {suggestions?: LocationSuggestion[]};
        setResults(d.suggestions ?? []);
      }
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <SectionTitle title="Active location & GPS consent" />
        <dl className="mb-4 divide-y divide-[#E4E4E7] text-xs dark:divide-[#222228]">
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#52525B] dark:text-[#A1A1AA]">Mode</dt>
            <dd className="font-semibold capitalize text-[#09090B] dark:text-[#E4E4E7]">
              {prefs.mode === 'gps' ? 'Consented GPS' : prefs.mode === 'manual' ? 'Manual selection' : 'Not set'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#52525B] dark:text-[#A1A1AA]">Location</dt>
            <dd className="text-right font-semibold text-[#09090B] dark:text-[#E4E4E7]">
              {[prefs.city, prefs.district, prefs.state, prefs.country]
                .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
                .join(', ') || 'None selected'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#52525B] dark:text-[#A1A1AA]">Coordinates</dt>
            <dd className="font-mono-num text-[#09090B] dark:text-[#E4E4E7]">
              {typeof prefs.latitude === 'number' && typeof prefs.longitude === 'number'
                ? `${prefs.latitude.toFixed(4)}, ${prefs.longitude.toFixed(4)}`
                : '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#52525B] dark:text-[#A1A1AA]">Nearby radius</dt>
            <dd className="font-mono-num font-semibold text-[#09090B] dark:text-white">
              {prefs.radiusKm} km
            </dd>
          </div>
        </dl>

        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-[#09090B] dark:text-[#E4E4E7]">
            Discovery radius
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[25, 50, 100, 150, 250].map((km) => (
              <Chip
                key={km}
                label={`${km} km`}
                selected={prefs.radiusKm === km}
                onClick={() => void onUpdateRadius(km)}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button tone="primary" size="sm" disabled={busy} onClick={onRequestGps}>
            <Crosshair className="h-3.5 w-3.5" />
            {busy ? 'Detecting…' : 'Use / refresh GPS'}
          </Button>
          {prefs.mode !== 'unset' ? (
            confirmRevoke ? (
              <div className="flex items-center gap-2">
                <Button
                  tone="danger"
                  size="sm"
                  onClick={async () => {
                    await onRevokeLocation();
                    setConfirmRevoke(false);
                  }}
                >
                  Confirm revoke
                </Button>
                <Button tone="ghost" size="sm" onClick={() => setConfirmRevoke(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button tone="danger" size="sm" onClick={() => setConfirmRevoke(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Revoke location access
              </Button>
            )
          ) : null}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-[#F4F4F5] p-3 text-xs text-[#52525B] dark:bg-[#09090B] dark:text-[#A1A1AA]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#22C55E]" />
          <span>
            GPS is never forced. Revoking location deletes your saved coordinates immediately while
            keeping Global News and search available.
          </span>
        </div>
      </Card>

      <Card>
        <SectionTitle title="Manual location selection" />
        <p className="mb-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          Choose any city, district, state, or country when GPS is unavailable or declined.
        </p>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="e.g., Chennai, Coimbatore, Tokyo, London"
            className="h-10 flex-1 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 text-sm text-[#09090B] dark:border-[#32323A] dark:bg-[#09090B] dark:text-[#E4E4E7]"
          />
          <Button type="submit" tone="primary" size="sm" disabled={searching}>
            <Search className="h-3.5 w-3.5" />
            Find
          </Button>
        </form>
        {results.length > 0 ? (
          <div className="mt-3 divide-y divide-[#E4E4E7] rounded-xl border border-[#E4E4E7] dark:divide-[#222228] dark:border-[#222228]">
            {results.map((r) => (
              <button
                key={`${r.label}-${r.latitude}`}
                type="button"
                onClick={async () => {
                  await onSelectManual(r);
                  setResults([]);
                  setSearchQ('');
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-[#F4F4F5] dark:hover:bg-white/15"
              >
                <span className="font-semibold text-[#09090B] dark:text-[#E4E4E7]">{r.label}</span>
                <span className="font-mono-num shrink-0 text-[10px] text-[#71717A] dark:text-[#A1A1AA]">
                  {r.latitude.toFixed(2)}, {r.longitude.toFixed(2)}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

interface PersonalizationPanelProps {
  interests: NewsInterestProfile;
  searchHistory: NewsSearchHistoryEntry[];
  onSaveInterests: (next: NewsInterestProfile) => Promise<void>;
  onDeleteHistoryItem: (id: string) => Promise<void>;
  onClearAllHistory: () => Promise<void>;
}

export function PersonalizationPanel({
  interests,
  searchHistory,
  onSaveInterests,
  onDeleteHistoryItem,
  onClearAllHistory,
}: PersonalizationPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const toggleCategory = (key: SmartNewsCategoryKey) => {
    const exists = interests.preferredCategories.includes(key);
    const next = exists
      ? interests.preferredCategories.filter((c) => c !== key)
      : [...interests.preferredCategories, key];
    void onSaveInterests({...interests, preferredCategories: next});
  };

  return (
    <div className="space-y-6">
      <Card>
        <SectionTitle title="Preferred news categories" />
        <p className="mb-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          Select categories you want prioritized in your Home and Recommended feeds.
        </p>
        <div className="flex flex-wrap gap-2">
          {SMART_NEWS_CATEGORIES.map((c) => (
            <Chip
              key={c.key}
              label={c.shortLabel}
              dotColor={c.color}
              selected={interests.preferredCategories.includes(c.key)}
              onClick={() => toggleCategory(c.key)}
            />
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle
          title={`Search history (${searchHistory.length})`}
          right={
            searchHistory.length > 0 ? (
              confirmClear ? (
                <div className="flex items-center gap-2">
                  <Button
                    tone="danger"
                    size="sm"
                    onClick={async () => {
                      await onClearAllHistory();
                      setConfirmClear(false);
                    }}
                  >
                    Confirm delete
                  </Button>
                  <Button tone="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button tone="danger" size="sm" onClick={() => setConfirmClear(true)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear history
                </Button>
              )
            ) : null
          }
        />
        {searchHistory.length === 0 ? (
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
            No search history stored. Your searches help personalize recommendations only when kept here.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#222228]">
            {searchHistory.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                    {h.queryText}
                  </span>
                  <span className="ml-2 text-[#71717A] capitalize dark:text-[#A1A1AA]">
                    {h.scope} · {formatRelativeTime(h.createdAt)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteHistoryItem(h.id)}
                  aria-label={`Delete search "${h.queryText}"`}
                  className="cursor-pointer rounded p-1 text-[#71717A] hover:text-[#DC2626] dark:hover:text-[#EF4444]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
