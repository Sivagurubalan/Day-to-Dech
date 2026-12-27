import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, NotebookPen, X} from 'lucide-react';
import {CATEGORY_META, TASK_CATEGORIES, type TaskCategory} from '../shared';
import {useApp} from '../store/AppContext';
import {getMorphOrigin, useSheetDrag} from './MotionPrimitives';

export function QuickNotePopover({
  open,
  originRect = null,
  onClose,
}: {
  open: boolean;
  originRect?: DOMRect | null;
  onClose: () => void;
}) {
  const {addNote, showToast} = useApp();
  const [category, setCategory] = useState<TaskCategory>('work');
  const [body, setBody] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const morphOrigin = useMemo(() => getMorphOrigin(originRect), [originRect]);
  const sheetDrag = useSheetDrag(onClose);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => textareaRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    addNote(category, trimmed);
    setBody('');
    showToast('Quick note saved to Rituals & Notes');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-2 sm:items-center sm:px-4 glass-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick note scratchpad"
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        {...sheetDrag.handlers}
        style={{
          transformOrigin: morphOrigin,
          transform: sheetDrag.transform,
          transition: sheetDrag.transition,
        }}
        className="dtd-morph-expand w-full max-w-md rounded-2xl p-5 glass-modal-panel"
      >
        <div className="mb-2 flex justify-center sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
        </div>

        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <NotebookPen className="h-4 w-4 text-[#0D9488] dark:text-[#14B8A6]" />
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Quick note
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick note"
            className="dtd-tap flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex flex-wrap gap-1.5">
          {TASK_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`dtd-tap min-h-[36px] sm:min-h-0 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#2563EB] bg-[#2563EB] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]'
                }`}
              >
                {CATEGORY_META[cat].label.split(' ')[0]}
              </button>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              handleSave(e);
            }
          }}
          placeholder="Capture a quick thought, task, or reminder…"
          className="w-full resize-none rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9] dark:placeholder:text-[#94A3B8] dark:focus:border-[#3B82F6] dark:focus:bg-[#121826] dark:focus:ring-[#3B82F6]/25"
        />

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span className="font-mono-num hidden text-[11px] text-[#475569] sm:inline dark:text-[#94A3B8]">
            Ctrl+Enter to save
          </span>
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="dtd-tap min-h-[42px] sm:min-h-0 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!body.trim()}
              className="dtd-tap inline-flex min-h-[42px] sm:min-h-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            >
              <Check className="h-3.5 w-3.5" />
              Save note
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
