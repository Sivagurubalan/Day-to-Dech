import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  BarChart2,
  Bell,
  BookOpen,
  Clock,
  Grid,
  Home,
  Inbox,
  Lock,
  Menu,
  MessageCircle,
  Moon,
  Newspaper,
  NotebookPen,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {CommandPalette} from './components/CommandPalette';
import {DayToDechLoader} from './components/DayToDechLoader';
import {GlassShardHero} from './components/glass/GlassShardHero';
import {LoginDashboard} from './components/LoginDashboard';
import {
  BlurIconSwap,
  ScrollChromeProvider,
  useLongPress,
  useScrollChrome,
} from './components/MotionPrimitives';
import {QuickNotePopover} from './components/QuickNotePopover';
import {BrandCrest, ToastBar} from './components/ui';
import {AlertsScreen} from './screens/AlertsScreen';
import {CompanionScreen} from './screens/CompanionScreen';
import {HabitsScreen} from './screens/HabitsScreen';
import {InboxScreen} from './screens/InboxScreen';
import {InsightsScreen} from './screens/InsightsScreen';
import {NewsScreen} from './screens/NewsScreen';
import {QueriesScreen} from './screens/QueriesScreen';
import {ServicesScreen} from './screens/ServicesScreen';
import {SettingsScreen} from './screens/SettingsScreen';
import {TodayScreen} from './screens/TodayScreen';
import {AppProvider, useApp, type TabKey} from './store/AppContext';

const PRIMARY_NAV: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {key: 'Today', label: 'Today', icon: Home},
  {key: 'News', label: 'Smart News', icon: Newspaper},
  {key: 'AI Inbox', label: 'Inbox', icon: Inbox},
  {key: 'Queries', label: 'Queries', icon: Search},
  {key: 'Companion', label: 'Companion', icon: MessageCircle},
  {key: 'Alerts', label: 'Alerts', icon: Bell},
  {key: 'Services', label: 'Services', icon: Grid},
];

const SECONDARY_NAV: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {key: 'Habits', label: 'Rituals & Notes', icon: BookOpen},
  {key: 'Insights', label: 'Insights', icon: BarChart2},
  {key: 'Settings', label: 'Settings', icon: Settings},
];

const ALL_NAV_ORDER: TabKey[] = [...PRIMARY_NAV, ...SECONDARY_NAV].map((i) => i.key);

// Hick's law: keep the mobile floating pill focused on the 4 highest-frequency tabs
const MOBILE_PILL_TABS: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {key: 'Today', label: 'Today', icon: Home},
  {key: 'News', label: 'News', icon: Newspaper},
  {key: 'AI Inbox', label: 'Inbox', icon: Inbox},
  {key: 'Alerts', label: 'Alerts', icon: Bell},
];

function FloatingPillTab({
  label,
  active,
  badgeCount,
  Icon,
  onSelect,
  onLongPress,
}: {
  label: string;
  active: boolean;
  badgeCount?: number;
  Icon: React.ComponentType<{className?: string}>;
  onSelect: () => void;
  onLongPress: () => void;
}) {
  const {handlers, consumeIfLongPressed} = useLongPress(() => onLongPress(), {delay: 420});
  return (
    <button
      type="button"
      {...handlers}
      onClick={(e) => {
        if (consumeIfLongPressed(e)) return;
        onSelect();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onLongPress();
      }}
      className={`dtd-tap relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl transition-all duration-200 sm:h-12 sm:w-12 ${
        active
          ? 'bg-[#09090B] text-white shadow-md dark:bg-white dark:text-[#09090B]'
          : 'text-[#09090B]/45 hover:bg-black/[0.06] hover:text-[#09090B] dark:text-white/45 dark:hover:bg-white/[0.08] dark:hover:text-white'
      }`}
      aria-label={label}
      title={label}
    >
      <span className={active ? 'dtd-icon-pop' : ''}>
        <Icon className="h-[20px] w-[20px]" />
      </span>
      {badgeCount && badgeCount > 0 ? (
        <span
          className={`absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold ${
            active
              ? 'bg-white text-[#09090B] dark:bg-[#09090B] dark:text-white'
              : 'bg-[#09090B] text-white dark:bg-white dark:text-[#09090B]'
          }`}
        >
          {badgeCount > 9 ? '9+' : badgeCount}
        </span>
      ) : null}
    </button>
  );
}

function CollapsingHeaderTitle({fallback, alwaysVisible = false}: {fallback: string; alwaysVisible?: boolean}) {
  const {collapsedTitle, titleProgress} = useScrollChrome();
  const text = collapsedTitle || fallback;
  const opacity = alwaysVisible ? 1 : titleProgress;
  const ty = alwaysVisible ? 0 : (1 - titleProgress) * 6;
  return (
    <span
      className="font-display truncate text-sm font-bold tracking-tight text-[#09090B] transition-all duration-150 dark:text-[#E4E4E7]"
      style={{
        opacity,
        transform: `translateY(${ty}px)`,
      }}
    >
      {text}
    </span>
  );
}

/** Smoothly crossfades BrandCrest out and the page title in as the editorial H1 scrolls under the mobile top bar. */
function MobileHeaderTitleSwap({fallback, onHome}: {fallback: string; onHome: () => void}) {
  const {collapsedTitle, titleProgress} = useScrollChrome();
  const text = collapsedTitle || fallback;
  return (
    <div className="relative flex h-8 min-w-0 flex-1 items-center overflow-hidden">
      <button
        type="button"
        onClick={onHome}
        aria-hidden={titleProgress > 0.7}
        tabIndex={titleProgress > 0.7 ? -1 : 0}
        className="cursor-pointer transition-all duration-150"
        style={{
          opacity: 1 - titleProgress,
          transform: `translateY(${-titleProgress * 10}px)`,
          pointerEvents: titleProgress > 0.5 ? 'none' : 'auto',
        }}
      >
        <BrandCrest size="sm" />
      </button>
      <span
        aria-hidden={titleProgress < 0.3}
        className="font-display absolute left-0 truncate text-[15px] font-bold tracking-tight text-[#09090B] transition-all duration-150 dark:text-[#E4E4E7]"
        style={{
          opacity: titleProgress,
          transform: `translateY(${(1 - titleProgress) * 10}px)`,
          pointerEvents: titleProgress > 0.5 ? 'auto' : 'none',
        }}
      >
        {text}
      </span>
    </div>
  );
}

/** Reads global overlay registration so modals inside child screens also stage (dim & recede) the workspace. */
function StageCanvas({
  mobileMenuOpen,
  localStaged,
  children,
}: {
  mobileMenuOpen: boolean;
  localStaged: boolean;
  children: React.ReactNode;
}) {
  const {hasStagedOverlay} = useScrollChrome();
  const staged = localStaged || hasStagedOverlay;
  return (
    <div
      data-pushed={mobileMenuOpen ? 'true' : 'false'}
      data-staged={staged ? 'true' : 'false'}
      className="dtd-push-canvas dtd-stage-canvas relative z-30 flex min-w-0 flex-1 flex-col bg-[#F4F4F5] dark:bg-[#09090B] lg:bg-transparent lg:dark:bg-transparent"
    >
      {children}
    </div>
  );
}

function formatElapsed(startedAtIso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(startedAtIso).getTime()) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function WorkspaceShell() {
  const {
    session,
    isCheckingAuth,
    state,
    insights,
    resolvedTheme,
    activeTab,
    navigate,
    setThemeMode,
    startSession,
    stopSession,
    showToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [quickNoteOrigin, setQuickNoteOrigin] = useState<DOMRect | null>(null);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [shortcutTab, setShortcutTab] = useState<TabKey | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [swipeDir, setSwipeDir] = useState<'next' | 'prev' | null>(null);

  const openQuickNote = (el?: HTMLElement | null) => {
    setQuickNoteOrigin(el ? el.getBoundingClientRect() : null);
    setFabMenuOpen(false);
    setShortcutTab(null);
    setHoveredNav(null);
    setQuickNoteOpen(true);
  };
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [hoveredNav, setHoveredNav] = useState<{key: TabKey; label: string; top: number} | null>(
    null,
  );
  const [showWelcomeLoader, setShowWelcomeLoader] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [showGlassHero, setShowGlassHero] = useState(false);
  const [pageLoadingLabel, setPageLoadingLabel] = useState<string | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const prevTabRef = useRef<TabKey | null>(null);
  const pageLoaderTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const touchSwipeRef = useRef<{x: number; y: number; startedAt: number} | null>(null);
  const drawerSwipeRef = useRef<{x: number; y: number} | null>(null);

  // Track page scroll to compact top bars and collapse editorial headers
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Show the branded Day-to-Dech loader briefly right after a fresh login / signup
  useEffect(() => {
    const nextUserId = session?.user.id ?? null;
    if (nextUserId && prevUserIdRef.current !== nextUserId && !isCheckingAuth) {
      setShowWelcomeLoader(true);
      const t = window.setTimeout(() => setShowWelcomeLoader(false), 1850);
      prevUserIdRef.current = nextUserId;
      return () => window.clearTimeout(t);
    }
    prevUserIdRef.current = nextUserId;
    return undefined;
  }, [session?.user.id, isCheckingAuth]);

  // Open the Day to Dech 3D view when triggered from Settings
  useEffect(() => {
    const onOpenDayToDech = () => setShowGlassHero(true);
    window.addEventListener('dtd:open-day-to-dech', onOpenDayToDech);
    return () => window.removeEventListener('dtd:open-day-to-dech', onOpenDayToDech);
  }, []);

  // Show the branded Day-2-Dech logo loading space on every page / service change
  useEffect(() => {
    if (!session || isCheckingAuth) {
      prevTabRef.current = activeTab;
      return;
    }
    if (prevTabRef.current === null) {
      prevTabRef.current = activeTab;
      return;
    }
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      const friendlyLabel =
        activeTab === 'AI Inbox'
          ? 'Opening Inbox'
          : activeTab === 'Habits'
            ? 'Opening Rituals & Notes'
            : activeTab === 'Today'
              ? 'Opening Home'
              : `Opening ${activeTab}`;
      setPageLoadingLabel(friendlyLabel);
      if (pageLoaderTimerRef.current) window.clearTimeout(pageLoaderTimerRef.current);
      pageLoaderTimerRef.current = window.setTimeout(() => {
        setPageLoadingLabel(null);
      }, 420);
    }
  }, [activeTab, session, isCheckingAuth]);

  useEffect(() => {
    const onServiceLoading = (e: Event) => {
      const detail = (e as CustomEvent<{label?: string; durationMs?: number}>).detail;
      const label = detail?.label || 'Loading service';
      const durationMs = Math.max(240, Math.min(2000, detail?.durationMs ?? 480));
      setPageLoadingLabel(label);
      if (pageLoaderTimerRef.current) window.clearTimeout(pageLoaderTimerRef.current);
      pageLoaderTimerRef.current = window.setTimeout(() => {
        setPageLoadingLabel(null);
      }, durationMs);
    };
    window.addEventListener('dtd:page-loading', onServiceLoading);
    return () => {
      window.removeEventListener('dtd:page-loading', onServiceLoading);
      if (pageLoaderTimerRef.current) window.clearTimeout(pageLoaderTimerRef.current);
    };
  }, []);

  // Automatically show the loading animation when internet connectivity drops or fails
  const verifyConnection = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      return;
    }
    setCheckingConnection(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('/health', {cache: 'no-store', signal: controller.signal});
      setIsOffline(!res.ok);
    } catch {
      setIsOffline(true);
    } finally {
      window.clearTimeout(timer);
      setCheckingConnection(false);
    }
  };

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      void verifyConnection();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Live ambient clock & focus session timer ticker
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K for Command Palette, Alt+1..9 for instant tab jumps
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setHoveredNav(null);
        setCommandOpen((o) => !o);
      } else if (e.altKey && e.key >= '1' && e.key <= '9') {
        const target = ALL_NAV_ORDER[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          navigate(target);
        }
      } else if (e.key === 'Escape') {
        setHoveredNav(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, navigate]);

  // Clear pending popover close timer on unmount
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (isOffline) {
    return (
      <DayToDechLoader
        variant="full"
        message={checkingConnection ? 'Reconnecting' : 'Connection lost'}
        subtitle={
          checkingConnection
            ? 'Checking your internet connection...'
            : 'Waiting for a proper internet connection to resume.'
        }
        actionLabel={checkingConnection ? 'Checking…' : 'Retry connection'}
        onClose={() => void verifyConnection()}
      />
    );
  }

  if (isCheckingAuth) {
    return <DayToDechLoader variant="full" message="Checking your session" />;
  }

  if (!session) {
    return <LoginDashboard />;
  }

  if (showWelcomeLoader) {
    return <DayToDechLoader variant="full" message="Opening your workspace" />;
  }

  if (showGlassHero) {
    return (
      <GlassShardHero onOpenStudio={() => setShowGlassHero(false)} />
    );
  }

  const pendingAlertsCount = state.events.filter((e) => !e.choice).length;
  const openRemindersCount = state.reminders.filter((r) => r.enabled).length;
  const importantEmailsCount = state.emails.filter((e) => e.isImportant && e.verdict !== 'fake_spam').length;
  const spamEmailsCount = state.emails.filter((e) => e.verdict === 'fake_spam').length;
  const notesCount = state.notes.length;
  const todayIso = new Date(nowTick).toISOString().slice(0, 10);
  const habitsTodayCount = state.habits.filter((h) => h.at.slice(0, 10) === todayIso).length;

  const userName = session.user.name || 'Member';
  const userSub = session.user.email || 'Local account';
  const initials = userName
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const clockTime = new Date(nowTick).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const clockDate = new Date(nowTick).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const handleNav = (key: TabKey) => {
    const prevIdx = ALL_NAV_ORDER.indexOf(activeTab);
    const nextIdx = ALL_NAV_ORDER.indexOf(key);
    if (prevIdx !== nextIdx && prevIdx >= 0 && nextIdx >= 0) {
      setSwipeDir(nextIdx > prevIdx ? 'next' : 'prev');
    }
    navigate(key);
    setMobileMenuOpen(false);
    setFabMenuOpen(false);
    setShortcutTab(null);
    setHoveredNav(null);
    if (typeof window !== 'undefined' && window.scrollY > 120) {
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  };

  // Horizontal swipe gesture between core mobile tabs (ignores maps, inputs, iframes, horizontal scrollers)
  const onMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (mobileMenuOpen || commandOpen || quickNoteOpen || fabMenuOpen) return;
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input, textarea, select, iframe, .leaflet-container, [data-no-tab-swipe="true"], [data-scroll-x="true"]',
      )
    ) {
      return;
    }
    const t = e.touches[0];
    touchSwipeRef.current = {x: t.clientX, y: t.clientY, startedAt: Date.now()};
  };

  const onMainTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = touchSwipeRef.current;
    touchSwipeRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.startedAt;
    if (dt > 600 || Math.abs(dx) < 68 || Math.abs(dy) > Math.abs(dx) * 0.65) return;

    // Edge-swipe from left edge opens the push-over drawer on mobile
    if (start.x < 28 && dx > 68 && window.innerWidth < 1024) {
      setMobileMenuOpen(true);
      return;
    }

    const order = MOBILE_PILL_TABS.map((tab) => tab.key);
    const curIdx = order.indexOf(activeTab);
    if (curIdx === -1) return;
    if (dx < 0 && curIdx < order.length - 1) {
      setSwipeDir('next');
      navigate(order[curIdx + 1]);
    } else if (dx > 0 && curIdx > 0) {
      setSwipeDir('prev');
      navigate(order[curIdx - 1]);
    }
  };

  const cancelPopoverClose = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const schedulePopoverClose = () => {
    cancelPopoverClose();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredNav(null);
    }, 110);
  };

  const openPopoverFor = (
    key: TabKey,
    label: string,
    el: HTMLElement | null,
  ) => {
    if (!el || window.innerWidth < 1024) return;
    cancelPopoverClose();
    const rect = el.getBoundingClientRect();
    const maxTop = Math.max(16, window.innerHeight - 196);
    setHoveredNav({
      key,
      label,
      top: Math.max(16, Math.min(rect.top - 8, maxTop)),
    });
  };

  const renderPopoverContent = (key: TabKey) => {
    switch (key) {
      case 'Today':
        return {
          title: 'Today',
          subtitle: 'Daily schedule, reminders, and active focus timer.',
          meta: `${openRemindersCount} open reminders · ${insights.streak}d streak`,
          actionLabel: state.activeSession ? 'View active timer' : 'Start focus timer',
          onAction: () => {
            if (!state.activeSession) {
              startSession('work');
              showToast('Focus session started');
            }
            handleNav('Today');
          },
        };
      case 'News':
        return {
          title: 'Smart News',
          subtitle: '100 km location-aware news, global search, AI summaries & interactive map.',
          meta: state.userLocation.city
            ? `${state.userLocation.city} · 17 categories`
            : 'Set location or browse worldwide',
          actionLabel: 'Open Smart News',
          onAction: () => handleNav('News'),
        };
      case 'AI Inbox':
        return {
          title: 'Inbox',
          subtitle: state.emailVault.locked
            ? 'Email vault is PIN-locked for privacy.'
            : 'Categorized mail with authenticity & spam checks.',
          meta: `${importantEmailsCount} important · ${spamEmailsCount} spam quarantined`,
          actionLabel: state.emailVault.locked ? 'Unlock vault' : 'Open Inbox',
          onAction: () => handleNav('AI Inbox'),
        };
      case 'Queries':
        return {
          title: 'Queries',
          subtitle: 'Paste full email threads to analyze urgency and spam.',
          meta: `${state.emails.length} messages analyzed`,
          actionLabel: 'Analyze emails',
          onAction: () => handleNav('Queries'),
        };
      case 'Companion':
        return {
          title: 'Companion AI',
          subtitle: 'Fast streaming answers across your day and questions.',
          meta: `${state.companionMessages.length} messages in conversation`,
          actionLabel: 'Ask Companion',
          onAction: () => handleNav('Companion'),
        };
      case 'Alerts':
        return {
          title: 'Alerts',
          subtitle: 'Time-sensitive nudges and trusted contact escalations.',
          meta:
            pendingAlertsCount > 0
              ? `${pendingAlertsCount} pending attention`
              : 'All clear right now',
          actionLabel: 'Review alerts',
          onAction: () => handleNav('Alerts'),
        };
      case 'Services':
        return {
          title: 'Services',
          subtitle: 'Live GPS precision map, location settings, and contacts.',
          meta: state.userLocation.city
            ? `${state.userLocation.city} configured`
            : 'Set your local area',
          actionLabel: 'Open Services',
          onAction: () => handleNav('Services'),
        };
      case 'Habits':
        return {
          title: 'Rituals & Notes',
          subtitle: 'Daily habit check-ins and your personal scratchpad.',
          meta: `${habitsTodayCount} logged today · ${notesCount} saved notes`,
          actionLabel: 'New quick note',
          onAction: () => {
            setHoveredNav(null);
            setQuickNoteOpen(true);
          },
        };
      case 'Insights':
        return {
          title: 'Insights',
          subtitle: 'Focus minutes, category share, and weekly adherence.',
          meta: `${insights.totalMinutes}m focus · ${Math.round(insights.completionRate * 100)}% adherence`,
          actionLabel: 'View charts',
          onAction: () => handleNav('Insights'),
        };
      case 'Settings':
        return {
          title: 'Settings',
          subtitle: 'Theme appearance, vault PIN, and encrypted backups.',
          meta: resolvedTheme === 'dark' ? 'Dark theme active' : 'Light theme active',
          actionLabel: `Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'}`,
          onAction: () => {
            setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark');
            setHoveredNav(null);
          },
        };
    }
  };

  const renderScreen = () => {
    switch (activeTab) {
      case 'Today':
        return <TodayScreen />;
      case 'News':
        return <NewsScreen />;
      case 'AI Inbox':
        return <InboxScreen />;
      case 'Queries':
        return <QueriesScreen />;
      case 'Companion':
        return <CompanionScreen />;
      case 'Alerts':
        return <AlertsScreen />;
      case 'Services':
        return <ServicesScreen />;
      case 'Habits':
        return <HabitsScreen />;
      case 'Insights':
        return <InsightsScreen />;
      case 'Settings':
        return <SettingsScreen />;
    }
  };

  const renderNavList = (items: typeof PRIMARY_NAV, enablePopover: boolean) => (
    <div className="space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.key;
        const isHovered = enablePopover && hoveredNav?.key === item.key;
        const showAlertCount = item.key === 'Alerts' && pendingAlertsCount > 0;
        const showLock =
          (item.key === 'AI Inbox' || item.key === 'Queries') &&
          state.account &&
          state.emailVault.locked;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => handleNav(item.key)}
            onMouseEnter={
              enablePopover
                ? (e) => openPopoverFor(item.key, item.label, e.currentTarget)
                : undefined
            }
            onMouseLeave={enablePopover ? schedulePopoverClose : undefined}
            onFocus={
              enablePopover
                ? (e) => openPopoverFor(item.key, item.label, e.currentTarget)
                : undefined
            }
            onBlur={enablePopover ? schedulePopoverClose : undefined}
            className={`glass-nav-item dtd-tap flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:outline-none ${
              active
                ? 'bg-[#09090B] text-white shadow-xs dark:bg-white dark:text-[#09090B]'
                : isHovered
                  ? 'text-[#09090B] dark:text-[#E4E4E7]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Icon
                className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                  active ? 'text-white' : ''
                } ${isHovered && !active ? 'scale-110 text-[#09090B] dark:text-white' : ''}`}
              />
              <span className="truncate">{item.label}</span>
            </span>
            {showAlertCount ? (
              <span
                className={`font-mono-num text-xs font-semibold ${
                  active ? 'text-white' : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                {pendingAlertsCount}
              </span>
            ) : showLock ? (
              <Lock
                className={`h-3.5 w-3.5 shrink-0 ${
                  active ? 'text-white/85' : 'text-[#71717A] dark:text-[#A1A1AA]'
                }`}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );

  const activePopover = hoveredNav ? renderPopoverContent(hoveredNav.key) : null;
  const isStaged = commandOpen || quickNoteOpen || fabMenuOpen || Boolean(shortcutTab);
  const tabLabel =
    activeTab === 'AI Inbox'
      ? 'Inbox'
      : activeTab === 'Habits'
        ? 'Rituals & Notes'
        : activeTab;

  return (
    <ScrollChromeProvider scrolled={scrolled}>
    <div className="dtd-ambient-canvas relative flex min-h-screen overflow-x-clip text-[#09090B] dark:text-white">
      {/* Subtle monochrome atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            resolvedTheme === 'dark'
              ? 'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.03) 0%, transparent 48%)'
              : 'radial-gradient(circle at 50% 0%, rgba(9,9,11,0.03) 0%, transparent 48%)',
        }}
      />

      {/* Push-Over Mobile Navigation Drawer */}
      <aside
        aria-label="Mobile navigation drawer"
        aria-hidden={!mobileMenuOpen}
        onTouchStart={(e) => {
          const t = e.touches[0];
          drawerSwipeRef.current = {x: t.clientX, y: t.clientY};
        }}
        onTouchEnd={(e) => {
          const s = drawerSwipeRef.current;
          drawerSwipeRef.current = null;
          if (!s) return;
          const dx = e.changedTouches[0].clientX - s.x;
          if (dx < -50) setMobileMenuOpen(false);
        }}
        className={`glass-sidebar dtd-rubber-scroll fixed inset-y-0 left-0 z-20 flex w-[268px] flex-col justify-between overflow-y-auto border-r p-4 transition-opacity duration-200 lg:hidden ${
          mobileMenuOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between px-2">
            <BrandCrest size="sm" />
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="dtd-tap flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#52525B] hover:bg-[#E4E4E7] dark:text-[#A1A1AA] dark:hover:bg-[#222228]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {renderNavList(PRIMARY_NAV, false)}
          <div className="border-t border-[#E4E4E7] pt-4 dark:border-[#222228]">
            {renderNavList(SECONDARY_NAV, false)}
          </div>
        </div>
        <div className="space-y-3 border-t border-[#E4E4E7] pt-3.5 dark:border-[#222228]">
          <div className="flex items-center gap-2.5 px-1">
            {session.user.avatarUrl ? (
              <img
                src={session.user.avatarUrl}
                alt={userName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full border border-[#E4E4E7] object-cover dark:border-[#222228]"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F4F5] text-xs font-bold text-[#09090B] dark:bg-white/20 dark:text-white">
                {initials || 'M'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                {userName}
              </div>
              <div className="truncate text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                {userSub}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleNav('Settings')}
            className="dtd-tap flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E4E4E7] py-2 text-sm font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:border-[#222228] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
          >
            <Settings className="h-4 w-4" />
            Account &amp; sign out
          </button>
        </div>
      </aside>

      {/* Main Viewport — shifts smoothly right for push-over drawer & recedes gently when staging ANY modal */}
      <StageCanvas mobileMenuOpen={mobileMenuOpen} localStaged={isStaged}>
        {/* Tap-to-close dim shield when mobile push-over drawer is open */}
        {mobileMenuOpen ? (
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 cursor-pointer bg-black/15 lg:hidden"
          />
        ) : null}

        {/* Desktop DECH. Sticky Obsidian Top Bar */}
        <header
          className={`glass-sidebar dtd-header-shrink sticky top-0 z-30 hidden items-center justify-between gap-6 border-b px-8 lg:flex ${
            scrolled ? 'py-3 shadow-sm' : 'py-4'
          }`}
        >
          <div className="flex items-center gap-10">
            <button type="button" onClick={() => handleNav('Today')} className="cursor-pointer">
              <BrandCrest size="sm" />
            </button>

            <nav aria-label="Primary top navigation" className="flex items-center gap-7">
              {(
                [
                  {key: 'Habits', label: 'Rituals'},
                  {key: 'Insights', label: 'Insights'},
                  {key: 'Settings', label: 'Settings'},
                ] as Array<{key: TabKey; label: string}>
              ).map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNav(item.key)}
                    className={`cursor-pointer text-[11px] font-semibold uppercase tracking-[0.2em] transition-colors ${
                      active
                        ? 'text-[#09090B] dark:text-white'
                        : 'text-[#09090B]/45 hover:text-[#09090B] dark:text-white/40 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="dtd-tap glass-surface-subtle inline-flex h-10 w-60 cursor-pointer items-center justify-between gap-2 rounded-full px-4 text-[11px] font-medium text-[#09090B]/50 transition-colors hover:text-[#09090B] dark:text-white/45 dark:hover:text-white"
            >
              <span className="flex items-center gap-2 truncate uppercase tracking-[0.14em]">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Search your dech…</span>
              </span>
              <kbd className="font-mono-num shrink-0 rounded-md border border-black/10 bg-black/[0.04] px-1.5 py-0.5 text-[10px] dark:border-white/10 dark:bg-white/[0.05]">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowGlassHero(true)}
              aria-label="Open Day-2-Dech"
              title="Open Day-2-Dech"
              className="dtd-tap glass-surface-subtle inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#09090B]/65 hover:text-[#09090B] dark:text-white/60 dark:hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Day-2-Dech</span>
            </button>

            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle color theme"
              className="dtd-tap glass-surface-subtle inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#09090B]/65 hover:text-[#09090B] dark:text-white/60 dark:hover:text-white"
            >
              <BlurIconSwap stateKey={resolvedTheme}>
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </BlurIconSwap>
            </button>

            <div className="h-6 w-px bg-black/10 dark:bg-white/10" aria-hidden="true" />

            <button
              type="button"
              onClick={() => handleNav('Settings')}
              className="flex cursor-pointer items-center gap-2.5 text-right"
            >
              <div className="leading-tight">
                <div className="max-w-[120px] truncate text-xs font-bold text-[#09090B] dark:text-white">
                  {userName}
                </div>
                <div className="text-[9px] font-medium uppercase tracking-[0.16em] text-[#09090B]/40 dark:text-white/35">
                  {state.activeSession ? `Focus · ${formatElapsed(state.activeSession.startedAt)}` : 'Your Dech'}
                </div>
              </div>
              {session.user.avatarUrl ? (
                <img
                  src={session.user.avatarUrl}
                  alt={userName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full border border-black/10 object-cover dark:border-white/15"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-black/[0.06] text-xs font-bold text-[#09090B] dark:border-white/15 dark:bg-white/[0.10] dark:text-white">
                  {initials || 'M'}
                </div>
              )}
            </button>
          </div>
        </header>

        {/* Mobile Frosted Glass Top Bar (shrinks on scroll + displays collapsing title) */}
        <header
          className={`glass-sidebar dtd-header-shrink sticky top-0 z-30 flex items-center justify-between gap-2 border-b px-4 lg:hidden ${
            scrolled ? 'py-2 shadow-sm' : 'py-3'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="dtd-tap glass-surface-subtle flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#52525B] dark:text-[#A1A1AA]"
            >
              <BlurIconSwap stateKey={mobileMenuOpen ? 'close' : 'menu'}>
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </BlurIconSwap>
            </button>
            <MobileHeaderTitleSwap fallback={tabLabel} onHome={() => handleNav('Today')} />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowGlassHero(true)}
              aria-label="Open Day-2-Dech"
              title="Open Day-2-Dech"
              className="dtd-tap glass-surface-subtle flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#09090B]/65 dark:text-white/65"
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => openQuickNote(e.currentTarget)}
              aria-label="Quick note"
              className="dtd-tap glass-surface-subtle flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#27272A] dark:text-[#E4E4E7]"
            >
              <NotebookPen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="dtd-tap glass-surface-subtle flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#52525B] dark:text-[#A1A1AA]"
            >
              <BlurIconSwap stateKey={resolvedTheme}>
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4 text-[#F59E0B]" />
                ) : (
                  <Moon className="h-4 w-4 text-[#09090B]" />
                )}
              </BlurIconSwap>
            </button>
          </div>
        </header>

        <main
          onTouchStart={onMainTouchStart}
          onTouchEnd={onMainTouchEnd}
          className="dtd-rubber-scroll mx-auto w-full max-w-[1360px] flex-1 px-4 pt-6 pb-32 sm:px-8 sm:pt-8 sm:pb-32"
        >
          <div
            key={activeTab}
            className={
              swipeDir === 'next'
                ? 'dtd-swipe-next'
                : swipeDir === 'prev'
                  ? 'dtd-swipe-prev'
                  : 'dtd-enter'
            }
          >
            {renderScreen()}
          </div>
        </main>
      </StageCanvas>

      {/* DECH. Signature Centered Floating Bottom Pill Dock (Desktop + Mobile) */}
      {fabMenuOpen || shortcutTab ? (
        <div
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
          onClick={() => {
            setFabMenuOpen(false);
            setShortcutTab(null);
          }}
        />
      ) : null}

      <div
        aria-hidden={mobileMenuOpen}
        className={`dtd-dock-motion pointer-events-none fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-3 ${
          mobileMenuOpen ? 'translate-y-28 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Hold-for-shortcuts inline contextual card tailored to the held tab */}
        {shortcutTab ? (
          <div className="dtd-grow-menu-left pointer-events-auto self-start rounded-2xl border border-[#E4E4E7] bg-white p-2 shadow-xl dark:border-[#222228] dark:bg-[#0E0E11]">
            <p className="px-2.5 py-1 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA]">
              Shortcuts · {shortcutTab === 'AI Inbox' ? 'Inbox' : shortcutTab}
            </p>
            <div className="flex min-w-[200px] flex-col gap-0.5">
              {shortcutTab === 'News' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      handleNav('News');
                      window.dispatchEvent(new CustomEvent('dtd:news-shortcut', {detail: 'nearby'}));
                    }}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <Newspaper className="h-3.5 w-3.5 text-[#27272A]" />
                    Nearby 100 km news
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNav('News');
                      window.dispatchEvent(new CustomEvent('dtd:news-shortcut', {detail: 'map'}));
                    }}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <Grid className="h-3.5 w-3.5 text-[#09090B]" />
                    Open News Map
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNav('News');
                      window.dispatchEvent(new CustomEvent('dtd:news-shortcut', {detail: 'saved'}));
                    }}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#D97706]" />
                    Saved articles
                  </button>
                </>
              ) : shortcutTab === 'AI Inbox' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleNav('AI Inbox')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <Inbox className="h-3.5 w-3.5 text-[#09090B]" />
                    Open Inbox ({importantEmailsCount} key)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('Queries')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <Search className="h-3.5 w-3.5 text-[#27272A]" />
                    Analyze pasted email
                  </button>
                </>
              ) : shortcutTab === 'Alerts' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleNav('Alerts')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <Bell className="h-3.5 w-3.5 text-[#DC2626]" />
                    Review {pendingAlertsCount > 0 ? `${pendingAlertsCount} pending` : 'alerts'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('Services')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <Grid className="h-3.5 w-3.5 text-[#27272A]" />
                    Contacts &amp; location
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (state.activeSession) {
                        stopSession();
                        showToast('Focus session saved');
                      } else {
                        startSession('work');
                        showToast('Focus session started');
                      }
                      setShortcutTab(null);
                    }}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <BlurIconSwap stateKey={Boolean(state.activeSession)}>
                      {state.activeSession ? (
                        <Square className="h-3.5 w-3.5 text-[#DC2626]" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-[#09090B]" />
                      )}
                    </BlurIconSwap>
                    {state.activeSession ? 'Stop focus session' : 'Start focus timer'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openQuickNote(e.currentTarget)}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
                  >
                    <NotebookPen className="h-3.5 w-3.5 text-[#27272A]" />
                    New quick note
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setShortcutTab(null);
                  setCommandOpen(true);
                }}
                className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border-t border-[#E4E4E7] px-2.5 py-1.5 text-left text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] dark:border-[#222228] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
              >
                <Search className="h-3.5 w-3.5 text-[#09090B]" />
                Search anything
              </button>
            </div>
          </div>
        ) : null}

        {/* Expanding DECH. Glass Quick Menu (reveals all other sections & actions) */}
        {fabMenuOpen ? (
          <div className="dtd-grow-menu pointer-events-auto w-64 rounded-[28px] border border-black/10 bg-white/95 p-3 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0f0f12]/95">
            <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#09090B]/40 dark:text-white/35">
              Workspace menu
            </p>
            <div className="grid grid-cols-2 gap-1.5 border-b border-black/[0.07] pb-2.5 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={(e) => openQuickNote(e.currentTarget)}
                className="dtd-tap flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-black/[0.05] text-xs font-semibold text-[#09090B] hover:bg-black/[0.09] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <NotebookPen className="h-3.5 w-3.5 shrink-0" />
                Note
              </button>
              <button
                type="button"
                onClick={() => {
                  setFabMenuOpen(false);
                  if (state.activeSession) {
                    stopSession();
                    showToast('Focus saved');
                  } else {
                    startSession('work');
                    showToast('Focus started');
                  }
                }}
                className="dtd-tap flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#09090B] text-xs font-semibold text-white dark:bg-white dark:text-[#09090B]"
              >
                <BlurIconSwap stateKey={Boolean(state.activeSession)}>
                  {state.activeSession ? <Square className="h-3.5 w-3.5 shrink-0" /> : <Play className="h-3.5 w-3.5 shrink-0" />}
                </BlurIconSwap>
                {state.activeSession ? 'Stop' : 'Focus'}
              </button>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-0.5">
              {ALL_NAV_ORDER.filter(
                (k) => !MOBILE_PILL_TABS.some((t) => t.key === k),
              ).map((k) => {
                const def = [...PRIMARY_NAV, ...SECONDARY_NAV].find((i) => i.key === k)!;
                const Icon = def.icon;
                const active = activeTab === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleNav(k)}
                    className={`dtd-tap flex h-10 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#09090B] text-white dark:bg-white dark:text-[#09090B]'
                        : 'text-[#09090B]/70 hover:bg-black/[0.05] hover:text-[#09090B] dark:text-white/65 dark:hover:bg-white/[0.07] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {def.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setFabMenuOpen(false);
                  setShowGlassHero(true);
                }}
                className="dtd-tap mt-1 flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border-t border-black/[0.07] px-3 text-xs font-semibold text-[#09090B]/70 hover:bg-black/[0.05] hover:text-[#09090B] dark:border-white/[0.07] dark:text-white/65 dark:hover:bg-white/[0.07] dark:hover:text-white"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                Day-2-Dech
              </button>
            </div>
          </div>
        ) : null}

        {/* Unified DECH. Bottom Pill Dock */}
        <nav
          aria-label="Workspace quick navigation"
          className="dtd-floating-pill pointer-events-auto flex items-center gap-1.5 rounded-[28px] p-2"
        >
          {MOBILE_PILL_TABS.map((tab) => (
            <FloatingPillTab
              key={tab.key}
              label={tab.label}
              Icon={tab.icon}
              active={activeTab === tab.key}
              badgeCount={tab.key === 'Alerts' ? pendingAlertsCount : 0}
              onSelect={() => handleNav(tab.key)}
              onLongPress={() => setShortcutTab(tab.key)}
            />
          ))}

          <div className="mx-1 h-7 w-px bg-black/10 dark:bg-white/10" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              setFabMenuOpen(false);
              setShortcutTab(null);
              handleNav('Queries');
            }}
            aria-label="Smart Lookup"
            title="Smart Lookup"
            className={`dtd-tap flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl transition-all duration-200 ${
              activeTab === 'Queries'
                ? 'bg-[#09090B] text-white shadow-md dark:bg-white dark:text-[#09090B]'
                : 'text-[#09090B]/45 hover:bg-black/[0.06] hover:text-[#09090B] dark:text-white/45 dark:hover:bg-white/[0.08] dark:hover:text-white'
            }`}
          >
            <Search className="h-[20px] w-[20px]" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShortcutTab(null);
              setFabMenuOpen((v) => !v);
            }}
            aria-label={fabMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
            title="All sections & quick actions"
            className={`dtd-tap flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl border transition-all duration-200 ${
              fabMenuOpen
                ? 'border-[#09090B] bg-[#09090B] text-white dark:border-white dark:bg-white dark:text-[#09090B]'
                : 'border-black/[0.07] bg-black/[0.04] text-[#09090B]/70 hover:bg-black/[0.08] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-white/70 dark:hover:bg-white/[0.10]'
            }`}
          >
            <BlurIconSwap stateKey={fabMenuOpen ? 'x' : 'grid'}>
              {fabMenuOpen ? <X className="h-[19px] w-[19px]" /> : <Grid className="h-[19px] w-[19px]" />}
            </BlurIconSwap>
          </button>
        </nav>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenQuickNote={() => openQuickNote(null)}
      />
      <QuickNotePopover
        open={quickNoteOpen}
        originRect={quickNoteOrigin}
        onClose={() => {
          setQuickNoteOpen(false);
          setQuickNoteOrigin(null);
        }}
      />
      <ToastBar />
      {pageLoadingLabel ? (
        <DayToDechLoader variant="full" isTransition message={pageLoadingLabel} />
      ) : null}
    </div>
    </ScrollChromeProvider>
  );
}

export default function App() {
  return (
    <AppProvider>
      <WorkspaceShell />
    </AppProvider>
  );
}
