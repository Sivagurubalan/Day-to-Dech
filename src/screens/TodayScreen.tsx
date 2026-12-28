import {useEffect, useMemo, useState} from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  ExternalLink,
  MapPin,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  classifyGpsAccuracy,
  formatConfidenceArea,
  formatCoord,
  formatRelativeTime,
  type LocalNewsItem,
  type NewsScope,
  type TaskCategory,
} from '../shared';
import {
  Badge,
  Button,
  Card,
  Chip,
  ScreenHeader,
  SectionTitle,
  StatTile,
  WeekCalendarStrip,
} from '../components/ui';
import {useApp} from '../store/AppContext';
import {formatTimer} from '../store/helpers';

const NEWS_IMAGES: Record<LocalNewsItem['imageKey'], string> = {
  civic: '/src/assets/news/civic.jpg',
  community: '/src/assets/news/community.jpg',
  weather: '/src/assets/news/weather.jpg',
};

export function TodayScreen() {
  const {
    session,
    state,
    insights,
    navigate,
    showToast,
    startSession,
    stopSession,
    quickLog,
    undoHabitLog,
    addNote,
    setDraft,
    resolveAlert,
    reopenAlert,
    detectGpsLocation,
    saveLocation,
    refreshLocalNews,
    newsMeta,
    isNewsLoading,
    markNewsRead,
    saveNewsToJournal,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<TaskCategory>(state.lastFocusCategory);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [ritualMode, setRitualMode] = useState<'morning' | 'evening'>(() =>
    new Date().getHours() < 16 ? 'morning' : 'evening',
  );
  const [newsScope, setNewsScope] = useState<'all' | NewsScope>('all');
  const [readerItem, setReaderItem] = useState<LocalNewsItem | null>(null);
  const [readerIndex, setReaderIndex] = useState(0);
  const [cityInput, setCityInput] = useState(state.userLocation.city);
  const [districtInput, setDistrictInput] = useState(state.userLocation.district);
  const [locBusy, setLocBusy] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCityInput(state.userLocation.city);
    setDistrictInput(state.userLocation.district);
  }, [state.userLocation.city, state.userLocation.district]);

  useEffect(() => {
    setSelectedCategory(state.lastFocusCategory);
  }, [state.lastFocusCategory]);

  useEffect(() => {
    if (!state.activeSession) {
      setSessionSeconds(0);
      return;
    }
    const startMs = new Date(state.activeSession.startedAt).getTime();
    setSessionSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    const id = window.setInterval(() => {
      setSessionSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.activeSession]);

  const pendingEvents = useMemo(() => state.events.filter((e) => !e.choice), [state.events]);
  const filteredNews = useMemo(
    () =>
      newsScope === 'all'
        ? state.localNews
        : state.localNews.filter((n) => n.scope === newsScope),
    [newsScope, state.localNews],
  );

  // Pull real live weather & AQI metrics from the latest Open-Meteo briefing item (no mock values)
  const liveWeather = useMemo(
    () => state.localNews.find((n) => n.weatherMetrics)?.weatherMetrics ?? null,
    [state.localNews],
  );

  const progressPct = state.activeSession
    ? Math.min(100, ((sessionSeconds % 1500) / 1500) * 100)
    : 0;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressPct / 100);

  const handleSaveRitual = () => {
    const p1 = state.drafts.morningPromptOne.trim();
    const p2 = state.drafts.morningPromptTwo.trim();
    if (!p1 && !p2) {
      showToast('Write at least one line to save.');
      return;
    }
    const label = ritualMode === 'morning' ? 'Morning plan' : 'Evening note';
    addNote('focus', `[${label}] ${[p1, p2].filter(Boolean).join(' · ')}`);
    setDraft('morningPromptOne', '');
    setDraft('morningPromptTwo', '');
    showToast(`${label} saved`);
  };

  const handleGps = async () => {
    setLocBusy(true);
    const res = await detectGpsLocation();
    setLocBusy(false);
    showToast(res.message);
  };

  const handleSaveAddress = async () => {
    if (!cityInput.trim() && !districtInput.trim()) return;
    setLocBusy(true);
    await saveLocation({
      city: cityInput.trim(),
      neighborhood: cityInput.trim(),
      district: districtInput.trim() || `${cityInput.trim()} District`,
    });
    setLocBusy(false);
    showToast('Local briefing updated');
  };

  const openReader = (item: LocalNewsItem) => {
    const idx = filteredNews.findIndex((n) => n.id === item.id);
    setReaderIndex(idx >= 0 ? idx : 0);
    setReaderItem(item);
    markNewsRead(item.id);
  };

  const turnPage = (dir: 1 | -1) => {
    if (filteredNews.length === 0) return;
    const next = (readerIndex + dir + filteredNews.length) % filteredNews.length;
    setReaderIndex(next);
    const item = filteredNews[next];
    setReaderItem(item);
    markNewsRead(item.id);
  };

  const firstName = session?.user.name?.split(' ')[0] || 'there';
  const greeting =
    new Date().getHours() < 12
      ? 'Good morning'
      : new Date().getHours() < 18
        ? 'Good afternoon'
        : 'Good evening';

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow={new Date().toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}
        title={`${greeting}, ${firstName}`}
        subtitle="Focus blocks, due reminders, daily notes, and live local district briefings."
        right={
          <>
            <Button tone="secondary" size="sm" onClick={() => navigate('Habits')}>
              Rituals &amp; Notes
            </Button>
            <Button tone="secondary" size="sm" onClick={() => navigate('Insights')}>
              Insights
            </Button>
          </>
        }
      />

      {/* Row 1: Stitch 3D Gyroscopic Focus Timer + Weekly Activity */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <Card variant="glass" className="card-3d flex flex-col justify-between lg:col-span-6">
          <SectionTitle
            title="Focus session"
            right={
              <Badge
                label={state.activeSession ? 'Running' : 'Idle'}
                tone={state.activeSession ? 'emerald' : 'neutral'}
              />
            }
          />
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            {/* 3D Gyroscopic Circular Progress Ring */}
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center scene-3d">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border border-[#27272A]/35 animate-orbit-3d dark:border-[#E4E4E7]/40"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-full border border-[#09090B]/30 animate-orbit-3d-counter dark:border-white/35"
              />
              <svg className="h-32 w-32 -rotate-90 layer-z-12" viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-[#E4E4E7] dark:text-[#222228]"
                  strokeWidth="8"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className={
                    state.activeSession
                      ? 'text-[#16A34A] dark:text-[#22C55E]'
                      : 'text-[#09090B] dark:text-white'
                  }
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={state.activeSession ? dashOffset : circumference * 0.28}
                  style={{transition: 'stroke-dashoffset 280ms ease-out'}}
                />
              </svg>
              <div className="absolute text-center layer-z-24">
                <div className="font-mono-num text-xl font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                  {state.activeSession ? formatTimer(sessionSeconds) : '25:00'}
                </div>
                <div className="text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  {state.activeSession ? 'elapsed' : 'target'}
                </div>
              </div>
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="font-display text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {CATEGORY_META[state.activeSession ? state.activeSession.category : selectedCategory].label}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {CATEGORY_META[state.activeSession ? state.activeSession.category : selectedCategory].description}
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                {state.activeSession ? (
                  <Button
                    tone="success"
                    size="sm"
                    onClick={() => {
                      stopSession();
                      showToast('Focus session saved');
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Complete &amp; Save
                  </Button>
                ) : (
                  <Button
                    tone="primary"
                    size="sm"
                    onClick={() => {
                      startSession(selectedCategory);
                      showToast(`Started ${CATEGORY_META[selectedCategory].label}`);
                    }}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Start Focus
                  </Button>
                )}
                <Button
                  tone="secondary"
                  size="sm"
                  onClick={() => {
                    const hid = quickLog('health');
                    showToast('Logged health check-in', () => undoHabitLog(hid));
                  }}
                >
                  Quick Check-in
                </Button>
              </div>
            </div>
          </div>

          {!state.activeSession ? (
            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#E4E4E7] pt-4 dark:border-[#222228]">
              {(['work', 'focus', 'health', 'admin', 'chores', 'social'] as TaskCategory[]).map(
                (cat) => (
                  <Chip
                    key={cat}
                    label={CATEGORY_META[cat].label.split(' ')[0]}
                    dotColor={CATEGORY_META[cat].color}
                    selected={selectedCategory === cat}
                    onClick={() => setSelectedCategory(cat)}
                  />
                ),
              )}
            </div>
          ) : null}
        </Card>

        <Card variant="glass" className="card-3d flex flex-col justify-between lg:col-span-6">
          <div>
            <SectionTitle
              title="Weekly consistency"
              right={<Badge label={`${insights.streak}-day streak`} tone="emerald" />}
            />
            <WeekCalendarStrip days={insights.thisWeek} />
          </div>

          <div className="mt-6 grid grid-cols-3 gap-4">
            <StatTile label="Focus minutes" value={insights.totalMinutes} />
            <StatTile
              label="Adherence"
              value={`${Math.round(insights.completionRate * 100)}%`}
              accent={undefined}
            />
            <StatTile label="Pending alerts" value={pendingEvents.length} />
          </div>
        </Card>
      </div>

      {/* Row 2: Daily Note + Due Reminders */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <Card variant="glass" className="lg:col-span-7">
          <SectionTitle
            title={ritualMode === 'morning' ? 'Morning plan' : 'Evening reflection'}
            right={
              <div className="flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 dark:border-[#222228] dark:bg-[#09090B]">
                <button
                  type="button"
                  onClick={() => setRitualMode('morning')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    ritualMode === 'morning'
                      ? 'bg-[#09090B] text-white shadow-xs dark:bg-white dark:text-[#09090B]'
                      : 'text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Morning
                </button>
                <button
                  type="button"
                  onClick={() => setRitualMode('evening')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    ritualMode === 'evening'
                      ? 'bg-[#09090B] text-white shadow-xs dark:bg-white dark:text-[#09090B]'
                      : 'text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Evening
                </button>
              </div>
            }
          />
          <div className="space-y-3">
            <input
              type="text"
              value={state.drafts.morningPromptOne}
              onChange={(e) => setDraft('morningPromptOne', e.target.value)}
              placeholder={
                ritualMode === 'morning'
                  ? 'Primary goal for today'
                  : 'Key win or takeaway from today'
              }
              className="h-10 w-full rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#09090B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#09090B]/20 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7] dark:focus:border-[#FFFFFF]"
            />
            <textarea
              rows={2}
              value={state.drafts.morningPromptTwo}
              onChange={(e) => setDraft('morningPromptTwo', e.target.value)}
              placeholder={
                ritualMode === 'morning'
                  ? 'Notes, blockers, or schedule adjustments'
                  : 'First step to prepare for tomorrow'
              }
              className="w-full resize-none rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#09090B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#09090B]/20 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7] dark:focus:border-[#FFFFFF]"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                Saved automatically as draft
              </span>
              <Button tone="primary" size="sm" onClick={handleSaveRitual}>
                Save entry
              </Button>
            </div>
          </div>
        </Card>

        <Card variant="glass" className="lg:col-span-5">
          <SectionTitle
            title="Due reminders"
            right={
              <button
                type="button"
                onClick={() => navigate('Alerts')}
                className="cursor-pointer text-xs font-semibold text-[#09090B] hover:underline dark:text-white"
              >
                View all
              </button>
            }
          />
          {pendingEvents.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#09090B] dark:text-[#E4E4E7]">All caught up</p>
              <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                No pending reminders right now.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7] dark:divide-[#222228]">
              {pendingEvents.slice(0, 3).map((evt) => (
                <div key={evt.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {evt.title}
                    </span>
                    <Badge
                      label={evt.tier}
                      tone={
                        evt.tier === 'critical'
                          ? 'critical'
                          : evt.tier === 'important'
                            ? 'amber'
                            : 'neutral'
                      }
                    />
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <Button
                      tone="secondary"
                      size="sm"
                      onClick={() => {
                        resolveAlert(evt.id, 'done');
                        showToast(`Completed "${evt.title}"`, () => reopenAlert(evt.id));
                      }}
                    >
                      Mark done
                    </Button>
                    <Button
                      tone="ghost"
                      size="sm"
                      onClick={() => {
                        resolveAlert(evt.id, 'snooze');
                        showToast(`Snoozed "${evt.title}"`, () => reopenAlert(evt.id));
                      }}
                    >
                      Snooze
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Row 3: Live Local & District Briefing + Live Weather/AQI Strip */}
      <Card variant="glass">
        <SectionTitle
          title="Live local & district briefing"
          right={
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'nearby', 'district'] as const).map((sc) => (
                <Chip
                  key={sc}
                  label={sc === 'all' ? 'All' : sc === 'nearby' ? 'Nearby' : 'District'}
                  selected={newsScope === sc}
                  onClick={() => setNewsScope(sc)}
                />
              ))}
              <Button
                tone="ghost"
                size="sm"
                disabled={locBusy || isNewsLoading}
                onClick={async () => {
                  setLocBusy(true);
                  await refreshLocalNews(undefined, {force: true});
                  setLocBusy(false);
                  showToast('Live briefing refreshed');
                }}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${locBusy || isNewsLoading ? 'animate-spin' : ''}`}
                />
                Refresh
              </Button>
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          <span>
            {newsMeta && newsMeta.liveCount > 0
              ? `Live · ${newsMeta.queryArea} (${newsMeta.countryCode}) · ${newsMeta.liveCount} updates`
              : state.localNews.some((n) => n.isLive)
                ? 'Live web sources active'
                : 'Fetching live web headlines…'}
          </span>
          {newsMeta?.sources && newsMeta.sources.length > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {newsMeta.sources.slice(0, 4).join(', ')}
                {newsMeta.sources.length > 4 ? ` +${newsMeta.sources.length - 4}` : ''}
              </span>
            </>
          ) : null}
          {newsMeta?.fetchedAt ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                Updated {formatRelativeTime(newsMeta.fetchedAt)}
              </span>
            </>
          ) : null}
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-[#E4E4E7] pb-4 dark:border-[#222228]">
          <MapPin className="h-4 w-4 shrink-0 text-[#27272A] dark:text-[#E4E4E7]" />
          <input
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="City or neighborhood"
            className="h-9 min-w-[150px] flex-1 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 text-xs text-[#09090B] focus:border-[#09090B] focus:bg-white focus:outline-none dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7] dark:focus:border-[#FFFFFF]"
          />
          <input
            type="text"
            value={districtInput}
            onChange={(e) => setDistrictInput(e.target.value)}
            placeholder="District"
            className="h-9 min-w-[150px] flex-1 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 text-xs text-[#09090B] focus:border-[#09090B] focus:bg-white focus:outline-none dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7] dark:focus:border-[#FFFFFF]"
          />
          <Button tone="secondary" size="sm" onClick={handleSaveAddress} disabled={locBusy}>
            Update
          </Button>
          <Button tone="ghost" size="sm" onClick={handleGps} disabled={locBusy}>
            <Crosshair className="h-3.5 w-3.5" />
            {locBusy ? 'Locking GPS…' : 'Use GPS'}
          </Button>
        </div>

        {typeof state.userLocation.latitude === 'number' &&
        typeof state.userLocation.longitude === 'number' ? (() => {
          const acc = classifyGpsAccuracy(state.userLocation.accuracyMeters);
          return (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-4 text-xs dark:border-[#222228]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#52525B] dark:text-[#A1A1AA]">
                <span className={`font-semibold ${acc.textClass}`}>{acc.label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-[#09090B] dark:text-[#E4E4E7]">
                  {formatCoord(state.userLocation.latitude, 6)},{' '}
                  {formatCoord(state.userLocation.longitude, 6)}
                </span>
                {typeof state.userLocation.accuracyMeters === 'number' ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      ±{state.userLocation.accuracyMeters} m (
                      {formatConfidenceArea(state.userLocation.accuracyMeters)})
                    </span>
                  </>
                ) : null}
                {state.userLocation.geocodeSource ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{state.userLocation.geocodeSource}</span>
                  </>
                ) : null}
              </div>
              <Button tone="ghost" size="sm" onClick={() => navigate('Services')}>
                View accuracy map
              </Button>
            </div>
          );
        })() : null}

        {/* Real-time Weather & Air Quality Strip (rendered strictly from live Open-Meteo data) */}
        {liveWeather ? (
          <div className="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 border-b border-[#E4E4E7] pb-5 sm:grid-cols-4 lg:grid-cols-7 dark:border-[#222228]">
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Temperature
              </span>
              <span className="font-mono-num text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {liveWeather.temperatureC}°C
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Feels like
              </span>
              <span className="font-mono-num text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {liveWeather.feelsLikeC ?? liveWeather.temperatureC}°C
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Humidity
              </span>
              <span className="font-mono-num text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {liveWeather.humidityPct ?? '—'}%
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Wind
              </span>
              <span className="font-mono-num text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {liveWeather.windKmh ?? '—'} km/h
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Precipitation
              </span>
              <span className="font-mono-num text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {liveWeather.precipitationMm ?? 0} mm
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                US AQI
              </span>
              <span
                className={`font-mono-num text-base font-semibold ${
                  (liveWeather.aqiUs ?? 0) <= 50
                    ? 'text-[#16A34A] dark:text-[#22C55E]'
                    : (liveWeather.aqiUs ?? 0) <= 100
                      ? 'text-[#D97706] dark:text-[#F59E0B]'
                      : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                {liveWeather.aqiUs ?? '—'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                PM2.5
              </span>
              <span className="font-mono-num text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {liveWeather.pm25 ?? '—'} µg/m³
              </span>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredNews.map((item) => {
            const imgSrc =
              item.imageUrl && !failedImages[item.id]
                ? item.imageUrl
                : NEWS_IMAGES[item.imageKey];
            const relTime = formatRelativeTime(item.publishedAt);
            return (
              <article
                key={item.id}
                onClick={() => openReader(item)}
                className="card-3d group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]/60 transition-colors hover:border-[#09090B]/45 dark:border-[#222228] dark:bg-[#09090B]/45 dark:hover:border-[#FFFFFF]/55"
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-[#E4E4E7] dark:bg-[#222228]">
                  <img
                    src={imgSrc}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => (prev[item.id] ? prev : {...prev, [item.id]: true}))
                    }
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    <span className="capitalize text-[#27272A] dark:text-[#E4E4E7] font-medium">
                      {item.scope}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {item.source}
                    </span>
                    {relTime ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{relTime}</span>
                      </>
                    ) : null}
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold leading-snug text-[#09090B] dark:text-[#E4E4E7]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                    {item.summary}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs">
                    <span className="truncate text-[#52525B] dark:text-[#A1A1AA]">
                      {item.locationLabel}
                    </span>
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#09090B] hover:underline dark:text-white"
                      >
                        Source
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Card>

      {/* Briefing Reader Modal */}
      {readerItem ? (
        <div
          className="glass-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setReaderItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-modal-panel max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl"
          >
            <div className="relative aspect-[21/9] overflow-hidden bg-[#09090B]">
              <img
                src={
                  readerItem.imageUrl && !failedImages[readerItem.id]
                    ? readerItem.imageUrl
                    : NEWS_IMAGES[readerItem.imageKey]
                }
                alt={readerItem.title}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) =>
                    prev[readerItem.id] ? prev : {...prev, [readerItem.id]: true},
                  )
                }
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setReaderItem(null)}
                aria-label="Close reader"
                className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#09090B]/70 text-white hover:bg-[#09090B]/90"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                <span className="capitalize font-medium text-[#27272A] dark:text-[#E4E4E7]">
                  {readerItem.category}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#09090B] dark:text-[#E4E4E7]">
                  {readerItem.source}
                </span>
                {formatRelativeTime(readerItem.publishedAt) ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {formatRelativeTime(readerItem.publishedAt)}
                    </span>
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {readerIndex + 1} / {filteredNews.length}
                </span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#09090B] dark:text-[#E4E4E7]">
                {readerItem.title}
              </h2>

              {readerItem.weatherMetrics ? (
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-3.5 sm:grid-cols-4 dark:border-[#222228] dark:bg-[#09090B]/70">
                  <div>
                    <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Temp</div>
                    <div className="font-mono-num text-sm font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {readerItem.weatherMetrics.temperatureC}°C
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Feels like</div>
                    <div className="font-mono-num text-sm font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {readerItem.weatherMetrics.feelsLikeC ?? readerItem.weatherMetrics.temperatureC}°C
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Humidity / Wind</div>
                    <div className="font-mono-num text-sm font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {readerItem.weatherMetrics.humidityPct ?? '—'}% ·{' '}
                      {readerItem.weatherMetrics.windKmh ?? '—'} km/h
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">US AQI / PM2.5</div>
                    <div className="font-mono-num text-sm font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {readerItem.weatherMetrics.aqiUs ?? '—'} ·{' '}
                      {readerItem.weatherMetrics.pm25 ?? '—'}
                    </div>
                  </div>
                </div>
              ) : null}

              <p className="mt-4 text-sm leading-7 text-[#52525B] dark:text-[#E4E4E7]">
                {readerItem.body}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4 dark:border-[#222228]">
                <div className="flex items-center gap-2">
                  <Button tone="secondary" size="sm" onClick={() => turnPage(-1)}>
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <Button tone="secondary" size="sm" onClick={() => turnPage(1)}>
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {readerItem.url ? (
                    <a
                      href={readerItem.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] dark:border-[#222228] dark:bg-[#0E0E11] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                    >
                      Read full article
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                  <Button
                    tone={readerItem.savedToJournal ? 'success' : 'primary'}
                    size="sm"
                    onClick={() => {
                      saveNewsToJournal(readerItem);
                      showToast('Saved to notes');
                    }}
                  >
                    <Bookmark className="h-4 w-4" />
                    {readerItem.savedToJournal ? 'Saved' : 'Save to notes'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
