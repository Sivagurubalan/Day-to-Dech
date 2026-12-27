import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BarChart2,
  Bell,
  BookOpen,
  CloudUpload,
  Grid,
  HeartPulse,
  Home,
  Inbox,
  Lock,
  MessageCircle,
  Moon,
  Newspaper,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {useApp, type TabKey} from '../store/AppContext';
import {useRubberBand, useSheetDrag} from './MotionPrimitives';

interface CommandItem {
  id: string;
  group: 'Navigate' | 'Quick Actions' | 'Reminders & Notes';
  label: string;
  hint: string;
  icon: React.ComponentType<{className?: string}>;
  shortcut?: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onOpenQuickNote,
}: {
  open: boolean;
  onClose: () => void;
  onOpenQuickNote: () => void;
}) {
  const {
    state,
    resolvedTheme,
    navigate,
    setThemeMode,
    startSession,
    stopSession,
    quickLog,
    runEncryptedBackup,
    analyzeAllEmails,
    refreshLocalNews,
    lockVault,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sheetDrag = useSheetDrag(onClose);
  const rubber = useRubberBand<HTMLDivElement>();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 25);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const navItems: Array<{
      key: TabKey;
      label: string;
      hint: string;
      icon: React.ComponentType<{className?: string}>;
      shortcut: string;
    }> = [
      {key: 'Today', label: 'Today', hint: 'Focus timer, reminders & daily plan', icon: Home, shortcut: 'Alt+1'},
      {key: 'News', label: 'Smart News', hint: '100 km local news, global search & GPS map', icon: Newspaper, shortcut: 'Alt+2'},
      {key: 'AI Inbox', label: 'Inbox', hint: 'Categorized mail & spam quarantine', icon: Inbox, shortcut: 'Alt+3'},
      {key: 'Queries', label: 'Queries', hint: 'Import & analyze full email threads', icon: Search, shortcut: 'Alt+4'},
      {key: 'Companion', label: 'Companion', hint: 'Streaming AI assistant', icon: MessageCircle, shortcut: 'Alt+5'},
      {key: 'Alerts', label: 'Alerts', hint: 'Pending escalations & caregiver log', icon: Bell, shortcut: 'Alt+6'},
      {key: 'Services', label: 'Services', hint: 'Local briefing & quick utilities', icon: Grid, shortcut: 'Alt+7'},
      {key: 'Habits', label: 'Rituals & Notes', hint: 'Habit logs & saved scratchpad notes', icon: BookOpen, shortcut: 'Alt+8'},
      {key: 'Insights', label: 'Insights', hint: 'Weekly charts, adherence & streak', icon: BarChart2, shortcut: 'Alt+9'},
      {key: 'Settings', label: 'Settings', hint: 'Appearance, vault PIN & backups', icon: Settings, shortcut: ''},
    ];

    const list: CommandItem[] = navItems.map((n) => ({
      id: `nav-${n.key}`,
      group: 'Navigate',
      label: n.label,
      hint: n.hint,
      icon: n.icon,
      shortcut: n.shortcut,
      run: () => {
        navigate(n.key);
        onClose();
      },
    }));

    list.push({
      id: 'act-focus',
      group: 'Quick Actions',
      label: state.activeSession ? 'Stop active focus session' : 'Start 25m focus session',
      hint: state.activeSession ? 'Save elapsed minutes to Insights' : 'Begin deep work timer immediately',
      icon: state.activeSession ? Square : Play,
      run: () => {
        if (state.activeSession) {
          stopSession();
          showToast('Focus session saved');
        } else {
          startSession('work');
          navigate('Today');
          showToast('Focus session started');
        }
        onClose();
      },
    });

    list.push({
      id: 'act-note',
      group: 'Quick Actions',
      label: 'Add quick note',
      hint: 'Capture a thought without leaving this screen',
      icon: Plus,
      run: () => {
        onClose();
        onOpenQuickNote();
      },
    });

    list.push({
      id: 'act-health',
      group: 'Quick Actions',
      label: 'Quick-log Health & Vitals',
      hint: 'Record water, meds, or stretching right now',
      icon: HeartPulse,
      run: () => {
        quickLog('health');
        showToast('Logged Health & Vitals');
        onClose();
      },
    });

    list.push({
      id: 'act-theme',
      group: 'Quick Actions',
      label: `Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} mode`,
      hint:
        resolvedTheme === 'dark'
          ? 'Switch to bright Slate & Blue canvas'
          : 'Switch to deep Navy Slate & Blue canvas',
      icon: resolvedTheme === 'dark' ? Sun : Moon,
      run: () => {
        setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark');
        onClose();
      },
    });

    list.push({
      id: 'act-analyze-mail',
      group: 'Quick Actions',
      label: 'Analyze all inbox emails',
      hint: 'Check authenticity, spam signals & priority',
      icon: ShieldCheck,
      run: () => {
        onClose();
        navigate('AI Inbox');
        void analyzeAllEmails().then((res) => showToast(res.message));
      },
    });

    list.push({
      id: 'act-news',
      group: 'Quick Actions',
      label: 'Refresh local news briefing',
      hint: 'Pull latest neighborhood updates',
      icon: Newspaper,
      run: () => {
        onClose();
        navigate('Today');
        void refreshLocalNews().then(() => showToast('Local news refreshed'));
      },
    });

    list.push({
      id: 'act-backup',
      group: 'Quick Actions',
      label: 'Run encrypted backup',
      hint: 'Save an AES-256-GCM workspace snapshot',
      icon: CloudUpload,
      run: () => {
        onClose();
        void runEncryptedBackup().then((res) => showToast(res.message));
      },
    });

    if (state.account && !state.emailVault.locked) {
      list.push({
        id: 'act-lock',
        group: 'Quick Actions',
        label: 'Lock email vault',
        hint: 'Require your PIN before viewing messages',
        icon: Lock,
        run: () => {
          lockVault();
          showToast('Email vault locked');
          onClose();
        },
      });
    }

    // Live searchable reminders & notes
    state.reminders.slice(0, 6).forEach((r) => {
      list.push({
        id: `rem-${r.id}`,
        group: 'Reminders & Notes',
        label: r.title,
        hint: `Reminder · ${r.time || r.scheduleType}`,
        icon: Bell,
        run: () => {
          navigate('Today');
          onClose();
        },
      });
    });

    state.notes.slice(0, 5).forEach((n) => {
      list.push({
        id: `note-${n.id}`,
        group: 'Reminders & Notes',
        label: n.body,
        hint: 'Saved note in Rituals & Notes',
        icon: BookOpen,
        run: () => {
          navigate('Habits');
          onClose();
        },
      });
    });

    return list;
  }, [
    state.activeSession,
    state.account,
    state.emailVault.locked,
    state.reminders,
    state.notes,
    resolvedTheme,
    navigate,
    setThemeMode,
    startSession,
    stopSession,
    quickLog,
    runEncryptedBackup,
    analyzeAllEmails,
    refreshLocalNews,
    lockVault,
    showToast,
    onClose,
    onOpenQuickNote,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const grouped: Array<{group: string; entries: Array<{item: CommandItem; flatIdx: number}>}> = [];
  filtered.forEach((item, flatIdx) => {
    const existing = grouped.find((g) => g.group === item.group);
    if (existing) existing.entries.push({item, flatIdx});
    else grouped.push({group: item.group, entries: [{item, flatIdx}]});
  });

  return (
    <div
      className="glass-modal-backdrop fixed inset-0 z-50 flex items-end justify-center p-2 sm:items-start sm:px-4 sm:pt-[12vh]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
    >
      <div
        {...sheetDrag.handlers}
        style={{
          transform: sheetDrag.transform,
          transition: sheetDrag.transition,
        }}
        className="glass-modal-panel dtd-sheet-up flex w-full max-w-xl flex-col-reverse overflow-hidden rounded-2xl sm:flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-t border-[#E2E8F0] px-4 py-3.5 sm:border-t-0 sm:border-b dark:border-[#1E293B]">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#2563EB] dark:text-[#3B82F6]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a screen, run an action, or search notes…"
            className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-[#F1F5F9] dark:placeholder:text-[#94A3B8]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="dtd-tap flex h-10 w-10 sm:h-7 sm:w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          ref={rubber.ref}
          {...rubber.handlers}
          style={rubber.style}
          className="dtd-rubber-scroll max-h-[56vh] overflow-y-auto p-2.5"
        >
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
              No matching screens, actions, or notes found.
            </p>
          ) : (
            <div className="space-y-3">
              {grouped.map((section) => (
                <div key={section.group}>
                  <p className="mb-1 px-2.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {section.group}
                  </p>
                  <div className="space-y-0.5">
                    {section.entries.map(({item, flatIdx}) => {
                      const Icon = item.icon;
                      const selected = flatIdx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={item.run}
                          className={`dtd-tap flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            selected
                              ? 'bg-[#EFF6FF] text-[#0F172A] dark:bg-[#3B82F6]/15 dark:text-[#F1F5F9]'
                              : 'text-[#475569] dark:text-[#94A3B8]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                selected
                                  ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6]'
                                  : 'bg-[#F1F5F9] text-[#2563EB] dark:bg-[#1E293B] dark:text-[#3B82F6]'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">{item.label}</span>
                              <span className="block truncate text-xs text-[#475569] dark:text-[#94A3B8]">
                                {item.hint}
                              </span>
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {item.shortcut ? (
                              <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                {item.shortcut}
                              </span>
                            ) : null}
                            {selected ? (
                              <ArrowRight className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#3B82F6]" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Subtle drag handle on mobile (sits visually at top because of flex-col-reverse) */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
        </div>

        <div className="hidden items-center justify-between border-t border-[#E2E8F0] px-4 py-2 text-[11px] text-[#475569] sm:flex dark:border-[#1E293B] dark:text-[#94A3B8]">
          <span>Use ↑ ↓ to navigate · Enter to select</span>
          <span className="font-mono-num">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
