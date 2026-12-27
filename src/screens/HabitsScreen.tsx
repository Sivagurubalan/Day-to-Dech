import {useState} from 'react';
import {CATEGORY_META, TASK_CATEGORIES, type TaskCategory} from '../shared';
import {Button, Card, CATEGORY_ICONS, Chip, ScreenHeader, SectionTitle} from '../components/ui';
import {useApp} from '../store/AppContext';

export function HabitsScreen() {
  const {state, insights, quickLog, undoHabitLog, addNote, setDraft, showToast} = useApp();
  const [noteCat, setNoteCat] = useState<TaskCategory>('focus');
  const noteBody = state.drafts.habitNoteBody;
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayCount = state.habits.filter((h) => h.at.startsWith(todayIso)).length;

  const handleSaveNote = () => {
    if (!noteBody.trim()) return;
    addNote(noteCat, noteBody);
    setDraft('habitNoteBody', '');
    showToast('Note saved');
  };

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow={`${todayCount} check-ins today · ${insights.streak}-day streak`}
        title="Rituals & Notes"
        subtitle="One-tap habit logs and daily written reflections."
      />

      <Card>
        <SectionTitle title="Log a habit" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {TASK_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat];
            const meta = CATEGORY_META[cat];
            const count = state.habits.filter((h) => h.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  const hid = quickLog(cat);
                  showToast(`Logged ${meta.label}`, () => undoHabitLog(hid));
                }}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-left transition-colors hover:border-[#64748B] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#121826] dark:hover:border-[#3B82F6]/70 dark:hover:bg-[#182235]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
                  <span className="truncate text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {meta.label}
                  </span>
                </span>
                <span className="font-mono-num text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card>
        <SectionTitle title="Write a note" />
        <div className="mb-3 flex flex-wrap gap-1.5">
          {TASK_CATEGORIES.map((c) => (
            <Chip
              key={c}
              label={CATEGORY_META[c].label.split(' ')[0]}
              dotColor={CATEGORY_META[c].color}
              selected={noteCat === c}
              onClick={() => setNoteCat(c)}
            />
          ))}
        </div>
        <textarea
          rows={3}
          value={noteBody}
          onChange={(e) => setDraft('habitNoteBody', e.target.value)}
          placeholder="Write a reflection or daily note..."
          className="w-full resize-none rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
        />
        <div className="mt-3 flex justify-end">
          <Button tone="primary" size="sm" onClick={handleSaveNote} disabled={!noteBody.trim()}>
            Save note
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle title={`Saved notes (${state.notes.length})`} />
          {state.notes.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">No notes saved yet.</p>
          ) : (
            <div className="max-h-[320px] divide-y divide-[#E2E8F0] overflow-y-auto dark:divide-[#1E293B]">
              {state.notes.map((n) => (
                <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="text-xs text-[#475569] dark:text-[#94A3B8]">
                    {CATEGORY_META[n.category].label} ·{' '}
                    <span className="font-mono-num">
                      {new Date(n.at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#0F172A] dark:text-[#F1F5F9]">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle title={`Recent habit logs (${state.habits.length})`} />
          {state.habits.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              Tap any category above to log a check-in.
            </p>
          ) : (
            <div className="max-h-[320px] divide-y divide-[#E2E8F0] overflow-y-auto dark:divide-[#1E293B]">
              {state.habits.slice(0, 12).map((h) => (
                <div key={h.id} className="flex items-center justify-between py-2.5 text-sm first:pt-0 last:pb-0">
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {CATEGORY_META[h.category].label}
                  </span>
                  <span className="font-mono-num text-xs text-[#475569] dark:text-[#94A3B8]">
                    {new Date(h.at).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
