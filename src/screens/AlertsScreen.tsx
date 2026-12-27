import React, {useMemo, useState} from 'react';
import {AlertTriangle, CheckCheck, Play, Plus} from 'lucide-react';
import {
  CATEGORY_META,
  PRIORITY_META,
  TASK_CATEGORIES,
  type PriorityTier,
  type TaskCategory,
} from '../shared';
import {Badge, Button, Card, Chip, ScreenHeader, SectionTitle} from '../components/ui';
import {useApp} from '../store/AppContext';
import {isCurrentlyQuietHours} from '../store/helpers';

export function AlertsScreen() {
  const {
    state,
    showToast,
    resolveAlert,
    reopenAlert,
    escalateAlert,
    addReminder,
    toggleReminder,
    fireReminderNow,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [filter, setFilter] = useState<'all' | PriorityTier>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remCat, setRemCat] = useState<TaskCategory>('health');
  const [remTier, setRemTier] = useState<PriorityTier>('important');
  const [remTime, setRemTime] = useState('09:00');
  const [skipId, setSkipId] = useState<string | null>(null);
  const [skipReason, setSkipReason] = useState('');

  const pendingEvents = useMemo(() => state.events.filter((e) => !e.choice), [state.events]);
  const filteredPending = useMemo(
    () => (filter === 'all' ? pendingEvents : pendingEvents.filter((e) => e.tier === filter)),
    [filter, pendingEvents],
  );
  const inQuiet = isCurrentlyQuietHours(state.quietHours);
  const unreadNotifs = state.notifications.filter((n) => !n.readAt).length;

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    addReminder({
      title: remTitle.trim(),
      category: remCat,
      tier: remTier,
      scheduleType: 'fixed',
      time: remTime || '09:00',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      enabled: true,
    });
    showToast(`Added reminder "${remTitle.trim()}"`);
    setRemTitle('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow={inQuiet ? `Quiet hours active (${state.quietHours.start}–${state.quietHours.end})` : 'Alerts active'}
        title="Alerts & Reminders"
        subtitle="Manage due reminders, escalation stages, and notifications."
        right={
          <Button tone="primary" size="sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="h-4 w-4" />
            New reminder
          </Button>
        }
      />

      {showAdd ? (
        <Card>
          <SectionTitle title="Schedule reminder" />
          <form onSubmit={handleCreateReminder} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Reminder title"
                className="sm:col-span-2 h-10 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className="font-mono-num h-10 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TASK_CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={CATEGORY_META[c].label.split(' ')[0]}
                  dotColor={CATEGORY_META[c].color}
                  selected={remCat === c}
                  onClick={() => setRemCat(c)}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1.5">
                {(['critical', 'important', 'routine'] as PriorityTier[]).map((t) => (
                  <Chip
                    key={t}
                    label={PRIORITY_META[t].label}
                    selected={remTier === t}
                    onClick={() => setRemTier(t)}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <Button tone="ghost" size="sm" onClick={() => setShowAdd(false)}>
                  Cancel
                </Button>
                <Button type="submit" tone="primary" size="sm">
                  Save
                </Button>
              </div>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <SectionTitle
          title={`Due now (${pendingEvents.length})`}
          right={
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'critical', 'important', 'routine'] as const).map((f) => (
                <Chip
                  key={f}
                  label={f === 'all' ? 'All' : PRIORITY_META[f].label}
                  selected={filter === f}
                  onClick={() => setFilter(f)}
                />
              ))}
            </div>
          }
        />

        {filteredPending.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
            No pending alerts. Use Trigger on a scheduled reminder below to test escalation.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {filteredPending.map((evt) => (
              <div key={evt.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {evt.title}
                    </div>
                    <div className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                      {CATEGORY_META[evt.category].label} · {PRIORITY_META[evt.tier].escalationPolicy}
                    </div>
                  </div>
                  <Badge
                    label={
                      (evt.escalationLevel ?? 0) === 0
                        ? PRIORITY_META[evt.tier].label
                        : `Stage ${evt.escalationLevel}`
                    }
                    tone={
                      (evt.escalationLevel ?? 0) >= 2 || evt.tier === 'critical'
                        ? 'critical'
                        : evt.tier === 'important'
                          ? 'amber'
                          : 'neutral'
                    }
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    tone="primary"
                    size="sm"
                    onClick={() => {
                      resolveAlert(evt.id, 'done');
                      showToast(`Completed "${evt.title}"`, () => reopenAlert(evt.id));
                    }}
                  >
                    Done
                  </Button>
                  <Button
                    tone="secondary"
                    size="sm"
                    onClick={() => {
                      resolveAlert(evt.id, 'snooze');
                      showToast(`Snoozed "${evt.title}"`, () => reopenAlert(evt.id));
                    }}
                  >
                    Snooze 15m
                  </Button>
                  <Button
                    tone="ghost"
                    size="sm"
                    onClick={() => {
                      setSkipId(evt.id);
                      setSkipReason('');
                    }}
                  >
                    Skip
                  </Button>
                  {(evt.escalationLevel ?? 0) < 2 ? (
                    <Button
                      tone="danger"
                      size="sm"
                      onClick={() => {
                        escalateAlert(evt.id);
                        showToast('Escalated reminder stage');
                      }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Escalate
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle title={`Scheduled reminders (${state.reminders.length})`} />
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {state.reminders.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {r.title}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                    {r.time || '09:00'} · {PRIORITY_META[r.tier].label} · {CATEGORY_META[r.category].label}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    tone="secondary"
                    size="sm"
                    onClick={() => {
                      fireReminderNow(r.id);
                      showToast(`Triggered "${r.title}"`);
                    }}
                  >
                    <Play className="h-3 w-3" />
                    Trigger
                  </Button>
                  <button
                    type="button"
                    onClick={() => toggleReminder(r.id)}
                    className={`cursor-pointer text-xs font-semibold ${
                      r.enabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#64748B]'
                    }`}
                  >
                    {r.enabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionTitle
            title={`Notifications (${unreadNotifs} unread)`}
            right={
              unreadNotifs > 0 ? (
                <Button tone="ghost" size="sm" onClick={markAllNotificationsRead}>
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </Button>
              ) : null
            }
          />
          <div className="max-h-[340px] divide-y divide-[#E2E8F0] overflow-y-auto dark:divide-[#1E293B]">
            {state.notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => markNotificationRead(n.id)}
                className={`cursor-pointer py-3 first:pt-0 last:pb-0 ${n.readAt ? 'opacity-65' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {n.title}
                  </span>
                  <span className="text-xs text-[#475569] capitalize shrink-0">{n.category}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">{n.body}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {skipId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSkipId(null)}
        >
          <Card className="w-full max-w-sm">
            <div onClick={(e) => e.stopPropagation()} className="space-y-3">
              <SectionTitle title="Skip reminder" />
              <input
                type="text"
                autoFocus
                value={skipReason}
                onChange={(e) => setSkipReason(e.target.value)}
                placeholder="Optional reason"
                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
              />
              <div className="flex justify-end gap-2">
                <Button tone="ghost" size="sm" onClick={() => setSkipId(null)}>
                  Cancel
                </Button>
                <Button
                  tone="danger"
                  size="sm"
                  onClick={() => {
                    const id = skipId;
                    resolveAlert(id, 'skip', skipReason || 'Skipped by user');
                    setSkipId(null);
                    showToast('Alert skipped', () => reopenAlert(id));
                  }}
                >
                  Skip
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
