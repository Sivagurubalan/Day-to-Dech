import React, {useMemo, useState} from 'react';
import {
  Clock,
  Lightbulb,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Star,
} from 'lucide-react';
import {EmailDetailModal} from '../components/EmailDetailModal';
import {EmailVaultGate} from '../components/EmailVaultGate';
import {Badge, Button, Card, Chip, ScreenHeader, SectionTitle, StatTile} from '../components/ui';
import type {EmailCategoryKey, EmailPriorityLevel} from '../shared';
import {useApp} from '../store/AppContext';
import {
  categoryLabelFromKey,
  EMAIL_CATEGORY_DEFS,
  formatDurationMinutes,
  normalizeCategoryKey,
  priorityFromEmail,
} from '../store/helpers';

type SortMode = 'importance' | 'duration' | 'trust_asc' | 'newest';

export function QueriesScreen() {
  const {
    state,
    isAnalyzingEmails,
    isSyncingGmail,
    navigate,
    lockVault,
    toggleEmailImportant,
    toggleEmailRead,
    analyzeAllEmails,
    analyzeSingleEmail,
    importAndAnalyzeEmails,
    addCustomEmailCheck,
    markEmailAsSpam,
    markEmailAsAuthentic,
    deleteEmail,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'important' | EmailCategoryKey>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | EmailPriorityLevel>('all');
  const [senderFilter, setSenderFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortMode>('importance');
  const [showImport, setShowImport] = useState(false);
  const [importMode, setImportMode] = useState<'single' | 'bulk'>('bulk');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [fullBody, setFullBody] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [busyImport, setBusyImport] = useState(false);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const isBusy = isAnalyzingEmails || isSyncingGmail;

  const activeCategories = useMemo(
    () =>
      EMAIL_CATEGORY_DEFS.map((def) => {
        const found = state.emailCategories.find(
          (c) => !c.mergedIntoId && normalizeCategoryKey(c.stableKey) === def.stableKey,
        );
        return found
          ? {...found, name: def.name, stableKey: def.stableKey}
          : {id: def.id, userId: 'local', name: def.name, stableKey: def.stableKey};
      }),
    [state.emailCategories],
  );

  const uniqueSenders = useMemo(() => {
    const set = new Set<string>();
    for (const e of state.emails) {
      if (e.sender.trim()) set.add(e.sender.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.emails]);

  const selectedEmail = useMemo(
    () => state.emails.find((m) => m.id === selectedEmailId) ?? null,
    [selectedEmailId, state.emails],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = state.emails.filter((m) => {
      const catKey = normalizeCategoryKey(
        m.categoryKey ?? activeCategories.find((c) => c.id === m.categoryId)?.stableKey,
      );
      const priority = priorityFromEmail(m);
      const isSpam = m.verdict === 'fake_spam' || catKey === 'spam';

      if (categoryFilter === 'important' && (!m.isImportant || isSpam)) return false;
      if (categoryFilter !== 'all' && categoryFilter !== 'important' && catKey !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && priority !== priorityFilter) return false;
      if (senderFilter !== 'all' && m.sender.trim() !== senderFilter) return false;
      if (!q) return true;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        m.snippet.toLowerCase().includes(q) ||
        (m.body ?? '').toLowerCase().includes(q) ||
        (m.summary ?? '').toLowerCase().includes(q) ||
        (m.importanceReason ?? '').toLowerCase().includes(q) ||
        (m.deadline ?? '').toLowerCase().includes(q) ||
        (m.urgentSignals ?? []).some((s) => s.toLowerCase().includes(q)) ||
        categoryLabelFromKey(catKey).toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'importance') {
        return (b.importanceScore ?? 0) - (a.importanceScore ?? 0);
      }
      if (sortBy === 'duration') {
        return (a.estimatedMinutes ?? 5) - (b.estimatedMinutes ?? 5);
      }
      if (sortBy === 'trust_asc') {
        return (a.trustScore ?? 90) - (b.trustScore ?? 90);
      }
      return new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime();
    });
  }, [activeCategories, categoryFilter, priorityFilter, query, senderFilter, sortBy, state.emails]);

  const totalEstMinutes = useMemo(
    () =>
      matches
        .filter((m) => m.verdict !== 'fake_spam' && normalizeCategoryKey(m.categoryKey) !== 'spam')
        .reduce((sum, m) => sum + (m.estimatedMinutes ?? 5), 0),
    [matches],
  );

  if (!state.account && state.emails.length === 0) {
    return (
      <div className="space-y-6 dtd-enter">
        <ScreenHeader
          eyebrow="Search & filter"
          title="Queries"
          subtitle="Search analyzed emails across Work, Personal, Education, Finance, Promotions, and Spam by sender or priority."
        />
        <Card className="mx-auto max-w-md text-center">
          <h2 className="text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
            Connect Gmail or analyze an email first
          </h2>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Open Inbox to connect your Gmail account or submit emails to the AI classification engine.
          </p>
          <Button tone="primary" className="mt-4" onClick={() => navigate('AI Inbox')}>
            Go to Inbox
          </Button>
        </Card>
      </div>
    );
  }

  if (state.emailVault.locked) {
    return (
      <div className="space-y-6 dtd-enter">
        <ScreenHeader
          eyebrow="Protected mail"
          title="Queries"
          subtitle="Protected behind your vault PIN."
        />
        <EmailVaultGate title="Unlock queries" subtitle="Enter your vault PIN to search and filter emails." />
      </div>
    );
  }

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importMode === 'bulk') {
      if (!bulkText.trim()) return;
      setBusyImport(true);
      const res = await importAndAnalyzeEmails(bulkText);
      setBusyImport(false);
      if (res.ok) {
        setBulkText('');
        setShowImport(false);
      }
      showToast(res.message);
    } else {
      if (!subject.trim() && !fullBody.trim()) return;
      setBusyImport(true);
      const res = await addCustomEmailCheck(sender, subject, fullBody);
      setBusyImport(false);
      if (!res.ok || !res.email) {
        showToast(res.error || 'Could not analyze email.');
        return;
      }
      setSender('');
      setSubject('');
      setFullBody('');
      setShowImport(false);
      showToast(
        `Analyzed: ${categoryLabelFromKey(res.email.categoryKey)} · ${priorityFromEmail(res.email)} priority.`,
      );
    }
  };

  const priorityTone = (p: EmailPriorityLevel): 'critical' | 'amber' | 'neutral' =>
    p === 'High' ? 'critical' : p === 'Medium' ? 'amber' : 'neutral';

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow="Search & filter"
        title="Email Queries"
        subtitle="Filter analyzed emails by category, sender, or priority (High, Medium, Low) and see why each matters."
        right={
          <>
            <Button
              tone="primary"
              size="sm"
              disabled={isBusy}
              onClick={async () => {
                const res = await analyzeAllEmails();
                showToast(res.message);
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzingEmails ? 'animate-spin' : ''}`} />
              {isAnalyzingEmails ? 'Classifying…' : 'Re-classify all'}
            </Button>
            <Button tone="secondary" size="sm" onClick={() => setShowImport((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              Paste email
            </Button>
            <Button tone="ghost" size="sm" onClick={lockVault}>
              <Lock className="h-3.5 w-3.5" />
              Lock
            </Button>
          </>
        }
      />

      {showImport ? (
        <Card>
          <SectionTitle
            title="Paste emails to analyze & save"
            right={
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setImportMode('bulk')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    importMode === 'bulk'
                      ? 'bg-[#09090B]/10 text-[#09090B] dark:bg-white/15 dark:text-white'
                      : 'text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Batch (multiple)
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('single')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    importMode === 'single'
                      ? 'bg-[#09090B]/10 text-[#09090B] dark:bg-white/15 dark:text-white'
                      : 'text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Single email
                </button>
              </div>
            }
          />
          <form onSubmit={(e) => void handleAnalyzeSubmit(e)} className="space-y-3">
            {importMode === 'bulk' ? (
              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Paste one or more emails separated by ---\n\nFrom: boss@company.com\nSubject: Approval Needed Tomorrow\nPlease review the attached forecast by 4 PM tomorrow...\n---\nFrom: admissions@university.edu\nSubject: Exam Schedule Released\nYour semester exam dates are posted...`}
                className="w-full rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 font-mono text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={sender}
                  onChange={(e) => setSender(e.target.value)}
                  placeholder="Sender email"
                  className="h-10 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 text-sm text-[#09090B] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
                />
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="h-10 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 text-sm text-[#09090B] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
                />
                <textarea
                  rows={5}
                  value={fullBody}
                  onChange={(e) => setFullBody(e.target.value)}
                  placeholder="Complete email body text..."
                  className="sm:col-span-2 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 text-sm text-[#09090B] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button tone="ghost" size="sm" onClick={() => setShowImport(false)}>
                Cancel
              </Button>
              <Button type="submit" tone="primary" size="sm" disabled={busyImport || isBusy}>
                {busyImport ? 'Analyzing…' : 'Analyze now'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Search, Priority, Sender, Sort & Category Controls */}
      <Card>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="relative lg:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B] dark:text-[#A1A1AA]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search subject, sender, reason, deadline, content..."
              className="h-11 w-full rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] pl-10 pr-4 text-sm text-[#09090B] placeholder:text-[#52525B]/70 focus:border-[#09090B] focus:outline-none dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
            />
          </div>
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | EmailPriorityLevel)}
            className="h-11 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 text-sm text-[#09090B] focus:border-[#09090B] focus:outline-none lg:col-span-2 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
          >
            <option value="all">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            aria-label="Filter by sender"
            value={senderFilter}
            onChange={(e) => setSenderFilter(e.target.value)}
            className="h-11 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 text-sm text-[#09090B] focus:border-[#09090B] focus:outline-none lg:col-span-3 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
          >
            <option value="all">All senders</option>
            {uniqueSenders.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort emails"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="h-11 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 text-sm font-medium text-[#09090B] focus:border-[#09090B] focus:outline-none lg:col-span-2 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
          >
            <option value="importance">Sort: Priority</option>
            <option value="newest">Sort: Newest</option>
            <option value="duration">Sort: Quickest</option>
            <option value="trust_asc">Sort: Lowest trust</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Chip label="All" selected={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')} />
          <Chip
            label="Important"
            selected={categoryFilter === 'important'}
            onClick={() => setCategoryFilter('important')}
          />
          {EMAIL_CATEGORY_DEFS.map((def) => (
            <Chip
              key={def.stableKey}
              label={def.name}
              selected={categoryFilter === def.stableKey}
              onClick={() => setCategoryFilter(def.stableKey)}
            />
          ))}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatTile label="Matches" value={matches.length} />
          <StatTile
            label="Important"
            value={matches.filter((m) => m.isImportant && m.verdict !== 'fake_spam').length}
          />
          <StatTile
            label="High priority"
            value={matches.filter((m) => priorityFromEmail(m) === 'High' && m.verdict !== 'fake_spam').length}
          />
          <StatTile
            label="Est. time"
            value={totalEstMinutes > 0 ? formatDurationMinutes(totalEstMinutes) : '0 min'}
            sub="Excludes spam"
          />
        </div>
      </Card>

      {/* Results List */}
      <Card>
        <SectionTitle
          title={`Results (${matches.length})`}
          right={
            <span className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              Click any row for full email & AI explanation
            </span>
          }
        />
        {matches.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
            No matching emails.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#222228]">
            {matches.map((m) => {
              const catKey = normalizeCategoryKey(m.categoryKey ?? m.categoryId);
              const isSpam = m.verdict === 'fake_spam' || catKey === 'spam';
              const priority = priorityFromEmail(m);
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedEmailId(m.id)}
                  className="cursor-pointer py-3.5 first:pt-0 last:pb-0 hover:opacity-85"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm ${
                            m.read
                              ? 'text-[#52525B] dark:text-[#A1A1AA]'
                              : 'font-semibold text-[#09090B] dark:text-[#E4E4E7]'
                          }`}
                        >
                          {m.subject}
                        </span>
                        <Badge
                          label={isSpam ? 'Spam' : `${priority} priority`}
                          tone={isSpam ? 'critical' : priorityTone(priority)}
                        />
                        <span className="text-xs font-medium text-[#09090B] dark:text-white">
                          · {categoryLabelFromKey(catKey)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        <span>{m.sender}</span>
                        <span className="font-mono-num">· Score {m.importanceScore ?? 40}/100</span>
                        <span className="inline-flex items-center gap-1 font-mono-num">
                          · <Clock className="h-3 w-3" /> {m.estimatedDuration ?? '5 min'}
                        </span>
                        {m.deadline ? (
                          <span className="font-medium text-[#DC2626] dark:text-[#EF4444]">
                            · Due: {m.deadline}
                          </span>
                        ) : null}
                      </div>

                      {m.importanceReason ? (
                        <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#09090B] dark:text-[#E4E4E7]">
                          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#27272A] dark:text-[#E4E4E7]" />
                          <span>{m.importanceReason}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                          {m.summary || m.snippet}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isSpam ? (
                        <ShieldAlert className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" />
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleEmailImportant(m.id);
                          }}
                          aria-label="Toggle important"
                          className="cursor-pointer rounded p-1 hover:bg-[#F4F4F5] dark:hover:bg-[#222228]"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              m.isImportant
                                ? 'fill-[#D97706] text-[#D97706] dark:fill-[#F59E0B] dark:text-[#F59E0B]'
                                : 'text-[#52525B] dark:text-[#A1A1AA]'
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {selectedEmail ? (
        <EmailDetailModal
          email={selectedEmail}
          categories={activeCategories}
          isBusy={isBusy}
          onClose={() => setSelectedEmailId(null)}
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
    </div>
  );
}
