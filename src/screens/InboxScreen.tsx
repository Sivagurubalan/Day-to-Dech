import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Clock,
  Database,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Unlink,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {EmailDetailModal} from '../components/EmailDetailModal';
import {EmailVaultGate} from '../components/EmailVaultGate';
import {useLongPress} from '../components/MotionPrimitives';
import {Badge, Button, Card, Chip, ScreenHeader, SectionTitle, StatTile} from '../components/ui';
import type {EmailCategoryKey, EmailMessage, EmailPriorityLevel} from '../shared';
import {useApp} from '../store/AppContext';
import {
  categoryLabelFromKey,
  EMAIL_CATEGORY_DEFS,
  normalizeCategoryKey,
  priorityFromEmail,
} from '../store/helpers';

const CATEGORY_ICON: Record<EmailCategoryKey, React.ComponentType<{className?: string}>> = {
  work: Briefcase,
  personal: User,
  education: GraduationCap,
  finance: Wallet,
  promotions: Tag,
  spam: ShieldAlert,
};

const CATEGORY_ACCENT: Record<EmailCategoryKey, string> = {
  work: 'text-[#2563EB] dark:text-[#3B82F6]',
  personal: 'text-[#0D9488] dark:text-[#14B8A6]',
  education: 'text-[#2563EB] dark:text-[#3B82F6]',
  finance: 'text-[#16A34A] dark:text-[#22C55E]',
  promotions: 'text-[#D97706] dark:text-[#F59E0B]',
  spam: 'text-[#DC2626] dark:text-[#EF4444]',
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function WorkflowPipelineStrip({
  isBusy,
  hasAccount,
  hasEmails,
}: {
  isBusy: boolean;
  hasAccount: boolean;
  hasEmails: boolean;
}) {
  const steps = [
    {label: 'Gmail API', icon: Mail, active: hasAccount},
    {label: 'Backend Processor', icon: Server, active: isBusy || hasEmails},
    {label: 'AI Classifier', icon: Sparkles, active: isBusy || hasEmails},
    {label: 'Priority & Category', icon: Tag, active: hasEmails},
    {label: 'Database', icon: Database, active: hasEmails},
    {label: 'Dashboard', icon: LayoutDashboard, active: hasEmails},
  ];
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white/85 px-4 py-3 dark:border-[#1E293B] dark:bg-[#121826]/85">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-[11px] font-medium">
        {steps.map((step, idx) => {
          const Icon = step.icon;
          return (
            <React.Fragment key={step.label}>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 ${
                  step.active
                    ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]'
                    : 'bg-[#F8FAFC] text-[#475569] dark:bg-[#090D16] dark:text-[#94A3B8]'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                {step.label}
              </span>
              {idx < steps.length - 1 ? (
                <ArrowRight className="h-3 w-3 shrink-0 text-[#475569]/60 dark:text-[#94A3B8]/60" />
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

function InteractiveEmailRow({
  email,
  showShortcuts,
  onOpen,
  onShowShortcuts,
  onCloseShortcuts,
  onToggleRead,
  onToggleImportant,
  onMarkSpam,
  onMarkAuthentic,
  onDelete,
  className,
  children,
}: {
  email: EmailMessage;
  showShortcuts: boolean;
  onOpen: (el: HTMLElement | null) => void;
  onShowShortcuts: () => void;
  onCloseShortcuts: () => void;
  onToggleRead: () => void;
  onToggleImportant: () => void;
  onMarkSpam: () => void;
  onMarkAuthentic: () => void;
  onDelete: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const {handlers, consumeIfLongPressed} = useLongPress(() => {
    onShowShortcuts();
  });
  const isSpam = email.verdict === 'fake_spam' || normalizeCategoryKey(email.categoryKey) === 'spam';

  return (
    <div
      {...handlers}
      onContextMenu={(e) => {
        e.preventDefault();
        onShowShortcuts();
      }}
      onClick={(e) => {
        if (consumeIfLongPressed(e)) return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        onOpen(e.currentTarget);
      }}
      className={`dtd-press-card relative cursor-pointer ${className}`}
    >
      {children}
      {showShortcuts ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="dtd-grow-menu absolute right-1 top-2 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#1E293B] dark:bg-[#121826]"
        >
          <button
            type="button"
            onClick={() => {
              onToggleRead();
              onCloseShortcuts();
            }}
            className="dtd-tap cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            {email.read ? 'Mark unread' : 'Mark read'}
          </button>
          {!isSpam ? (
            <button
              type="button"
              onClick={() => {
                onToggleImportant();
                onCloseShortcuts();
              }}
              className="dtd-tap cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#D97706] hover:bg-[#D97706]/10 dark:text-[#F59E0B]"
            >
              {email.isImportant ? 'Unstar' : 'Star'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (isSpam) onMarkAuthentic();
              else onMarkSpam();
              onCloseShortcuts();
            }}
            className="dtd-tap cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            {isSpam ? 'Not spam' : 'Spam'}
          </button>
          <button
            type="button"
            onClick={() => {
              onDelete();
              onCloseShortcuts();
            }}
            className="dtd-tap cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#DC2626]/10 dark:text-[#EF4444]"
          >
            Delete
          </button>
          <button
            type="button"
            aria-label="Close shortcuts"
            onClick={onCloseShortcuts}
            className="dtd-tap inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function InboxScreen() {
  const {
    state,
    session,
    isAnalyzingEmails,
    isSyncingGmail,
    isLoadingEmails,
    gmailConnected,
    gmailNeedsReauth,
    emailError,
    connectGmailAndSync,
    syncGmailEmails,
    loadOriginalEmailHtml,
    disconnectMailbox,
    clearEmailError,
    lockVault,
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
    showToast,
  } = useApp();

  const [connecting, setConnecting] = useState(false);
  const [showAddMail, setShowAddMail] = useState(false);
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [fullBody, setFullBody] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const [selectedOriginRect, setSelectedOriginRect] = useState<DOMRect | null>(null);
  const [shortcutEmailId, setShortcutEmailId] = useState<string | null>(null);
  const [confirmClearSpam, setConfirmClearSpam] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const openEmailWithMorph = (emailId: string, el: HTMLElement | null) => {
    setShortcutEmailId(null);
    setSelectedOriginRect(el ? el.getBoundingClientRect() : null);
    setSelectedEmailId(emailId);
  };

  const closeEmailModal = () => {
    setSelectedEmailId(null);
    setSelectedOriginRect(null);
  };

  // Live search & filter state (Category, Sender, Priority)
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EmailCategoryKey>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | EmailPriorityLevel>('all');
  const [senderFilter, setSenderFilter] = useState<string>('all');

  const isBusy = isAnalyzingEmails || isSyncingGmail;

  const activeCategories = useMemo(
    () =>
      EMAIL_CATEGORY_DEFS.map((def) => {
        const found = state.emailCategories.find(
          (c) => !c.mergedIntoId && normalizeCategoryKey(c.stableKey) === def.stableKey,
        );
        return found ? {...found, name: def.name, stableKey: def.stableKey} : {
          id: def.id,
          userId: session?.user.id ?? 'local',
          name: def.name,
          stableKey: def.stableKey,
        };
      }),
    [session?.user.id, state.emailCategories],
  );

  const selectedEmail = useMemo(
    () => state.emails.find((m) => m.id === selectedEmailId) ?? null,
    [selectedEmailId, state.emails],
  );

  const uniqueSenders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of state.emails) {
      const label = e.sender.trim();
      if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
  }, [state.emails]);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.emails.filter((m) => {
      const catKey = normalizeCategoryKey(
        m.categoryKey ?? activeCategories.find((c) => c.id === m.categoryId)?.stableKey,
      );
      const priority = priorityFromEmail(m);

      if (categoryFilter !== 'all' && catKey !== categoryFilter) return false;
      if (priorityFilter !== 'all' && priority !== priorityFilter) return false;
      if (senderFilter !== 'all' && m.sender.trim() !== senderFilter) return false;
      if (!q) return true;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.body ?? '').toLowerCase().includes(q) ||
        (m.summary ?? '').toLowerCase().includes(q) ||
        (m.importanceReason ?? '').toLowerCase().includes(q) ||
        (m.deadline ?? '').toLowerCase().includes(q) ||
        (m.urgentSignals ?? []).some((s) => s.toLowerCase().includes(q)) ||
        categoryLabelFromKey(catKey).toLowerCase().includes(q)
      );
    });
  }, [activeCategories, categoryFilter, priorityFilter, searchQuery, senderFilter, state.emails]);

  const importantEmails = useMemo(
    () =>
      filteredEmails
        .filter((e) => {
          const catKey = normalizeCategoryKey(e.categoryKey ?? e.categoryId);
          return e.isImportant && e.verdict !== 'fake_spam' && catKey !== 'spam';
        })
        .sort((a, b) => (b.importanceScore ?? 50) - (a.importanceScore ?? 50)),
    [filteredEmails],
  );

  const highPriorityCount = useMemo(
    () =>
      state.emails.filter(
        (e) =>
          priorityFromEmail(e) === 'High' &&
          e.verdict !== 'fake_spam' &&
          normalizeCategoryKey(e.categoryKey) !== 'spam',
      ).length,
    [state.emails],
  );

  const spamCount = useMemo(
    () =>
      state.emails.filter(
        (e) =>
          e.verdict === 'fake_spam' ||
          normalizeCategoryKey(
            e.categoryKey ?? activeCategories.find((c) => c.id === e.categoryId)?.stableKey,
          ) === 'spam',
      ).length,
    [activeCategories, state.emails],
  );

  const totalImportantCount = useMemo(
    () =>
      state.emails.filter(
        (e) =>
          e.isImportant &&
          e.verdict !== 'fake_spam' &&
          normalizeCategoryKey(e.categoryKey) !== 'spam',
      ).length,
    [state.emails],
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    categoryFilter !== 'all' ||
    priorityFilter !== 'all' ||
    senderFilter !== 'all';

  const handleConnectGmail = async () => {
    setConnecting(true);
    const res = await connectGmailAndSync(session?.user.email ?? undefined);
    setConnecting(false);
    showToast(res.message);
  };

  const handleSyncGmail = async (rescan = false) => {
    const res = await syncGmailEmails({rescan});
    showToast(res.message);
  };

  const handleAnalyzeAll = async () => {
    const res = await analyzeAllEmails();
    showToast(res.message);
  };

  const handleClassifyNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addMode === 'bulk') {
      if (!bulkText.trim()) return;
      setSubmitting(true);
      const res = await importAndAnalyzeEmails(bulkText);
      setSubmitting(false);
      if (res.ok) {
        setBulkText('');
        setShowAddMail(false);
      }
      showToast(res.message);
      return;
    }

    if (!subject.trim() && !fullBody.trim()) return;
    setSubmitting(true);
    const res = await addCustomEmailCheck(sender, subject, fullBody);
    setSubmitting(false);
    if (!res.ok || !res.email) {
      showToast(res.error || 'Could not analyze email.');
      return;
    }
    setSender('');
    setSubject('');
    setFullBody('');
    setShowAddMail(false);
    showToast(
      `Sorted into ${categoryLabelFromKey(res.email.categoryKey)} · ${priorityFromEmail(res.email)} priority`,
    );
  };

  const priorityTone = (p: EmailPriorityLevel): 'critical' | 'amber' | 'neutral' =>
    p === 'High' ? 'critical' : p === 'Medium' ? 'amber' : 'neutral';

  // ---- Signed-out / Not yet connected Gmail state (no fake data) ----
  if (!state.account && state.emails.length === 0) {
    return (
      <div className="space-y-6 dtd-enter">
        <ScreenHeader
          eyebrow="AI Email Intelligence"
          title="Inbox"
          subtitle="Connect Gmail securely to classify messages into Work, Personal, Education, Finance, Promotions, and Spam with High, Medium, or Low priority and clear importance explanations."
        />

        <WorkflowPipelineStrip isBusy={isBusy || connecting} hasAccount={false} hasEmails={false} />

        {emailError ? (
          <div className="space-y-3 rounded-xl border border-[#DC2626]/35 bg-[#DC2626]/8 px-4 py-3 text-sm text-[#DC2626] dark:border-[#EF4444]/40 dark:bg-[#EF4444]/12 dark:text-[#EF4444]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{emailError}</span>
              </div>
              <button
                type="button"
                onClick={clearEmailError}
                className="cursor-pointer rounded p-0.5 hover:bg-black/5"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {emailError.toLowerCase().includes('test user') ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9]">
                <p className="font-semibold">How to fix Google&apos;s &ldquo;Access blocked&rdquo; error:</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#475569] dark:text-[#94A3B8]">
                  <li>
                    Open Google Cloud Console and select project{' '}
                    <span className="font-mono font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      gen-lang-client-0792365231
                    </span>
                    .
                  </li>
                  <li>
                    Go to <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Google Auth Platform → Audience</span> (or{' '}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">OAuth consent screen</span>) →{' '}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Test users</span> and add your Gmail address.
                  </li>
                  <li>
                    Save, wait 1–2 minutes, then click <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Connect Gmail</span> again (click{' '}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Continue</span> on the unverified-app notice). Or use the{' '}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Analyze an email right now</span> panel beside this.
                  </li>
                </ol>
              </div>
            ) : null}
            {emailError.toLowerCase().includes('pop-up') || emailError.toLowerCase().includes('popup') ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9]">
                <p className="font-semibold">How to allow the Google sign-in popup:</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#475569] dark:text-[#94A3B8]">
                  <li>
                    Click the <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">pop-up blocked</span> icon on the right side of your browser address bar.
                  </li>
                  <li>
                    Select <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Always allow pop-ups and redirects</span> for this site, then click <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Done</span>.
                  </li>
                  <li>
                    If you are viewing inside an embedded preview, open the app directly in a new browser tab so Google can complete sign-in cleanly.
                  </li>
                </ol>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button tone="primary" size="sm" onClick={() => void handleConnectGmail()} disabled={connecting || isBusy}>
                    Try Connect Gmail again
                  </Button>
                </div>
              </div>
            ) : null}
            {emailError.toLowerCase().includes('gmail api') ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9]">
                <p className="font-semibold">Quick checklist to fix Gmail API access:</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#475569] dark:text-[#94A3B8]">
                  <li>
                    In Google Cloud Console (project{' '}
                    <span className="font-mono font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      gen-lang-client-0792365231
                    </span>
                    ), open <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">APIs &amp; Services → Library</span>, search for{' '}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Gmail API</span>, and click{' '}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Enable</span>.
                  </li>
                  <li>
                    When connecting Gmail, make sure the <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">View your email messages and settings</span> checkbox is checked before clicking Continue.
                  </li>
                  <li>
                    Wait 1–2 minutes after enabling the API, then click <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Connect Gmail</span> again.
                  </li>
                </ol>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="flex flex-col justify-between">
            <div>
              <SectionTitle title="Connect your Gmail account" icon={<Mail className="h-4 w-4" />} />
              <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                Day-to-Dech reads your inbox securely in read-only mode, runs each email through the
                AI Classification Engine to detect sender intent, deadlines, and urgency, saves
                results to your database, and separates important mail from categories.
              </p>
              <ul className="mt-4 space-y-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                <li className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#3B82F6]" />
                  Automatic sorting: Work, Personal, Education, Finance, Promotions, Spam
                </li>
                <li className="flex items-center gap-2">
                  <Lightbulb className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#14B8A6]" />
                  Explains clearly why each email is marked important
                </li>
                <li className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#22C55E]" />
                  Protected inside your workspace PIN vault (default 2468)
                </li>
              </ul>
            </div>

            <div className="mt-6">
              <button
                type="button"
                disabled={connecting || isBusy}
                onClick={() => void handleConnectGmail()}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#0F172A] shadow-xs transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#334155] dark:bg-[#182235] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                <GoogleMark />
                {connecting || isSyncingGmail ? 'Connecting & analyzing Gmail…' : 'Connect Gmail with Google'}
              </button>
            </div>
          </Card>

          <Card>
            <SectionTitle title="Or analyze an email right now" icon={<Plus className="h-4 w-4" />} />
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Paste any email sender, subject, and message body to run it through the exact same
              backend AI classification and database pipeline.
            </p>
            <form onSubmit={(e) => void handleClassifyNew(e)} className="mt-4 space-y-3">
              <input
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="Sender (e.g. manager@company.com)"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Email subject"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <textarea
                rows={4}
                value={fullBody}
                onChange={(e) => setFullBody(e.target.value)}
                placeholder="Paste the email content here..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <Button type="submit" tone="primary" className="w-full" disabled={submitting || isBusy}>
                {submitting ? 'Analyzing with AI…' : 'Analyze & save to dashboard'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    );
  }

  // ---- Locked Email Vault ----
  if (state.emailVault.locked) {
    return (
      <div className="space-y-6 dtd-enter">
        <ScreenHeader
          eyebrow="Protected mail"
          title="Inbox"
          subtitle="Unlock with your vault PIN to view analyzed emails and priority insights."
        />
        <EmailVaultGate />
      </div>
    );
  }

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow={state.account?.email || 'AI Email Intelligence'}
        title="Email Dashboard"
        subtitle={state.digest ?? 'Connect Gmail or add an email to run AI classification.'}
        right={
          <>
            {gmailConnected && !gmailNeedsReauth ? (
              <Button
                tone="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleSyncGmail(false)}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingGmail ? 'animate-spin' : ''}`} />
                {isSyncingGmail ? 'Syncing…' : 'Sync Gmail'}
              </Button>
            ) : (
              <button
                type="button"
                disabled={connecting || isBusy}
                onClick={() => void handleConnectGmail()}
                className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-[#334155] dark:bg-[#182235] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                <GoogleMark />
                {connecting ? 'Connecting…' : gmailNeedsReauth ? 'Reconnect Gmail' : 'Connect Gmail'}
              </button>
            )}
            <Button tone="secondary" size="sm" onClick={() => setShowAddMail((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              Analyze email
            </Button>
            {state.emails.length > 0 ? (
              <Button
                tone="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleAnalyzeAll()}
              >
                <Sparkles className={`h-3.5 w-3.5 ${isAnalyzingEmails ? 'animate-pulse' : ''}`} />
                {isAnalyzingEmails ? 'Analyzing…' : 'Re-classify all'}
              </Button>
            ) : null}
            <Button
              tone="ghost"
              size="sm"
              onClick={() => {
                lockVault();
                showToast('Vault locked');
              }}
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </Button>
            <Button
              tone="ghost"
              size="sm"
              aria-label="Disconnect mailbox"
              onClick={() => setConfirmDisconnect(true)}
            >
              <Unlink className="h-3.5 w-3.5" />
            </Button>
          </>
        }
      />

      <WorkflowPipelineStrip
        isBusy={isBusy}
        hasAccount={gmailConnected || Boolean(state.account)}
        hasEmails={state.emails.length > 0}
      />

      {/* Inline Error / Re-auth Banner */}
      {emailError ? (
        <div className="space-y-3 rounded-xl border border-[#DC2626]/35 bg-[#DC2626]/8 px-4 py-3 text-sm text-[#DC2626] dark:border-[#EF4444]/40 dark:bg-[#EF4444]/12 dark:text-[#EF4444]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{emailError}</span>
            </div>
            <div className="flex items-center gap-2">
              {gmailNeedsReauth ? (
                <Button tone="secondary" size="sm" onClick={() => void handleConnectGmail()}>
                  Reconnect Gmail
                </Button>
              ) : null}
              <button
                type="button"
                onClick={clearEmailError}
                className="cursor-pointer rounded p-1 hover:bg-black/5"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {emailError.toLowerCase().includes('test user') ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9]">
              <p className="font-semibold">How to fix Google&apos;s &ldquo;Access blocked&rdquo; error:</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#475569] dark:text-[#94A3B8]">
                <li>
                  Open Google Cloud Console and select project{' '}
                  <span className="font-mono font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    gen-lang-client-0792365231
                  </span>
                  .
                </li>
                <li>
                  Go to <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Google Auth Platform → Audience</span> (or{' '}
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">OAuth consent screen</span>) →{' '}
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Test users</span> and add your Gmail address.
                </li>
                <li>
                  Save, wait 1–2 minutes, then click <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Connect Gmail</span> again (or click{' '}
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Analyze email</span> to paste messages directly).
                </li>
              </ol>
            </div>
          ) : null}
          {emailError.toLowerCase().includes('pop-up') || emailError.toLowerCase().includes('popup') ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9]">
              <p className="font-semibold">How to allow the Google sign-in popup:</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#475569] dark:text-[#94A3B8]">
                <li>
                  Click the <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">pop-up blocked</span> icon in your browser address bar.
                </li>
                <li>
                  Choose <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Always allow pop-ups</span> for this site and click <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Done</span>.
                </li>
                <li>
                  If inside an embedded preview, open the app directly in a new browser tab and try again.
                </li>
              </ol>
              <div className="mt-2.5">
                <Button tone="primary" size="sm" onClick={() => void handleConnectGmail()} disabled={connecting || isBusy}>
                  Try Connect Gmail again
                </Button>
              </div>
            </div>
          ) : null}
          {emailError.toLowerCase().includes('gmail api') ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9]">
              <p className="font-semibold">Quick checklist to fix Gmail API access:</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#475569] dark:text-[#94A3B8]">
                <li>
                  In Google Cloud Console (project{' '}
                  <span className="font-mono font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    gen-lang-client-0792365231
                  </span>
                  ), open <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">APIs &amp; Services → Library</span>, search for{' '}
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Gmail API</span>, and click{' '}
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Enable</span>.
                </li>
                <li>
                  When connecting Gmail, make sure the <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">View your email messages and settings</span> checkbox is checked before clicking Continue.
                </li>
                <li>
                  Wait 1–2 minutes after enabling the API, then click <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Sync Gmail</span> or <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Reconnect Gmail</span>.
                </li>
              </ol>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Analyzed emails" value={state.emails.length} sub="Saved in database" />
        <StatTile
          label="Important emails"
          value={totalImportantCount}
          sub="With AI explanation"
          accent="var(--dtd-primary, #2563EB)"
        />
        <StatTile
          label="High priority"
          value={highPriorityCount}
          sub="Urgent & deadlines"
          accent="#DC2626"
        />
        <StatTile
          label="Spam quarantined"
          value={spamCount}
          sub="Isolated from inbox"
        />
      </div>

      {/* Add / Paste Full Mail Form */}
      {showAddMail ? (
        <Card>
          <SectionTitle
            title="Analyze email content"
            icon={<Sparkles className="h-4 w-4" />}
            right={
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAddMode('single')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    addMode === 'single'
                      ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8]'
                  }`}
                >
                  Single email
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('bulk')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    addMode === 'bulk'
                      ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8]'
                  }`}
                >
                  Bulk paste
                </button>
              </div>
            }
          />
          <form onSubmit={(e) => void handleClassifyNew(e)} className="space-y-3">
            {addMode === 'single' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={sender}
                  onChange={(e) => setSender(e.target.value)}
                  placeholder="Sender (e.g. professor@university.edu)"
                  className="h-10 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
                />
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject line"
                  className="h-10 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
                />
                <textarea
                  rows={5}
                  value={fullBody}
                  onChange={(e) => setFullBody(e.target.value)}
                  placeholder="Paste the complete email body to analyze sender, subject, deadlines, urgency, category, priority, and why it matters..."
                  className="sm:col-span-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
                />
              </div>
            ) : (
              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Paste multiple emails separated by ---\n\nFrom: boss@company.com\nSubject: Project review due Friday\nPlease share feedback on the proposal...\n---\nFrom: billing@bank.com\nSubject: Monthly statement ready\nYour invoice is due next week...`}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
            )}
            <div className="flex justify-end gap-2">
              <Button tone="ghost" size="sm" onClick={() => setShowAddMail(false)}>
                Cancel
              </Button>
              <Button type="submit" tone="primary" size="sm" disabled={submitting || isBusy}>
                {submitting ? 'Classifying…' : addMode === 'bulk' ? 'Import & classify' : 'Analyze & save'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Search & Filter Controls: Category, Sender, Priority */}
      <Card>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569] dark:text-[#94A3B8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subject, sender, reason, deadline..."
              className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#475569]/70 focus:border-[#2563EB] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            />
          </div>
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | EmailPriorityLevel)}
            className="h-10 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none md:col-span-3 dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
          >
            <option value="all">All priorities</option>
            <option value="High">High priority</option>
            <option value="Medium">Medium priority</option>
            <option value="Low">Low priority</option>
          </select>
          <select
            aria-label="Filter by sender"
            value={senderFilter}
            onChange={(e) => setSenderFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none md:col-span-4 dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9]"
          >
            <option value="all">All senders ({uniqueSenders.length})</option>
            {uniqueSenders.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Chip
            label={`All (${state.emails.length})`}
            selected={categoryFilter === 'all'}
            onClick={() => setCategoryFilter('all')}
          />
          {EMAIL_CATEGORY_DEFS.map((def) => {
            const count = state.emails.filter(
              (m) =>
                normalizeCategoryKey(
                  m.categoryKey ?? activeCategories.find((c) => c.id === m.categoryId)?.stableKey,
                ) === def.stableKey,
            ).length;
            return (
              <Chip
                key={def.stableKey}
                label={`${def.name} (${count})`}
                selected={categoryFilter === def.stableKey}
                onClick={() => setCategoryFilter(def.stableKey)}
              />
            );
          })}
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('all');
                setPriorityFilter('all');
                setSenderFilter('all');
              }}
              className="ml-auto cursor-pointer text-xs font-medium text-[#2563EB] hover:underline dark:text-[#3B82F6]"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </Card>

      {/* Loading Skeleton */}
      {isLoadingEmails || (isSyncingGmail && state.emails.length === 0) ? (
        <Card>
          <div className="space-y-3 animate-pulse">
            <div className="h-4 w-40 rounded bg-[#E2E8F0] dark:bg-[#1E293B]" />
            <div className="h-16 rounded-lg bg-[#F8FAFC] dark:bg-[#090D16]" />
            <div className="h-16 rounded-lg bg-[#F8FAFC] dark:bg-[#090D16]" />
            <div className="h-16 rounded-lg bg-[#F8FAFC] dark:bg-[#090D16]" />
          </div>
        </Card>
      ) : (
        <>
          {/* SECTION 1: IMPORTANT EMAILS (separate showcase per workflow) */}
          <Card variant="cyan">
            <SectionTitle
              title={`Important Emails (${importantEmails.length})`}
              icon={<Star className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />}
              right={
                <span className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Ranked by importance with AI explanation
                </span>
              }
            />
            {importantEmails.length === 0 ? (
              <div className="py-5 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                {state.emails.length === 0
                  ? 'No emails synced yet. Click Sync Gmail or Analyze email to get started.'
                  : hasActiveFilters
                    ? 'No important emails match your current filters.'
                    : 'No urgent or high-importance emails detected right now.'}
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {importantEmails.map((m) => {
                  const catKey = normalizeCategoryKey(m.categoryKey ?? m.categoryId);
                  const priority = priorityFromEmail(m);
                  return (
                    <InteractiveEmailRow
                      key={m.id}
                      email={m}
                      showShortcuts={shortcutEmailId === m.id}
                      onOpen={(el) => openEmailWithMorph(m.id, el)}
                      onShowShortcuts={() => setShortcutEmailId(m.id)}
                      onCloseShortcuts={() => setShortcutEmailId(null)}
                      onToggleRead={() => toggleEmailRead(m.id)}
                      onToggleImportant={() => toggleEmailImportant(m.id)}
                      onMarkSpam={() => {
                        markEmailAsSpam(m.id);
                        showToast('Moved to Spam');
                      }}
                      onMarkAuthentic={() => {
                        markEmailAsAuthentic(m.id);
                        showToast('Marked safe');
                      }}
                      onDelete={() => {
                        void deleteEmail(m.id).then((res) => showToast(res.message));
                      }}
                      className="rounded-lg py-4 px-1 first:pt-0 last:pb-0 transition-colors hover:bg-[#F8FAFC]/80 dark:hover:bg-[#090D16]/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`truncate text-sm ${
                                m.read
                                  ? 'font-medium text-[#475569] dark:text-[#94A3B8]'
                                  : 'font-semibold text-[#0F172A] dark:text-[#F1F5F9]'
                              }`}
                            >
                              {m.subject}
                            </span>
                            <Badge label={`${priority} priority`} tone={priorityTone(priority)} />
                            <span className={`text-xs font-medium ${CATEGORY_ACCENT[catKey]}`}>
                              · {categoryLabelFromKey(catKey)}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                            <span>{m.sender}</span>
                            {m.deadline ? (
                              <span className="font-medium text-[#DC2626] dark:text-[#EF4444]">
                                Due: {m.deadline}
                              </span>
                            ) : null}
                            {m.estimatedDuration ? (
                              <span className="inline-flex items-center gap-1 font-mono-num">
                                <Clock className="h-3 w-3" />
                                {m.estimatedDuration}
                              </span>
                            ) : null}
                          </div>

                          {m.importanceReason ? (
                            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-[#2563EB]/6 px-3 py-1.5 text-xs text-[#0F172A] dark:bg-[#3B82F6]/12 dark:text-[#F1F5F9]">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#3B82F6]" />
                              <span>
                                <strong className="font-semibold">Why important:</strong>{' '}
                                {m.importanceReason}
                              </span>
                            </p>
                          ) : null}

                          {m.urgentSignals && m.urgentSignals.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {m.urgentSignals.slice(0, 3).map((sig, idx) => (
                                <span
                                  key={idx}
                                  className="rounded border border-[#D97706]/30 bg-[#D97706]/8 px-2 py-0.5 text-[11px] font-medium text-[#D97706] dark:border-[#F59E0B]/35 dark:bg-[#F59E0B]/12 dark:text-[#F59E0B]"
                                >
                                  {sig}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="font-mono-num text-sm font-bold text-[#2563EB] dark:text-[#3B82F6]">
                            {m.importanceScore ?? 80}/100
                          </div>
                          <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {new Date(m.receivedAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </InteractiveEmailRow>
                  );
                })}
              </div>
            )}
          </Card>

          {/* SECTION 2: CATEGORY-WISE EMAILS (exact 6 categories) */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Category-wise Emails
            </h2>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {EMAIL_CATEGORY_DEFS.filter(
                (def) => categoryFilter === 'all' || categoryFilter === def.stableKey,
              ).map((def) => {
                const Icon = CATEGORY_ICON[def.stableKey];
                const isSpamCat = def.stableKey === 'spam';
                const items = filteredEmails
                  .filter(
                    (m) =>
                      normalizeCategoryKey(
                        m.categoryKey ??
                          activeCategories.find((c) => c.id === m.categoryId)?.stableKey,
                      ) === def.stableKey,
                  )
                  .sort((a, b) => (b.importanceScore ?? 0) - (a.importanceScore ?? 0));

                return (
                  <Card
                    key={def.stableKey}
                    variant={isSpamCat && items.length > 0 ? 'critical' : 'default'}
                  >
                    <SectionTitle
                      title={`${def.name} (${items.length})`}
                      icon={<Icon className={`h-4 w-4 ${CATEGORY_ACCENT[def.stableKey]}`} />}
                      right={
                        isSpamCat && items.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setConfirmClearSpam(true)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline dark:text-[#EF4444]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Clear spam
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {def.description.split(',')[0]}
                          </span>
                        )
                      }
                    />
                    {items.length === 0 ? (
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                        {hasActiveFilters ? 'No matches in this category.' : 'No emails in this category yet.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {items.map((m) => {
                          const priority = priorityFromEmail(m);
                          return (
                            <InteractiveEmailRow
                              key={m.id}
                              email={m}
                              showShortcuts={shortcutEmailId === m.id}
                              onOpen={(el) => openEmailWithMorph(m.id, el)}
                              onShowShortcuts={() => setShortcutEmailId(m.id)}
                              onCloseShortcuts={() => setShortcutEmailId(null)}
                              onToggleRead={() => toggleEmailRead(m.id)}
                              onToggleImportant={() => toggleEmailImportant(m.id)}
                              onMarkSpam={() => {
                                markEmailAsSpam(m.id);
                                showToast('Moved to Spam');
                              }}
                              onMarkAuthentic={() => {
                                markEmailAsAuthentic(m.id);
                                showToast('Marked safe');
                              }}
                              onDelete={() => {
                                void deleteEmail(m.id).then((res) => showToast(res.message));
                              }}
                              className="rounded-lg py-3 px-1 first:pt-0 last:pb-0 transition-colors hover:bg-[#F8FAFC]/80 dark:hover:bg-[#090D16]/50"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span
                                  className={`text-sm ${
                                    m.read
                                      ? 'text-[#475569] dark:text-[#94A3B8]'
                                      : 'font-semibold text-[#0F172A] dark:text-[#F1F5F9]'
                                  }`}
                                >
                                  {m.subject}
                                </span>
                                <Badge label={priority} tone={priorityTone(priority)} />
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                                <span className="truncate">{m.sender}</span>
                                {m.deadline ? (
                                  <span className="font-medium text-[#D97706] dark:text-[#F59E0B]">
                                    · Due {m.deadline}
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                                {m.importanceReason || m.summary || m.snippet}
                              </p>
                            </InteractiveEmailRow>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Email Detail Modal */}
      {selectedEmail ? (
        <EmailDetailModal
          email={selectedEmail}
          categories={activeCategories}
          isBusy={isBusy}
          gmailConnected={gmailConnected}
          originRect={selectedOriginRect}
          onLoadOriginalHtml={loadOriginalEmailHtml}
          onClose={closeEmailModal}
          onReanalyze={(id) => {
            void analyzeSingleEmail(id).then((res) => showToast(res.message));
          }}
          onToggleRead={toggleEmailRead}
          onToggleImportant={toggleEmailImportant}
          onMarkSpam={(id) => {
            markEmailAsSpam(id);
            showToast('Moved to Spam');
          }}
          onMarkAuthentic={(id) => {
            markEmailAsAuthentic(id);
            showToast('Marked safe — click Re-analyze to re-classify');
          }}
          onDelete={(id) => {
            void deleteEmail(id).then((res) => showToast(res.message));
          }}
        />
      ) : null}

      {/* Custom Confirmation Dialog: Clear Spam */}
      {confirmClearSpam ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setConfirmClearSpam(false)}
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-sm">
            <div onClick={(e) => e.stopPropagation()} className="space-y-4">
              <SectionTitle
                title={`Clear ${spamCount} spam email${spamCount === 1 ? '' : 's'}?`}
                icon={<Trash2 className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" />}
              />
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                This removes all quarantined Spam entries from your Day-to-Dech dashboard database.
                Your original Gmail mailbox will not be modified.
              </p>
              <div className="flex justify-end gap-2">
                <Button tone="ghost" size="sm" onClick={() => setConfirmClearSpam(false)}>
                  Cancel
                </Button>
                <Button
                  tone="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmClearSpam(false);
                    void clearSpamEmails().then((res) =>
                      showToast(`Removed ${res.deleted} spam email(s)`),
                    );
                  }}
                >
                  Clear spam
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Custom Confirmation Dialog: Disconnect Gmail */}
      {confirmDisconnect ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setConfirmDisconnect(false)}
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-sm">
            <div onClick={(e) => e.stopPropagation()} className="space-y-4">
              <SectionTitle
                title="Disconnect mailbox?"
                icon={<Unlink className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />}
              />
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                This disconnects your active Gmail session from Day-to-Dech and locks the email
                vault. You can reconnect anytime.
              </p>
              <div className="flex justify-end gap-2">
                <Button tone="ghost" size="sm" onClick={() => setConfirmDisconnect(false)}>
                  Cancel
                </Button>
                <Button
                  tone="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmDisconnect(false);
                    disconnectMailbox();
                    showToast('Mailbox disconnected');
                  }}
                >
                  Disconnect
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
