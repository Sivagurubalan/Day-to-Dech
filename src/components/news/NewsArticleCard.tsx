import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatDistanceKm,
  formatRelativeTime,
  getNewsCategoryMeta,
  type SmartNewsArticle,
} from '../../shared';
import {
  BlurIconSwap,
  getMorphOrigin,
  useFocusStage,
  useLongPress,
  useRubberBand,
  useSwipeBack,
} from '../MotionPrimitives';
import {Badge, Button} from '../ui';

interface NewsArticleCardProps {
  article: SmartNewsArticle;
  compact?: boolean;
  onToggleSave: (article: SmartNewsArticle) => void;
  onOpen: (article: SmartNewsArticle, originEl?: HTMLElement | null) => void;
  onAnalyze?: (article: SmartNewsArticle) => void;
}

export function LocationStatusChip({article}: {article: SmartNewsArticle}) {
  if (article.locationStatus === 'event_verified' && article.eventLocationLabel) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] dark:text-[#14B8A6]">
        <MapPin className="h-3 w-3 shrink-0" />
        <span>
          {article.eventLocationLabel}
          {typeof article.distanceKm === 'number' ? ` · ${formatDistanceKm(article.distanceKm)}` : ''}
        </span>
      </span>
    );
  }
  if (article.locationStatus === 'publisher_only') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]"
        title={article.publisherLocationLabel || 'Event location not established; showing publisher metadata only.'}
      >
        <MapPin className="h-3 w-3 shrink-0 opacity-60" />
        <span>Event location unverified</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
      <MapPin className="h-3 w-3 shrink-0 opacity-50" />
      <span>Location not established</span>
    </span>
  );
}

export function VerificationBadge({status}: {status: SmartNewsArticle['verificationStatus']}) {
  if (status === 'confirmed_reporting') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E]">
        <CheckCircle2 className="h-3 w-3" />
        Multi-source reporting
      </span>
    );
  }
  if (status === 'needs_verification') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#DC2626] dark:text-[#EF4444]">
        <AlertTriangle className="h-3 w-3" />
        Needs verification
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D97706] dark:text-[#F59E0B]">
      <Clock className="h-3 w-3" />
      Developing info
    </span>
  );
}

export function NewsArticleCard({
  article,
  compact = false,
  onToggleSave,
  onOpen,
  onAnalyze,
}: NewsArticleCardProps) {
  const cat = getNewsCategoryMeta(article.categoryKey);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const {handlers, consumeIfLongPressed} = useLongPress(() => {
    setShowShortcuts(true);
  });

  return (
    <article
      {...handlers}
      onContextMenu={(e) => {
        e.preventDefault();
        setShowShortcuts(true);
      }}
      onClick={(e) => {
        if (consumeIfLongPressed(e)) return;
        if ((e.target as HTMLElement | null)?.closest('button, a')) return;
        onOpen(article, e.currentTarget);
      }}
      className="dtd-press-card group relative flex h-full cursor-pointer flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 transition-all hover:border-[#2563EB]/45 hover:shadow-sm dark:border-[#1E293B] dark:bg-[#121826] dark:hover:border-[#3B82F6]/50"
    >
      {showShortcuts ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="dtd-grow-menu-top absolute top-2 right-2 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl dark:border-[#1E293B] dark:bg-[#121826]"
        >
          <button
            type="button"
            onClick={() => {
              onToggleSave(article);
              setShowShortcuts(false);
            }}
            className="dtd-tap cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] dark:text-[#3B82F6] dark:hover:bg-[#3B82F6]/15"
          >
            {article.saved ? 'Unsave' : 'Save'}
          </button>
          {onAnalyze ? (
            <button
              type="button"
              onClick={() => {
                onAnalyze(article);
                setShowShortcuts(false);
              }}
              className="dtd-tap cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0D9488] hover:bg-[#F0FDFA] dark:text-[#14B8A6] dark:hover:bg-[#14B8A6]/15"
            >
              AI analyze
            </button>
          ) : null}
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setShowShortcuts(false)}
            className="dtd-tap rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            Open
          </a>
          <button
            type="button"
            aria-label="Close shortcuts"
            onClick={() => setShowShortcuts(false)}
            className="dtd-tap inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <span className="h-2 w-2 rounded-full" style={{backgroundColor: cat.color}} />
              {cat.shortLabel}
            </span>
            {article.newsStage === 'breaking' ? (
              <Badge label="Breaking" tone="critical" />
            ) : article.newsStage === 'developing' ? (
              <Badge label="Developing" tone="amber" />
            ) : null}
            {article.isOutdated ? <Badge label="Outdated" tone="neutral" /> : null}
          </div>
          <span className="font-mono-num text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {article.importanceScore}/100
          </span>
        </div>

        <h3
          className={`mt-2 font-display font-bold leading-snug text-[#0F172A] group-hover:text-[#2563EB] dark:text-[#F1F5F9] dark:group-hover:text-[#3B82F6] ${
            compact ? 'text-sm line-clamp-2' : 'text-[15px] line-clamp-3'
          }`}
        >
          {article.title}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          {article.summary || article.rawSnippet}
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <LocationStatusChip article={article} />
          <VerificationBadge status={article.verificationStatus} />
        </div>

        {article.recommendationReasons.length > 0 && !compact ? (
          <div className="mt-2 text-[11px] font-medium text-[#2563EB] dark:text-[#3B82F6]">
            Why recommended: {article.recommendationReasons.join(' · ')}
          </div>
        ) : null}
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-[11px] text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
        <div className="min-w-0 truncate">
          <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {article.sourceName}
          </span>
          <span> · {formatRelativeTime(article.publishedAt)}</span>
          {article.duplicateCount > 1 ? (
            <span className="ml-1.5 inline-flex items-center gap-0.5 text-[#0D9488] dark:text-[#14B8A6]">
              <Layers className="h-3 w-3" />+{article.duplicateCount - 1}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(article);
            }}
            aria-label={article.saved ? 'Unsave article' : 'Save article'}
            className="dtd-tap inline-flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#2563EB] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#3B82F6]"
          >
            <BlurIconSwap stateKey={Boolean(article.saved)}>
              <Bookmark
                className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${
                  article.saved ? 'fill-current text-[#2563EB] dark:text-[#3B82F6]' : ''
                }`}
              />
            </BlurIconSwap>
          </button>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Open original article from ${article.sourceName}`}
            className="dtd-tap inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg font-medium text-[#2563EB] hover:bg-[#EFF6FF] dark:text-[#3B82F6] dark:hover:bg-[#3B82F6]/15"
          >
            <ExternalLink className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
          </a>
        </div>
      </div>
    </article>
  );
}

interface NewsDetailModalProps {
  article: SmartNewsArticle | null;
  analyzing: boolean;
  originRect?: DOMRect | null;
  onClose: () => void;
  onToggleSave: (article: SmartNewsArticle) => void;
  onAnalyzeWithAi: (article: SmartNewsArticle) => void;
}

export function NewsDetailModal({
  article,
  analyzing,
  originRect = null,
  onClose,
  onToggleSave,
  onAnalyzeWithAi,
}: NewsDetailModalProps) {
  useFocusStage('news-detail', Boolean(article));
  const swipe = useSwipeBack(onClose);
  const rubber = useRubberBand<HTMLDivElement>();
  const morphOrigin = useMemo(() => getMorphOrigin(originRect), [originRect]);

  if (!article) return null;
  const cat = getNewsCategoryMeta(article.categoryKey);
  const pubDateFormatted = new Date(article.publishedAt).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 backdrop-blur-xs transition-colors duration-200 sm:p-4"
      style={{backgroundColor: `rgba(0, 0, 0, ${swipe.backdropOpacity})`}}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Article reader"
    >
      <div
        ref={rubber.ref}
        onClick={(e) => e.stopPropagation()}
        {...swipe.handlers}
        onTouchStart={(e) => {
          swipe.handlers.onTouchStart(e);
          rubber.handlers.onTouchStart(e);
        }}
        onTouchMove={(e) => {
          swipe.handlers.onTouchMove(e);
          rubber.handlers.onTouchMove(e);
        }}
        onTouchEnd={() => {
          swipe.handlers.onTouchEnd();
          rubber.handlers.onTouchEnd();
        }}
        onTouchCancel={() => {
          swipe.handlers.onTouchCancel();
          rubber.handlers.onTouchCancel();
        }}
        style={{
          transformOrigin: morphOrigin,
          transform: swipe.transform || rubber.style.transform,
          transition: swipe.dragging ? 'none' : swipe.transform ? swipe.transition : rubber.style.transition,
        }}
        className="dtd-morph-expand dtd-rubber-scroll max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-2xl sm:p-6 dark:border-[#1E293B] dark:bg-[#121826]"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: cat.color}} />
              {cat.label}
            </span>
            {article.newsStage === 'breaking' ? <Badge label="Breaking" tone="critical" /> : null}
            {article.newsStage === 'developing' ? <Badge label="Developing" tone="amber" /> : null}
            {article.isOutdated ? <Badge label="Outdated" tone="neutral" /> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close news detail"
            className="dtd-tap flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] sm:h-8 sm:w-8 dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 className="mt-3 font-display text-xl font-bold leading-snug text-[#0F172A] dark:text-[#F1F5F9]">
          {article.title}
        </h2>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] dark:text-[#94A3B8]">
          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {article.sourceName}
          </span>
          <span>Published {pubDateFormatted}</span>
          <span className="font-mono-num">
            Source reliability {article.sourceReliability}/100
          </span>
          <span className="font-mono-num">Importance {article.importanceScore}/100</span>
        </div>

        <div className="dtd-mask-reveal mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#090D16]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#3B82F6]" />
              {article.aiAnalyzed ? 'AI Intelligence Summary' : 'Article Summary'}
            </span>
            <VerificationBadge status={article.verificationStatus} />
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#0F172A] dark:text-[#F1F5F9]">
            {article.summary || article.rawSnippet}
          </p>
          {article.claimNotes ? (
            <div className="mt-3 rounded-lg border border-[#D97706]/30 bg-[#FEF3C7]/45 px-3 py-2 text-xs text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/10 dark:text-[#FCD34D]">
              <strong>Verification note:</strong> {article.claimNotes}
            </div>
          ) : null}
          <p className="mt-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
            Summaries do not verify factual claims on their own. Open the original publisher article to inspect full reporting.
          </p>
        </div>

        <dl className="mt-4 divide-y divide-[#E2E8F0] text-xs dark:divide-[#1E293B]">
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-[#475569] dark:text-[#94A3B8]">Event location</dt>
            <dd className="text-right font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {article.locationStatus === 'event_verified' && article.eventLocationLabel
                ? `${article.eventLocationLabel}${typeof article.distanceKm === 'number' ? ` (${formatDistanceKm(article.distanceKm)})` : ''}`
                : 'Not established from article text'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-[#475569] dark:text-[#94A3B8]">Publisher location</dt>
            <dd className="text-right font-medium text-[#475569] dark:text-[#94A3B8]">
              {article.publisherLocationLabel || 'Not specified'}
            </dd>
          </div>
          {article.entities.length > 0 ? (
            <div className="flex justify-between gap-4 py-2">
              <dt className="shrink-0 text-[#475569] dark:text-[#94A3B8]">Key entities</dt>
              <dd className="text-right font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                {article.entities.join(', ')}
              </dd>
            </div>
          ) : null}
        </dl>

        {article.relatedSources.length > 1 ? (
          <div className="mt-4 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
            <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Additional coverage ({article.relatedSources.length} sources)
            </p>
            <div className="mt-2 space-y-1.5">
              {article.relatedSources.map((rs, idx) => (
                <a
                  key={`${rs.url}-${idx}`}
                  href={rs.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dtd-tap flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:hover:bg-[#182235]"
                >
                  <span className="truncate text-[#0F172A] dark:text-[#F1F5F9]">{rs.source}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-[#2563EB] dark:text-[#3B82F6]" />
                </a>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
          <div className="flex flex-wrap gap-2">
            <Button tone="secondary" size="sm" onClick={() => onToggleSave(article)}>
              <BlurIconSwap stateKey={Boolean(article.saved)}>
                <Bookmark className={`h-3.5 w-3.5 ${article.saved ? 'fill-current' : ''}`} />
              </BlurIconSwap>
              {article.saved ? 'Saved' : 'Save article'}
            </Button>
            <Button
              tone="secondary"
              size="sm"
              disabled={analyzing}
              onClick={() => onAnalyzeWithAi(article)}
            >
              <Sparkles className={`h-3.5 w-3.5 ${analyzing ? 'animate-pulse' : ''}`} />
              {analyzing ? 'Analyzing…' : article.aiAnalyzed ? 'Re-analyze with AI' : 'Analyze with AI'}
            </Button>
          </div>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="dtd-tap inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] sm:h-9 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          >
            Read original article
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
