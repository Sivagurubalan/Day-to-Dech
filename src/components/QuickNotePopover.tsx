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
          <span className="h-1 w-10 rounded-full bg-[#D4D4D8] dark:bg-[#32323A]" />
        </div>

        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <NotebookPen className="h-4 w-4 text-[#27272A] dark:text-[#E4E4E7]" />
            <h2 className="font-display text-base font-semibold text-[#09090B] dark:text-[#E4E4E7]">
              Quick note
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick note"
            className="dtd-tap flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-lg text-[#52525B] hover:bg-[#E4E4E7] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:bg-[#222228] dark:hover:text-[#E4E4E7]"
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
                    ? 'border-[#09090B] bg-[#09090B] text-white dark:border-white dark:bg-white dark:text-[#09090B]'
                    : 'border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B] hover:bg-[#E4E4E7] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#A1A1AA] dark:hover:bg-[#222228]'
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
          className="w-full resize-none rounded-xl border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#09090B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#09090B]/20 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7] dark:placeholder:text-[#A1A1AA] dark:focus:border-[#FFFFFF] dark:focus:bg-[#0E0E11] dark:focus:ring-[#FFFFFF]/25"
        />

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span className="font-mono-num hidden text-[11px] text-[#52525B] sm:inline dark:text-[#A1A1AA]">
            Ctrl+Enter to save
          </span>
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="dtd-tap min-h-[42px] sm:min-h-0 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#E4E4E7] dark:text-[#A1A1AA] dark:hover:bg-[#222228]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!body.trim()}
              className="dtd-tap inline-flex min-h-[42px] sm:min-h-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#09090B] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-[#09090B] dark:hover:bg-[#E4E4E7]"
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
