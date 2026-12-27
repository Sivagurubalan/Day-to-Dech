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

export const BRAND_LOGO_DARK = '/src/assets/brand/logo-dark.jpg';
export const BRAND_LOGO_LIGHT = '/src/assets/brand/logo-light.jpg';

export function BrandCrest({size = 'md'}: {size?: 'sm' | 'md' | 'lg'}) {
  const {resolvedTheme} = useApp();
  const dims =
    size === 'sm' ? 'h-7 w-7 rounded-md' : size === 'lg' ? 'h-10 w-10 rounded-lg' : 'h-8 w-8 rounded-md';
  const titleSize = size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-xl' : 'text-base';
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <div className={`${dims} shrink-0 overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B]`}>
        <img
          src={resolvedTheme === 'dark' ? BRAND_LOGO_DARK : BRAND_LOGO_LIGHT}
          alt="Day-to-Dech"
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      </div>
      <span className={`font-display ${titleSize} font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]`}>
        Day-to-Dech
      </span>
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
      ? 'border-[#DC2626]/35 dark:border-[#EF4444]/40 bg-white dark:bg-[#121826]'
      : variant === 'amber'
        ? 'border-[#D97706]/40 dark:border-[#F59E0B]/40 bg-white dark:bg-[#121826]'
        : variant === 'cyan'
          ? 'border-[#0D9488]/35 dark:border-[#14B8A6]/40 bg-white dark:bg-[#121826]'
          : variant === 'glass'
            ? 'liquid-glass border-[#E2E8F0] dark:border-[#1E293B]'
            : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#121826]';
  return <section className={`rounded-xl border p-5 sm:p-6 ${subtleTone} ${className}`}>{children}</section>;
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
      // Smoothly progress from 0 (visible) to 1 (tucked under sticky top bar)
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
    <header className="dtd-mask-reveal mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-5 dark:border-[#1E293B]">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#2563EB] dark:text-[#3B82F6]">{eyebrow}</p>
        <h1
          ref={titleRef}
          className="font-display mt-1 text-2xl font-bold tracking-tight text-[#0F172A] [text-wrap:balance] sm:text-[28px] dark:text-[#F1F5F9]"
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 max-w-2xl text-sm text-[#475569] dark:text-[#94A3B8]">{subtitle}</p>
        ) : null}
      </div>
      {right ? <div className="flex flex-wrap items-center gap-2 shrink-0">{right}</div> : null}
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
      <div className="flex items-center gap-2">
        {icon ? <span className="text-[#2563EB] dark:text-[#3B82F6]">{icon}</span> : null}
        <h2 className="font-display text-[15px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
          {title}
        </h2>
      </div>
      {right}
    </div>
  );
}

// Quiet unboxed typographic status label — adheres to Zero-Pill discipline
export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'critical' | 'neutral';
}) {
  const colors: Record<string, string> = {
    blue: 'text-[#2563EB] dark:text-[#3B82F6]',
    emerald: 'text-[#16A34A] dark:text-[#22C55E]',
    amber: 'text-[#D97706] dark:text-[#F59E0B]',
    critical: 'text-[#DC2626] dark:text-[#EF4444]',
    neutral: 'text-[#475569] dark:text-[#94A3B8]',
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap text-xs font-semibold ${colors[tone]}`}>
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
    sm: 'min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'min-h-[42px] sm:min-h-0 px-4 py-2 text-sm rounded-lg gap-2',
    lg: 'min-h-[46px] px-5 py-2.5 text-sm rounded-lg gap-2',
  }[size];
  const tones = {
    primary:
      'bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white border border-transparent shadow-xs',
    secondary:
      'bg-white hover:bg-[#F8FAFC] dark:bg-[#182235] dark:hover:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E8F0] dark:border-[#1E293B]',
    ghost:
      'bg-transparent hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent',
    danger:
      'bg-[#DC2626] hover:bg-[#B91C1C] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white border border-transparent',
    success:
      'bg-[#16A34A] hover:bg-[#15803D] dark:bg-[#22C55E] dark:hover:bg-[#16A34A] text-white border border-transparent',
  }[tone];

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`dtd-tap inline-flex cursor-pointer items-center justify-center whitespace-nowrap shrink-0 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/45 dark:focus-visible:ring-[#3B82F6]/50 disabled:cursor-not-allowed disabled:opacity-50 ${sizes} ${tones} ${className}`}
    >
      {children}
    </button>
  );
}

// Interactive segmented filter button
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
      className={`dtd-tap inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium ${
        selected
          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]'
          : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F1F5F9]'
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
    <div className="border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
      <div className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">{label}</div>
      <div
        className="font-mono-num mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]"
        style={accent ? {color: accent} : undefined}
      >
        {value}
      </div>
      {sub ? <div className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">{sub}</div> : null}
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
            className={`flex flex-col items-center justify-center rounded-lg border py-2.5 text-center transition-colors ${
              isToday
                ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-xs dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                : active
                  ? 'border-[#0D9488]/35 bg-[#F0FDFA] text-[#0F172A] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#F1F5F9]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16]/60 dark:text-[#94A3B8]'
            }`}
          >
            <span
              className={`text-[11px] font-medium ${
                isToday ? 'text-white/85' : 'text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              {labels[idx] ?? ''}
            </span>
            <span
              className={`font-mono-num mt-0.5 text-sm font-semibold ${
                isToday ? 'text-white' : 'text-[#0F172A] dark:text-[#F1F5F9]'
              }`}
            >
              {dayNum}
            </span>
            <span
              className={`mt-1 text-[10px] font-medium ${
                isToday ? 'text-white/90' : 'text-[#0D9488] dark:text-[#14B8A6]'
              }`}
            >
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
    <div className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0 dtd-enter">
      <div className="dtd-mask-reveal flex items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0F172A] px-4 py-3 text-[#F1F5F9] shadow-lg dark:border-[#3B82F6]/40 dark:bg-[#121826]">
        <span className="text-sm font-medium">{toast.message}</span>
        <div className="flex items-center gap-2 shrink-0">
          {toast.undo ? (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                dismissToast();
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#14B8A6] hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>
          ) : null}
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
