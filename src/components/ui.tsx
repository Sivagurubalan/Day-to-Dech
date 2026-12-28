import React, {useEffect, useRef} from 'react';
import {
  BookOpen,
  Briefcase,
  FileText,
  HeartPulse,
  Home,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import type {TaskCategory} from '../shared';
import {useApp} from '../store/AppContext';
import {useScrollChrome} from './MotionPrimitives';

export const CATEGORY_ICONS: Record<TaskCategory, React.ComponentType<{className?: string}>> = {
  health: HeartPulse,
  work: Briefcase,
  focus: BookOpen,
  chores: Home,
  admin: FileText,
  social: Users,
};

export const BRAND_LOGO_URL = '/assets/aistudio/day-to-dech-high-resolution-logo_f392066e.png';
export const BRAND_LOGO_DARK = BRAND_LOGO_URL;
export const BRAND_LOGO_LIGHT = BRAND_LOGO_URL;

/**
 * Renders the user-supplied Day-To-Dech high-res logo cropped tightly via CSS
 * with seamless background blending on both light (#F4F4F5) and dark (#09090B) surfaces.
 */
export function BrandLogo({
  variant = 'full',
  height = 24,
  className = '',
  alt = 'Day-2-Dech',
}: {
  variant?: 'full' | 'mark';
  height?: number;
  className?: string;
  alt?: string;
}) {
  if (variant === 'mark') {
    return (
      <span
        className={`relative inline-block shrink-0 overflow-hidden select-none mix-blend-multiply dark:mix-blend-screen ${className}`}
        style={{width: height, height}}
      >
        <img
          src={BRAND_LOGO_URL}
          alt={alt}
          draggable={false}
          className="pointer-events-none absolute max-w-none dark:invert dark:grayscale dark:brightness-125"
          style={{
            width: '952.38%',
            height: 'auto',
            left: '-117.86%',
            top: '-430.95%',
          }}
        />
      </span>
    );
  }

  const width = Math.round(height * (1440 / 235));
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden select-none mix-blend-multiply dark:mix-blend-screen ${className}`}
      style={{width, height}}
    >
      <img
        src={BRAND_LOGO_URL}
        alt={alt}
        draggable={false}
        className="pointer-events-none absolute max-w-none dark:invert dark:grayscale dark:brightness-125"
        style={{
          width: '138.89%',
          height: 'auto',
          left: '-16.944%',
          top: '-380%',
        }}
      />
    </span>
  );
}

/** Official Day-2-Dech brand logo lockup */
export function BrandCrest({size = 'md'}: {size?: 'sm' | 'md' | 'lg'}) {
  const height = size === 'sm' ? 22 : size === 'lg' ? 32 : 26;
  return (
    <div className="flex items-center whitespace-nowrap shrink-0">
      <BrandLogo variant="full" height={height} />
    </div>
  );
}

export function Card({
  children,
  variant = 'default',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'default' | 'glass' | 'raised' | 'cyan' | 'critical' | 'amber';
  className?: string;
}) {
  const subtleTone =
    variant === 'critical'
      ? 'border-red-500/35 bg-white/80 dark:bg-white/[0.03]'
      : variant === 'amber'
        ? 'border-amber-500/35 bg-white/80 dark:bg-white/[0.03]'
        : variant === 'cyan'
          ? 'border-black/12 dark:border-white/16 bg-white/80 dark:bg-white/[0.04]'
          : variant === 'glass'
            ? 'dech-glass-card'
            : 'dech-glass-card';
  return <section className={`rounded-[28px] border p-5 sm:p-7 ${subtleTone} ${className}`}>{children}</section>;
}

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const {setCollapsedTitle, setTitleProgress} = useScrollChrome();
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    setCollapsedTitle(title);
    const update = () => {
      const el = titleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (72 - rect.bottom) / 48));
      setTitleProgress(p);
    };
    update();
    window.addEventListener('scroll', update, {passive: true});
    return () => {
      window.removeEventListener('scroll', update);
      setTitleProgress(0);
    };
  }, [title, setCollapsedTitle, setTitleProgress]);

  return (
    <header className="dtd-mask-reveal mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-black/[0.07] pb-6 dark:border-white/[0.06]">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#09090B]/45 dark:text-white/40">
          {eyebrow}
        </p>
        <h1
          ref={titleRef}
          className="font-display mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-[#09090B] [text-wrap:balance] sm:text-4xl dark:text-white"
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1.5 max-w-2xl text-sm text-[#09090B]/58 dark:text-white/50">{subtitle}</p>
        ) : null}
      </div>
      {right ? <div className="flex flex-wrap items-center gap-2.5 shrink-0">{right}</div> : null}
    </header>
  );
}

export function SectionTitle({
  title,
  icon,
  right,
}: {
  title: string;
  icon?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2.5">
        {icon ? <span className="text-[#09090B]/70 dark:text-white/75">{icon}</span> : null}
        <h2 className="font-display text-base font-bold tracking-tight text-[#09090B] dark:text-white">
          {title}
        </h2>
      </div>
      {right}
    </div>
  );
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'critical' | 'neutral';
}) {
  const colors: Record<string, string> = {
    blue: 'text-[#09090B] dark:text-white',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    critical: 'text-red-600 dark:text-red-400',
    neutral: 'text-[#09090B]/50 dark:text-white/45',
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] ${colors[tone]}`}>
      {label}
    </span>
  );
}

export function Button({
  children,
  onClick,
  tone = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  tone?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  const sizes = {
    sm: 'min-h-[36px] sm:min-h-0 px-4 py-1.5 text-[11px] rounded-full gap-1.5 tracking-[0.06em] uppercase',
    md: 'min-h-[42px] sm:min-h-0 px-5 py-2.5 text-xs rounded-full gap-2 tracking-[0.06em] uppercase',
    lg: 'min-h-[48px] px-7 py-3 text-xs rounded-full gap-2 tracking-[0.1em] uppercase',
  }[size];
  const tones = {
    primary:
      'dech-shimmer-btn bg-[#09090B] hover:bg-[#18181B] text-white dark:bg-white dark:hover:bg-[#F4F4F5] dark:text-[#09090B] border border-transparent shadow-sm',
    secondary:
      'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] text-[#09090B] dark:text-white border border-black/[0.09] dark:border-white/[0.10]',
    ghost:
      'bg-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-[#09090B]/60 dark:text-white/55 hover:text-[#09090B] dark:hover:text-white border border-transparent',
    danger:
      'bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 text-white border border-transparent',
    success:
      'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 text-white border border-transparent',
  }[tone];

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`dtd-tap inline-flex cursor-pointer items-center justify-center whitespace-nowrap shrink-0 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090B]/30 dark:focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-45 ${sizes} ${tones} ${className}`}
    >
      {children}
    </button>
  );
}

export function Chip({
  label,
  selected,
  dotColor,
  onClick,
}: {
  label: string;
  selected?: boolean;
  dotColor?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`dtd-tap inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${
        selected
          ? 'border-[#09090B] bg-[#09090B] text-white dark:border-white dark:bg-white dark:text-[#09090B]'
          : 'border-black/[0.09] bg-black/[0.02] text-[#09090B]/60 hover:bg-black/[0.06] hover:text-[#09090B] dark:border-white/[0.09] dark:bg-white/[0.03] dark:text-white/55 dark:hover:bg-white/[0.08] dark:hover:text-white'
      }`}
    >
      {dotColor ? (
        <span className="h-1.5 w-1.5 rounded-full" style={{backgroundColor: dotColor}} />
      ) : null}
      {label}
    </button>
  );
}

export function StatTile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="border-t border-black/[0.07] pt-3.5 dark:border-white/[0.07]">
      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#09090B]/45 dark:text-white/40">
        {label}
      </div>
      <div
        className="font-mono-num mt-1.5 text-2xl font-medium tracking-tight text-[#09090B] dark:text-white"
        style={accent ? {color: accent} : undefined}
      >
        {value}
      </div>
      {sub ? <div className="mt-0.5 text-xs text-[#09090B]/50 dark:text-white/40">{sub}</div> : null}
    </div>
  );
}

export function WeekCalendarStrip({
  days,
}: {
  days: Array<{date: string; minutes: number; completions: number}>;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <div className="grid grid-cols-7 gap-2">
      {days.map((d, idx) => {
        const isToday = d.date === todayIso;
        const active = d.completions > 0 || d.minutes > 0;
        const dayNum = d.date.slice(8, 10);
        return (
          <div
            key={d.date}
            className={`flex flex-col items-center justify-center rounded-2xl border py-2.5 text-center transition-colors ${
              isToday
                ? 'border-[#09090B] bg-[#09090B] text-white dark:border-white dark:bg-white dark:text-[#09090B]'
                : active
                  ? 'border-black/15 bg-black/[0.06] text-[#09090B] dark:border-white/20 dark:bg-white/[0.09] dark:text-white'
                  : 'border-black/[0.06] bg-black/[0.02] text-[#09090B]/45 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-white/40'
            }`}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
              {labels[idx] ?? ''}
            </span>
            <span className="font-mono-num mt-0.5 text-sm font-semibold">{dayNum}</span>
            <span className="mt-1 text-[10px] font-medium opacity-70">
              {active ? `${d.completions + (d.minutes > 0 ? 1 : 0)}` : '—'}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ToastBar() {
  const {toast, dismissToast} = useApp();
  if (!toast) return null;
  return (
    <div className="fixed bottom-28 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 dtd-enter">
      <div className="dtd-mask-reveal flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#09090B]/95 px-5 py-3.5 text-white shadow-2xl backdrop-blur-2xl">
        <span className="text-sm font-medium">{toast.message}</span>
        <div className="flex items-center gap-2 shrink-0">
          {toast.undo ? (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                dismissToast();
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-white/20"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
          ) : null}
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="cursor-pointer rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
