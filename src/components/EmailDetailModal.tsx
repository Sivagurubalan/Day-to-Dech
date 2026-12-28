import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lightbulb,
  Paperclip,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type {EmailCategory, EmailMessage} from '../shared';
import {categoryLabelFromKey, normalizeCategoryKey, priorityFromEmail} from '../store/helpers';
import {
  BlurIconSwap,
  getMorphOrigin,
  useFocusStage,
  useRubberBand,
  useSwipeBack,
} from './MotionPrimitives';
import {Button} from './ui';

interface EmailDetailModalProps {
  email: EmailMessage;
  categories: EmailCategory[];
  isBusy: boolean;
  gmailConnected?: boolean;
  originRect?: DOMRect | null;
  onLoadOriginalHtml?: (id: string) => Promise<{ok: boolean; message?: string}>;
  onClose: () => void;
  onReanalyze: (id: string) => void;
  onToggleRead: (id: string) => void;
  onToggleImportant: (id: string) => void;
  onMarkSpam: (id: string) => void;
  onMarkAuthentic: (id: string) => void;
  onDelete?: (id: string) => void;
}

const AVATAR_COLORS = [
  '#09090B',
  '#27272A',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#16A34A',
  '#0284C7',
  '#BE185D',
];

function parseSender(raw: string): {name: string; email: string; initial: string; color: string} {
  const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
  const name = (match ? match[1].replace(/^["']|["']$/g, '').trim() : raw.split('@')[0].trim()) || 'Unknown';
  const email = match ? match[2].trim() : raw.trim();
  const initial = (name[0] || email[0] || '?').toUpperCase();
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) | 0;
  }
  const color = AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  return {name, email, initial, color};
}

function formatGmailDate(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function buildSandboxedEmailSrcDoc(rawHtml: string): string {
  // Defense-in-depth client sanitization (server already sanitized before saving)
  const cleanHtml = rawHtml
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  const hasFullDoc = /<html[\s>]/i.test(cleanHtml) || /<body[\s>]/i.test(cleanHtml);
  const cspMeta = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline' https: http:; font-src https: http: data:; media-src https: http:; connect-src 'none'; script-src 'none'; object-src 'none'; frame-src 'none';"><base target="_blank">`;
  const baseStyles = `<style>
    html, body {
      margin: 0;
      padding: 16px 20px;
      background: #ffffff;
      color: #202124;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
      font-size: 14px;
      line-height: 1.55;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    img { max-width: 100%; height: auto; }
    table { max-width: 100% !important; }
    a { color: #1a73e8; }
    pre, code { white-space: pre-wrap; max-width: 100%; }
  </style>`;

  if (hasFullDoc) {
    if (/<head[^>]*>/i.test(cleanHtml)) {
      return cleanHtml.replace(/<head[^>]*>/i, (tag) => `${tag}${cspMeta}${baseStyles}`);
    }
    return `<!doctype html><html><head>${cspMeta}${baseStyles}</head>${cleanHtml}</html>`;
  }

  return `<!doctype html><html><head>${cspMeta}${baseStyles}</head><body>${cleanHtml}</body></html>`;
}

/** Render plain-text email safely while keeping URLs clickable and preserving all characters & emojis. */
function PlainTextWithLinks({text}: {text: string}) {
  const parts = useMemo(() => {
    const urlRegex = /(https?:\/\/[^\s<>"')]+)/g;
    const out: Array<{type: 'text' | 'link'; value: string}> = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = urlRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        out.push({type: 'text', value: text.slice(lastIndex, match.index)});
      }
      out.push({type: 'link', value: match[1]});
      lastIndex = match.index + match[1].length;
    }
    if (lastIndex < text.length) {
      out.push({type: 'text', value: text.slice(lastIndex)});
    }
    return out;
  }, [text]);

  return (
    <div className="whitespace-pre-wrap break-words font-sans text-[14px] leading-[1.6] text-[#202124]">
      {parts.map((part, idx) =>
        part.type === 'link' ? (
          <a
            key={idx}
            href={part.value}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#1a73e8] underline decoration-[#1a73e8]/40 hover:decoration-[#1a73e8]"
          >
            {part.value}
          </a>
        ) : (
          <span key={idx}>{part.value}</span>
        ),
      )}
    </div>
  );
}

export function EmailDetailModal({
  email,
  categories,
  isBusy,
  gmailConnected = false,
  originRect = null,
  onLoadOriginalHtml,
  onClose,
  onReanalyze,
  onToggleRead,
  onToggleImportant,
  onMarkSpam,
  onMarkAuthentic,
  onDelete,
}: EmailDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [loadingHtml, setLoadingHtml] = useState(false);
  const [htmlError, setHtmlError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'original' | 'text'>('original');
  const morphOrigin = useMemo(() => getMorphOrigin(originRect), [originRect]);
  useFocusStage('email-detail', true);
  const swipe = useSwipeBack(onClose);
  const rubber = useRubberBand<HTMLDivElement>();

  const catKey = normalizeCategoryKey(
    email.categoryKey ?? categories.find((c) => c.id === email.categoryId)?.stableKey,
  );
  const categoryName =
    categories.find((c) => normalizeCategoryKey(c.stableKey) === catKey)?.name ??
    categoryLabelFromKey(catKey);
  const priority = priorityFromEmail(email);
  const verdict = email.verdict ?? 'authentic';
  const trustScore = email.trustScore ?? (verdict === 'fake_spam' ? 12 : verdict === 'suspicious' ? 52 : 90);
  const importanceScore = email.importanceScore ?? (email.isImportant ? 80 : 35);
  const fullBody = email.body ?? email.snippet;
  const hasRichHtml = Boolean(email.bodyHtml && email.bodyHtml.trim().length > 0);
  const isSpam = verdict === 'fake_spam' || catKey === 'spam';
  const sender = useMemo(() => parseSender(email.sender), [email.sender]);
  const srcDoc = useMemo(
    () => (hasRichHtml ? buildSandboxedEmailSrcDoc(email.bodyHtml!) : ''),
    [email.bodyHtml, hasRichHtml],
  );

  const verdictColor =
    verdict === 'fake_spam'
      ? 'text-[#DC2626] dark:text-[#EF4444]'
      : verdict === 'suspicious'
        ? 'text-[#D97706] dark:text-[#F59E0B]'
        : 'text-[#16A34A] dark:text-[#22C55E]';

  const verdictLabel =
    verdict === 'fake_spam'
      ? 'Spam / Unsafe'
      : verdict === 'suspicious'
        ? 'Suspicious'
        : 'Authentic';

  const priorityColor =
    priority === 'High'
      ? 'text-[#DC2626] dark:text-[#EF4444]'
      : priority === 'Medium'
        ? 'text-[#D97706] dark:text-[#F59E0B]'
        : 'text-[#52525B] dark:text-[#A1A1AA]';

  const handleLoadHtml = async () => {
    if (!onLoadOriginalHtml) return;
    setLoadingHtml(true);
    setHtmlError(null);
    const res = await onLoadOriginalHtml(email.id);
    setLoadingHtml(false);
    if (!res.ok) {
      setHtmlError(res.message || 'Could not load original email layout.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 transition-colors duration-200"
      style={{backgroundColor: `rgba(0, 0, 0, ${swipe.backdropOpacity})`}}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Email view"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        {...swipe.handlers}
        style={{
          transformOrigin: morphOrigin,
          transform: swipe.transform,
          transition: swipe.transition,
        }}
        className="dtd-morph-expand flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[92vh] sm:max-w-5xl sm:rounded-xl sm:border sm:border-[#E4E4E7] dark:bg-[#0E0E11] dark:sm:border-[#222228]"
      >
        {/* Gmail-style Top Action Toolbar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E4E4E7] bg-[#F4F4F5] px-3 py-2 sm:px-4 dark:border-[#222228] dark:bg-[#09090B]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to inbox"
              title="Back to inbox"
              className="dtd-tap inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#09090B] transition-colors hover:bg-[#E4E4E7]/70 sm:h-9 sm:w-9 dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={() => onToggleRead(email.id)}
              title={email.read ? 'Mark unread' : 'Mark read'}
              className="dtd-tap inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#52525B] transition-colors hover:bg-[#E4E4E7]/70 hover:text-[#09090B] sm:h-9 sm:px-2.5 dark:text-[#A1A1AA] dark:hover:bg-[#222228] dark:hover:text-[#E4E4E7]"
            >
              <BlurIconSwap stateKey={Boolean(email.read)}>
                <CheckCircle2
                  className={`h-4 w-4 ${email.read ? 'text-[#16A34A] dark:text-[#22C55E]' : ''}`}
                />
              </BlurIconSwap>
              <span className="hidden sm:inline">{email.read ? 'Unread' : 'Mark read'}</span>
            </button>

            {isSpam ? (
              <button
                type="button"
                onClick={() => onMarkAuthentic(email.id)}
                title="Not spam"
                className="dtd-tap inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#16A34A] transition-colors hover:bg-[#16A34A]/10 sm:h-9 sm:px-2.5 dark:text-[#22C55E]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden sm:inline">Not spam</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onMarkSpam(email.id)}
                title="Report spam"
                className="dtd-tap inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#52525B] transition-colors hover:bg-[#DC2626]/10 hover:text-[#DC2626] sm:h-9 sm:px-2.5 dark:text-[#A1A1AA] dark:hover:text-[#EF4444]"
              >
                <ShieldAlert className="h-4 w-4" />
                <span className="hidden sm:inline">Spam</span>
              </button>
            )}

            {onDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Delete"
                aria-label="Delete email"
                className="dtd-tap inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-[#DC2626]/10 hover:text-[#DC2626] sm:h-9 sm:w-9 dark:text-[#A1A1AA] dark:hover:text-[#EF4444]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ) : null}

            {!isSpam ? (
              <button
                type="button"
                onClick={() => onToggleImportant(email.id)}
                title={email.isImportant ? 'Remove star' : 'Star as important'}
                aria-label={email.isImportant ? 'Remove star' : 'Star as important'}
                className="dtd-tap inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-[#E4E4E7]/70 sm:h-9 sm:w-9 dark:text-[#A1A1AA] dark:hover:bg-[#222228]"
              >
                <BlurIconSwap stateKey={Boolean(email.isImportant)}>
                  <Star
                    className={`h-4 w-4 ${
                      email.isImportant
                        ? 'fill-[#D97706] text-[#D97706] dark:fill-[#F59E0B] dark:text-[#F59E0B]'
                        : ''
                    }`}
                  />
                </BlurIconSwap>
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            {hasRichHtml ? (
              <div className="hidden items-center rounded-lg border border-[#E4E4E7] bg-white p-0.5 text-[11px] font-medium sm:flex dark:border-[#222228] dark:bg-[#0E0E11]">
                <button
                  type="button"
                  onClick={() => setViewMode('original')}
                  className={`cursor-pointer rounded-md px-2 py-1 ${
                    viewMode === 'original'
                      ? 'bg-[#09090B] text-white dark:bg-white dark:text-[#09090B]'
                      : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('text')}
                  className={`cursor-pointer rounded-md px-2 py-1 ${
                    viewMode === 'text'
                      ? 'bg-[#09090B] text-white dark:bg-white dark:text-[#09090B]'
                      : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Text
                </button>
              </div>
            ) : null}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onReanalyze(email.id)}
              title="Re-analyze with AI"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] disabled:opacity-60 dark:border-[#222228] dark:bg-[#0E0E11] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Re-analyze</span>
            </button>
          </div>
        </div>

        {/* Confirm delete bar */}
        {confirmDelete && onDelete ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#DC2626]/30 bg-[#DC2626]/8 px-5 py-2.5 dark:border-[#EF4444]/35 dark:bg-[#EF4444]/12">
            <span className="text-xs font-medium text-[#09090B] dark:text-[#E4E4E7]">
              Remove this email from your Day-2-Dech dashboard? Your Gmail mailbox will stay untouched.
            </span>
            <div className="flex gap-2">
              <Button tone="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button
                tone="danger"
                size="sm"
                onClick={() => {
                  onDelete(email.id);
                  onClose();
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        ) : null}

        {/* Scrollable Gmail Reading Page */}
        <div
          ref={rubber.ref}
          {...rubber.handlers}
          style={rubber.style}
          className="dtd-rubber-scroll flex flex-1 flex-col overflow-y-auto bg-white dark:bg-[#0E0E11]"
        >
          {/* Subject + Category Label Row */}
          <div className="px-5 pt-5 pb-3 sm:px-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl font-normal tracking-tight text-[#202124] sm:text-[22px] dark:text-[#E4E4E7]">
                {email.subject}
              </h2>
              <span className="rounded bg-[#E4E4E7]/80 px-2 py-0.5 text-[11px] font-medium text-[#09090B] dark:bg-[#222228] dark:text-[#E4E4E7]">
                {categoryName}
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  priority === 'High'
                    ? 'border-[#DC2626]/35 bg-[#DC2626]/8 text-[#DC2626] dark:border-[#EF4444]/40 dark:text-[#EF4444]'
                    : priority === 'Medium'
                      ? 'border-[#D97706]/35 bg-[#D97706]/8 text-[#D97706] dark:border-[#F59E0B]/40 dark:text-[#F59E0B]'
                      : 'border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#A1A1AA]'
                }`}
              >
                {priority}
              </span>
            </div>
          </div>

          {/* Sender Avatar & Metadata Row */}
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                style={{backgroundColor: sender.color}}
                aria-hidden="true"
              >
                {sender.initial}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="truncate text-sm font-semibold text-[#202124] dark:text-[#E4E4E7]">
                    {sender.name}
                  </span>
                  <span className="truncate text-xs text-[#5F6368] dark:text-[#A1A1AA]">
                    &lt;{sender.email}&gt;
                  </span>
                </div>
                <div className="truncate text-xs text-[#5F6368] dark:text-[#A1A1AA]">
                  to {email.toHeader || email.accountEmail || 'me'}
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right text-xs text-[#5F6368] dark:text-[#A1A1AA]">
              {formatGmailDate(email.receivedAt)}
            </div>
          </div>

          {/* Compact Collapsible AI Insights Bar (keeps the real email as hero) */}
          <div className="mx-5 mb-3 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] sm:mx-8 dark:border-[#222228] dark:bg-[#09090B]">
            <button
              type="button"
              onClick={() => setShowAiPanel((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-left text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#09090B] dark:text-white" />
                <span className={`shrink-0 font-semibold ${verdictColor}`}>{verdictLabel}</span>
                <span className="text-[#A1A1AA]">·</span>
                <span className="truncate text-[#52525B] dark:text-[#A1A1AA]">
                  {email.importanceReason || email.summary || `Importance ${importanceScore}/100`}
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#09090B] dark:text-white">
                AI insights
                <BlurIconSwap stateKey={showAiPanel}>
                  {showAiPanel ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </BlurIconSwap>
              </span>
            </button>

            {showAiPanel ? (
              <div className="dtd-mask-reveal space-y-3 border-t border-[#E4E4E7] px-4 py-3 text-xs dark:border-[#222228]">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div>
                    <div className="text-[#52525B] dark:text-[#A1A1AA]">Priority</div>
                    <div className={`font-semibold ${priorityColor}`}>
                      {priority} ({importanceScore}/100)
                    </div>
                  </div>
                  <div>
                    <div className="text-[#52525B] dark:text-[#A1A1AA]">Trust score</div>
                    <div className={`font-mono-num font-semibold ${verdictColor}`}>
                      {trustScore}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-[#52525B] dark:text-[#A1A1AA]">Est. time</div>
                    <div className="font-mono-num font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {email.estimatedDuration ?? '5 min'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#52525B] dark:text-[#A1A1AA]">Deadline</div>
                    <div className="truncate font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                      {email.deadline || 'None noted'}
                    </div>
                  </div>
                </div>

                {email.importanceReason ? (
                  <p className="flex items-start gap-1.5 leading-relaxed text-[#09090B] dark:text-[#E4E4E7]">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#09090B] dark:text-white" />
                    <span>{email.importanceReason}</span>
                  </p>
                ) : null}

                {email.recommendedAction ? (
                  <p className="flex items-start gap-1.5 text-[#27272A] dark:text-[#E4E4E7]">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>Next step:</strong> {email.recommendedAction}
                    </span>
                  </p>
                ) : null}

                {email.urgentSignals && email.urgentSignals.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {email.urgentSignals.map((sig, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-[#D97706]/35 bg-[#D97706]/10 px-2 py-0.5 text-[11px] font-medium text-[#D97706] dark:border-[#F59E0B]/40 dark:text-[#F59E0B]"
                      >
                        {sig}
                      </span>
                    ))}
                  </div>
                ) : null}

                {email.spamSignals && email.spamSignals.length > 0 ? (
                  <div className="flex items-start gap-1.5 text-[#DC2626] dark:text-[#EF4444]">
                    {verdict === 'fake_spam' ? (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{email.spamSignals.join(' · ')}</span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* On-demand full Gmail layout loader for older synced messages */}
          {!hasRichHtml && email.source === 'gmail' && onLoadOriginalHtml ? (
            <div className="mx-5 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2 text-xs text-[#52525B] sm:mx-8 dark:border-[#222228] dark:bg-[#09090B] dark:text-[#A1A1AA]">
              <span>
                {htmlError || 'Showing text preview. Load full Gmail formatting, images, and layout.'}
              </span>
              <Button
                tone="secondary"
                size="sm"
                disabled={loadingHtml || !gmailConnected}
                onClick={() => void handleLoadHtml()}
              >
                {loadingHtml ? 'Loading…' : gmailConnected ? 'Load full email' : 'Reconnect Gmail to load'}
              </Button>
            </div>
          ) : null}

          {/* Spam Warning Strip (only if flagged spam/suspicious) */}
          {verdict === 'fake_spam' ? (
            <div className="mx-5 mb-3 flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#DC2626]/8 px-3.5 py-2 text-xs font-medium text-[#DC2626] sm:mx-8 dark:border-[#EF4444]/40 dark:bg-[#EF4444]/12 dark:text-[#EF4444]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Quarantined as Spam — avoid clicking links or sharing sensitive info.
            </div>
          ) : null}

          {/* Attachments Row */}
          {email.attachments && email.attachments.length > 0 ? (
            <div className="mx-5 mb-3 flex flex-wrap gap-2 sm:mx-8">
              {email.attachments.map((file, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1.5 text-xs font-medium text-[#09090B] dark:border-[#222228] dark:bg-[#09090B] dark:text-[#E4E4E7]"
                >
                  <Paperclip className="h-3.5 w-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
                  {file}
                </span>
              ))}
            </div>
          ) : null}

          {/* Email Message Body — White Gmail paper with full images, styles, tables & Unicode characters */}
          <div className="flex flex-1 flex-col border-t border-[#E4E4E7] bg-white dark:border-[#222228]">
            {hasRichHtml && viewMode === 'original' ? (
              <iframe
                title={`Email content: ${email.subject}`}
                srcDoc={srcDoc}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                className="min-h-[460px] w-full flex-1 border-0 bg-white"
              />
            ) : (
              <div className="px-5 py-5 sm:px-8">
                <PlainTextWithLinks text={fullBody} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
