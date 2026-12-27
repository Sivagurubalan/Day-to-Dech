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
      className={`dtd-tap relative flex min-h-[48px] flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[10px] font-semibold transition-colors ${
        active
          ? 'bg-[#2563EB] text-white shadow-xs dark:bg-[#3B82F6]'
          : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
      }`}
    >
      <span className={active ? 'dtd-icon-pop' : ''}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="truncate">{label}</span>
      {badgeCount && badgeCount > 0 ? (
        <span
          className={`absolute top-1 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold ${
            active
              ? 'bg-white text-[#2563EB]'
              : 'bg-[#DC2626] text-white dark:bg-[#EF4444]'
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
      className="font-display truncate text-sm font-bold tracking-tight text-[#0F172A] transition-all duration-150 dark:text-[#F1F5F9]"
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
        className="font-display absolute left-0 truncate text-[15px] font-bold tracking-tight text-[#0F172A] transition-all duration-150 dark:text-[#F1F5F9]"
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
      className="dtd-push-canvas dtd-stage-canvas relative z-30 flex min-w-0 flex-1 flex-col bg-[#F8FAFC] dark:bg-[#090D16] lg:bg-transparent lg:dark:bg-transparent"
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
  const [previewLoader, setPreviewLoader] = useState(false);
  const prevUserIdRef = useRef<string | null>(null);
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

  // Allow replaying the loading screen from Settings or Top Bar
  useEffect(() => {
    const onPreview = () => setPreviewLoader(true);
    window.addEventListener('dtd:preview-loader', onPreview);
    return () => window.removeEventListener('dtd:preview-loader', onPreview);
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

  if (previewLoader) {
    return (
      <DayToDechLoader
        variant="full"
        message="Loading Day-to-Dech"
        onClose={() => setPreviewLoader(false)}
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
                ? 'bg-[#2563EB] text-white shadow-xs dark:bg-[#3B82F6] dark:text-white'
                : isHovered
                  ? 'text-[#0F172A] dark:text-[#F1F5F9]'
                  : 'text-[#475569] dark:text-[#94A3B8]'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Icon
                className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                  active ? 'text-white' : ''
                } ${isHovered && !active ? 'scale-110 text-[#2563EB] dark:text-[#3B82F6]' : ''}`}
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
                  active ? 'text-white/85' : 'text-[#64748B] dark:text-[#94A3B8]'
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
    <div className="dtd-ambient-canvas relative flex min-h-screen overflow-x-hidden text-[#0F172A] dark:text-[#F1F5F9] scene-3d">
      {/* Stitch 3D Floating Ambient Geometry Planes */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden scene-3d">
        <div className="absolute -top-28 right-12 h-96 w-96 rounded-full bg-[#2563EB]/9 blur-3xl animate-float-3d dark:bg-[#3B82F6]/12" />
        <div className="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-[#0D9488]/9 blur-3xl animate-float-3d-rev dark:bg-[#14B8A6]/10" />
      </div>

      {/* Desktop Frosted Glass Left Sidebar */}
      <aside className="glass-sidebar sticky top-0 z-30 hidden h-screen w-[252px] shrink-0 flex-col justify-between border-r px-3.5 py-5 lg:flex">
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between px-1.5">
            <button type="button" onClick={() => handleNav('Today')} className="cursor-pointer">
              <BrandCrest size="sm" />
            </button>
            <button
              type="button"
              onClick={(e) => openQuickNote(e.currentTarget)}
              title="Quick note"
              aria-label="Open quick note scratchpad"
              className="glass-nav-item dtd-tap flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[#0D9488] dark:text-[#14B8A6]"
            >
              <NotebookPen className="h-4 w-4" />
            </button>
          </div>

          {/* Glass Quick Command Search Bar */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="glass-surface-subtle dtd-tap flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs text-[#475569] transition-all hover:border-[#2563EB]/40 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#3B82F6]/50 dark:hover:text-[#F1F5F9]"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#3B82F6]" />
              <span className="truncate">Quick search…</span>
            </span>
            <kbd className="font-mono-num shrink-0 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Ctrl K
            </kbd>
          </button>

          <nav aria-label="Workspace navigation" className="space-y-5">
            <div>
              <p className="mb-1.5 px-3 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Workspace
              </p>
              {renderNavList(PRIMARY_NAV, true)}
            </div>
            <div>
              <p className="mb-1.5 px-3 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Tools
              </p>
              {renderNavList(SECONDARY_NAV, true)}
            </div>
          </nav>
        </div>

        {/* Bottom Dock: Live Clock + Mini Focus Widget + Account */}
        <div className="space-y-3">
          <div className="glass-surface-subtle rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono-num text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {clockTime}
                </div>
                <div className="truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {clockDate}
                </div>
              </div>
              {state.activeSession ? (
                <button
                  type="button"
                  onClick={() => {
                    stopSession();
                    showToast('Focus session saved');
                  }}
                  title="Stop focus session"
                  aria-label="Stop focus session"
                  className="dtd-tap inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                >
                  <BlurIconSwap stateKey="stop">
                    <Square className="h-3 w-3" />
                  </BlurIconSwap>
                  <span className="font-mono-num">
                    {formatElapsed(state.activeSession.startedAt)}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    startSession('work');
                    showToast('Focus session started');
                  }}
                  title="Start focus timer"
                  aria-label="Start focus timer"
                  className="dtd-tap inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#2563EB]/30 bg-white px-2.5 text-[11px] font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white dark:border-[#3B82F6]/40 dark:bg-[#121826] dark:text-[#3B82F6] dark:hover:bg-[#3B82F6] dark:hover:text-white"
                >
                  <BlurIconSwap stateKey="play">
                    <Play className="h-3 w-3" />
                  </BlurIconSwap>
                  Focus
                </button>
              )}
            </div>
            {state.activeSession ? (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E]">
                <Clock className="h-3 w-3" />
                <span>Focus session running</span>
              </div>
            ) : null}
          </div>

          <div className="border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
            <div className="mb-2.5 flex items-center gap-2.5 px-1.5">
              {session.user.avatarUrl ? (
                <img
                  src={session.user.avatarUrl}
                  alt={userName}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full border border-[#E2E8F0] object-cover dark:border-[#1E293B]"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-[#3B82F6]">
                  {initials || 'M'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {userName}
                </div>
                <div className="truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {userSub}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
                className="dtd-tap glass-surface-subtle flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
              >
                <BlurIconSwap stateKey={resolvedTheme}>
                  {resolvedTheme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 text-[#F59E0B]" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-[#2563EB]" />
                  )}
                </BlurIconSwap>
                {resolvedTheme === 'dark' ? 'Light' : 'Dark'}
              </button>
              <button
                type="button"
                onClick={() => handleNav('Settings')}
                className="dtd-tap glass-surface-subtle flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
              >
                <Settings className="h-3.5 w-3.5" />
                Settings
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Floating 3D Frosted Glassmorphism Hover Popover (Desktop Menu Bar) */}
      {hoveredNav && activePopover ? (
        <div
          style={{top: `${hoveredNav.top}px`, left: '264px'}}
          onMouseEnter={cancelPopoverClose}
          onMouseLeave={schedulePopoverClose}
          className="glass-popover fixed z-40 hidden w-64 rounded-2xl p-4 lg:block"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {activePopover.title}
            </h3>
            <span className="font-mono-num text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Alt+{ALL_NAV_ORDER.indexOf(hoveredNav.key) + 1}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {activePopover.subtitle}
          </p>
          <p className="mt-2.5 border-t border-[#E2E8F0] pt-2 text-[11px] font-medium text-[#0D9488] dark:border-[#1E293B] dark:text-[#14B8A6]">
            {activePopover.meta}
          </p>
          <button
            type="button"
            onClick={activePopover.onAction}
            className="mt-3 flex w-full cursor-pointer items-center justify-between rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          >
            <span>{activePopover.actionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Push-Over Mobile Navigation Drawer (sits behind shifted canvas) */}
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
              className="dtd-tap flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {renderNavList(PRIMARY_NAV, false)}
          <div className="border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
            {renderNavList(SECONDARY_NAV, false)}
          </div>
        </div>
        <div className="space-y-3 border-t border-[#E2E8F0] pt-3.5 dark:border-[#1E293B]">
          <div className="flex items-center gap-2.5 px-1">
            {session.user.avatarUrl ? (
              <img
                src={session.user.avatarUrl}
                alt={userName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full border border-[#E2E8F0] object-cover dark:border-[#1E293B]"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-[#3B82F6]">
                {initials || 'M'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {userName}
              </div>
              <div className="truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {userSub}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleNav('Settings')}
            className="dtd-tap flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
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

        {/* Desktop Ambient Top Bar (shrinks on scroll + displays collapsing editorial title) */}
        <header
          className={`glass-sidebar dtd-header-shrink sticky top-0 z-20 hidden items-center justify-between gap-4 border-b px-8 lg:flex ${
            scrolled ? 'py-1.5 shadow-sm' : 'py-2.5'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3 text-xs">
            <span className="font-mono-num shrink-0 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {clockTime}
            </span>
            <span className="text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
              |
            </span>
            <span className="truncate text-[#475569] dark:text-[#94A3B8]">
              {state.activeSession
                ? `Focus active · ${formatElapsed(state.activeSession.startedAt)}`
                : `${tabLabel} · ${clockDate}`}
            </span>
            <CollapsingHeaderTitle fallback={tabLabel} />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="dtd-tap glass-surface-subtle inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs font-medium whitespace-nowrap text-[#0F172A] hover:border-[#2563EB]/40 dark:text-[#F1F5F9] dark:hover:border-[#3B82F6]/50"
            >
              <Search className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#3B82F6]" />
              <span>Command</span>
              <span className="font-mono-num text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                Ctrl+K
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => openQuickNote(e.currentTarget)}
              className="dtd-tap inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0D9488]/30 bg-[#F0FDFA] px-3 text-xs font-semibold whitespace-nowrap text-[#0D9488] hover:bg-[#0D9488] hover:text-white dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6] dark:hover:bg-[#14B8A6] dark:hover:text-[#090D16]"
            >
              <NotebookPen className="h-3.5 w-3.5" />
              <span>Quick Note</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewLoader(true)}
              aria-label="Preview Day-to-Dech notch loader"
              className="dtd-tap glass-surface-subtle inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#3B82F6]" />
              <span>Notch</span>
            </button>
            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle color theme"
              className="dtd-tap glass-surface-subtle inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
            >
              <BlurIconSwap stateKey={resolvedTheme}>
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4 text-[#F59E0B]" />
                ) : (
                  <Moon className="h-4 w-4 text-[#2563EB]" />
                )}
              </BlurIconSwap>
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
              className="dtd-tap glass-surface-subtle flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#475569] dark:text-[#94A3B8]"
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
              onClick={(e) => openQuickNote(e.currentTarget)}
              aria-label="Quick note"
              className="dtd-tap glass-surface-subtle flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#0D9488] dark:text-[#14B8A6]"
            >
              <NotebookPen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="dtd-tap glass-surface-subtle flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#475569] dark:text-[#94A3B8]"
            >
              <BlurIconSwap stateKey={resolvedTheme}>
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4 text-[#F59E0B]" />
                ) : (
                  <Moon className="h-4 w-4 text-[#2563EB]" />
                )}
              </BlurIconSwap>
            </button>
          </div>
        </header>

        <main
          onTouchStart={onMainTouchStart}
          onTouchEnd={onMainTouchEnd}
          className="dtd-rubber-scroll mx-auto w-full max-w-[1180px] flex-1 px-4 pt-5 pb-28 sm:px-8 sm:py-8 lg:pb-10"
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

      {/* Floating Pill Bottom Navigation + Thumb-Zone Search + Expanding Quick Menu (Mobile/Tablet) */}
      {fabMenuOpen || shortcutTab ? (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px] lg:hidden"
          onClick={() => {
            setFabMenuOpen(false);
            setShortcutTab(null);
          }}
        />
      ) : null}

      <div
        aria-hidden={mobileMenuOpen}
        className={`dtd-dock-motion pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2 lg:hidden ${
          mobileMenuOpen ? 'translate-y-28 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Hold-for-shortcuts inline contextual card tailored to the held tab */}
        {shortcutTab ? (
          <div className="dtd-grow-menu-left pointer-events-auto self-start rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xl dark:border-[#1E293B] dark:bg-[#121826]">
            <p className="px-2.5 py-1 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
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
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Newspaper className="h-3.5 w-3.5 text-[#0D9488]" />
                    Nearby 100 km news
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNav('News');
                      window.dispatchEvent(new CustomEvent('dtd:news-shortcut', {detail: 'map'}));
                    }}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Grid className="h-3.5 w-3.5 text-[#2563EB]" />
                    Open News Map
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNav('News');
                      window.dispatchEvent(new CustomEvent('dtd:news-shortcut', {detail: 'saved'}));
                    }}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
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
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Inbox className="h-3.5 w-3.5 text-[#2563EB]" />
                    Open Inbox ({importantEmailsCount} key)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('Queries')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Search className="h-3.5 w-3.5 text-[#0D9488]" />
                    Analyze pasted email
                  </button>
                </>
              ) : shortcutTab === 'Alerts' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleNav('Alerts')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Bell className="h-3.5 w-3.5 text-[#DC2626]" />
                    Review {pendingAlertsCount > 0 ? `${pendingAlertsCount} pending` : 'alerts'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('Services')}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Grid className="h-3.5 w-3.5 text-[#0D9488]" />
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
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <BlurIconSwap stateKey={Boolean(state.activeSession)}>
                      {state.activeSession ? (
                        <Square className="h-3.5 w-3.5 text-[#DC2626]" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-[#2563EB]" />
                      )}
                    </BlurIconSwap>
                    {state.activeSession ? 'Stop focus session' : 'Start focus timer'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openQuickNote(e.currentTarget)}
                    className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <NotebookPen className="h-3.5 w-3.5 text-[#0D9488]" />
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
                className="dtd-tap flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border-t border-[#E2E8F0] px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                <Search className="h-3.5 w-3.5 text-[#2563EB]" />
                Search anything
              </button>
            </div>
          </div>
        ) : null}

        {/* Grows into a menu: compact + expands smoothly into quick actions & remaining tabs */}
        {fabMenuOpen ? (
          <div className="dtd-grow-menu pointer-events-auto w-60 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-2xl dark:border-[#1E293B] dark:bg-[#121826]">
            <p className="px-2.5 py-1 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Quick actions &amp; more
            </p>
            <div className="grid grid-cols-2 gap-1 pb-2 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={(e) => openQuickNote(e.currentTarget)}
                className="dtd-tap flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#F0FDFA] px-2.5 text-xs font-semibold text-[#0D9488] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
              >
                <NotebookPen className="h-4 w-4 shrink-0" />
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
                className="dtd-tap flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#EFF6FF] px-2.5 text-xs font-semibold text-[#2563EB] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]"
              >
                <BlurIconSwap stateKey={Boolean(state.activeSession)}>
                  {state.activeSession ? <Square className="h-4 w-4 shrink-0" /> : <Play className="h-4 w-4 shrink-0" />}
                </BlurIconSwap>
                {state.activeSession ? 'Stop' : 'Focus'}
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-1 gap-0.5">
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
                    className={`dtd-tap flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-xs font-medium ${
                      active
                        ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6]'
                        : 'text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {def.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Detached Floating Bottom Pill (clear of screen edges) */}
        <nav
          aria-label="Mobile quick navigation"
          className="pointer-events-auto flex w-full items-center gap-1.5"
        >
          <div className="dtd-floating-pill flex flex-1 items-center gap-1 rounded-[22px] p-1.5">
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
          </div>

          {/* Search at the bottom (thumb reach) */}
          <button
            type="button"
            onClick={() => {
              setFabMenuOpen(false);
              setShortcutTab(null);
              setCommandOpen(true);
            }}
            aria-label="Search at the bottom"
            className="dtd-floating-pill dtd-tap flex h-[58px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-[22px] text-[#2563EB] dark:text-[#3B82F6]"
          >
            <Search className="h-5 w-5" />
          </button>

          {/* Compact + button that grows smoothly into quick actions & extra tabs */}
          <button
            type="button"
            onClick={() => {
              setShortcutTab(null);
              setFabMenuOpen((v) => !v);
            }}
            aria-label={fabMenuOpen ? 'Close quick menu' : 'Open quick actions'}
            className="dtd-tap flex h-[58px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-[22px] bg-[#2563EB] text-white shadow-lg dark:bg-[#3B82F6]"
          >
            <BlurIconSwap stateKey={fabMenuOpen ? 'x' : 'plus'}>
              {fabMenuOpen ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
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
