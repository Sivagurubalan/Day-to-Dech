import React from 'react';
import {Moon, Sun} from 'lucide-react';
import {useApp} from '../store/AppContext';
import {BrandLogo} from './ui';

export interface DayToDechLoaderProps {
  /** 'full' renders the full-screen branded logo loader; 'compact' fits inline inside panels/cards */
  variant?: 'full' | 'compact';
  /** Quiet uppercase status heading shown beneath the breathing glass notch */
  message?: string;
  /** Optional subtitle line under the heading */
  subtitle?: string;
  /** Optional dismiss or retry handler */
  onClose?: () => void;
  /** Label for the optional action button (e.g. 'Retry connection') */
  actionLabel?: string;
  /** Use soft glass backdrop & hide footer chrome for rapid page/service transitions */
  isTransition?: boolean;
}

/**
 * Official Day-2-Dech branded loading space: showcases the user's logo above
 * the sweeping glass notch bar, wide-tracked status text, and breathing dots.
 */
export function DayToDechLoader({
  variant = 'full',
  message = 'Opening workspace',
  subtitle = 'Establishing secure session...',
  onClose,
  actionLabel = 'Back to workspace',
  isTransition = false,
}: DayToDechLoaderProps) {
  const {resolvedTheme, setThemeMode} = useApp();
  const isCompact = variant === 'compact';
  const isDark = resolvedTheme === 'dark';

  const body = (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${message} — Day-2-Dech`}
      className={`relative z-10 flex w-full max-w-md flex-col items-center justify-center text-center ${
        isCompact ? 'gap-4 py-8' : 'gap-6 px-6'
      }`}
    >
      {/* Official Day-2-Dech logo mark + wordmark */}
      <div className="flex items-center justify-center">
        <BrandLogo
          variant="full"
          height={isCompact ? 28 : isTransition ? 38 : 44}
        />
      </div>

      {/* Signature glowing glass notch bar */}
      <div
        className={`relative overflow-hidden rounded-full ${
          isCompact ? 'h-[3px] w-44' : isTransition ? 'h-[3px] w-56 sm:w-64' : 'h-[4px] w-72 sm:w-96'
        }`}
        style={{
          background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)',
          boxShadow: isDark ? '0 0 24px rgba(255,255,255,0.08)' : '0 0 18px rgba(9,9,11,0.08)',
        }}
      >
        <div
          className="dtd-loader-bar-sweep h-full w-2/5 rounded-full"
          style={{
            background: isDark
              ? 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.92) 50%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(9,9,11,0.88) 50%, transparent 100%)',
          }}
        />
      </div>

      {/* Wide-tracked uppercase heading + subtle subtitle */}
      <div className="space-y-1.5">
        <h1
          className={`font-display font-bold uppercase tracking-[0.32em] ${
            isCompact ? 'text-[11px]' : isTransition ? 'text-xs' : 'text-sm sm:text-base'
          } text-[#09090B] dark:text-white`}
        >
          {message}
        </h1>
        {!isCompact && subtitle && !isTransition ? (
          <p className="text-xs sm:text-[13px] text-[#09090B]/45 dark:text-white/40">{subtitle}</p>
        ) : null}
      </div>

      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="dech-shimmer-btn mt-4 cursor-pointer rounded-full bg-[#09090B] px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white dark:bg-white dark:text-[#09090B]"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );

  if (isCompact) return body;

  if (isTransition) {
    return (
      <div className="pointer-events-none fixed inset-0 z-[95] flex min-h-screen w-full items-center justify-center bg-[#F4F4F5]/92 backdrop-blur-xl transition-opacity duration-200 dark:bg-[#09090B]/92">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? 'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.04) 0%, transparent 52%)'
              : 'radial-gradient(circle at 50% 48%, rgba(9,9,11,0.035) 0%, transparent 52%)',
          }}
        />
        {body}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex min-h-screen w-full flex-col items-center justify-between overflow-hidden bg-[#F4F4F5] py-12 dark:bg-[#09090B]">
      {/* Subtle atmospheric center bloom */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.035) 0%, transparent 55%)'
            : 'radial-gradient(circle at 50% 48%, rgba(9,9,11,0.035) 0%, transparent 55%)',
        }}
      />

      <div className="h-6" />

      {body}

      {/* Bottom breathing dots + Switch Appearance pill */}
      <div className="relative z-10 flex flex-col items-center gap-5">
        <div aria-hidden="true" className="flex items-center gap-2.5">
          <span
            className="dtd-dot-bounce h-1.5 w-1.5 rounded-full bg-[#09090B]/35 dark:bg-white/30"
            style={{animationDelay: '0ms'}}
          />
          <span
            className="dtd-dot-bounce h-1.5 w-1.5 rounded-full bg-[#09090B]/85 dark:bg-white/90"
            style={{animationDelay: '180ms'}}
          />
          <span
            className="dtd-dot-bounce h-1.5 w-1.5 rounded-full bg-[#09090B]/35 dark:bg-white/30"
            style={{animationDelay: '360ms'}}
          />
        </div>

        <button
          type="button"
          onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/10 bg-black/[0.03] px-5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#09090B]/60 transition-colors hover:bg-black/[0.07] hover:text-[#09090B] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/50 dark:hover:bg-white/[0.07] dark:hover:text-white"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span>Switch appearance</span>
        </button>
      </div>
    </div>
  );
}
