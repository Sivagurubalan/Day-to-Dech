import React, {useEffect, useState} from 'react';
import {Bell, BookOpen, Home, Inbox, MessageCircle} from 'lucide-react';
import {useApp} from '../store/AppContext';
import {BRAND_LOGO_DARK, BRAND_LOGO_LIGHT} from './ui';

interface LoaderTab {
  key: string;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}

const LOADER_TABS: LoaderTab[] = [
  {key: 'today', label: 'Today', icon: Home},
  {key: 'inbox', label: 'Inbox', icon: Inbox},
  {key: 'companion', label: 'Companion', icon: MessageCircle},
  {key: 'alerts', label: 'Alerts', icon: Bell},
  {key: 'rituals', label: 'Rituals', icon: BookOpen},
];

export interface DayToDechLoaderProps {
  /** 'full' renders the full-screen branded splash; 'compact' fits inline inside panels/cards */
  variant?: 'full' | 'compact';
  /** Quiet status label shown beneath the Day-to-Dech wordmark & tab bar */
  message?: string;
  /** Optional subtitle line under the wordmark */
  subtitle?: string;
  /** Optional dismiss handler when shown as a preview overlay */
  onClose?: () => void;
}

/**
 * Branded Day-to-Dech loading screen featuring a floating rounded tab dock with a
 * spring-animated concave notch cradle, rising circular orb, and 3D ambient orbital depth.
 */
export function DayToDechLoader({
  variant = 'full',
  message = 'Preparing your workspace',
  subtitle = 'Daily focus, mail & live local briefing',
  onClose,
}: DayToDechLoaderProps) {
  const {resolvedTheme} = useApp();
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % LOADER_TABS.length);
    }, 680);
    return () => window.clearInterval(id);
  }, []);

  const isCompact = variant === 'compact';
  const isDark = resolvedTheme === 'dark';
  const tabCount = LOADER_TABS.length;
  const barWidth = isCompact ? 240 : 320;
  const barHeight = isCompact ? 54 : 68;
  const slotWidth = barWidth / tabCount;
  const orbSize = isCompact ? 40 : 52;
  const notchHalf = isCompact ? 34 : 44;
  const notchDepth = isCompact ? 22 : 29;
  const activeCenterX = slotWidth * activeIdx + slotWidth / 2;

  // Theme-matched colors for the SVG concave notch mask overlay
  const notchSurfaceColor = isDark ? 'rgba(18, 24, 38, 0.98)' : 'rgba(255, 255, 255, 0.96)';

  // Smooth cubic-bezier concave dip path spanning 3x bar width so sliding never reveals edges
  const pad = barWidth;
  const totalSvgW = barWidth * 3;
  const cx = pad + barWidth / 2;
  const dockPath = [
    `M 0 0`,
    `L ${cx - notchHalf} 0`,
    `C ${cx - notchHalf * 0.56} 0, ${cx - notchHalf * 0.58} ${notchDepth}, ${cx} ${notchDepth}`,
    `C ${cx + notchHalf * 0.58} ${notchDepth}, ${cx + notchHalf * 0.56} 0, ${cx + notchHalf} 0`,
    `L ${totalSvgW} 0`,
    `L ${totalSvgW} ${barHeight}`,
    `L 0 ${barHeight}`,
    `Z`,
  ].join(' ');

  const svgOffsetX = activeCenterX - barWidth / 2 - pad;

  const content = (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${message} — Day-to-Dech`}
      className={`relative z-10 flex flex-col items-center justify-center ${
        isCompact ? 'gap-5 py-6' : 'gap-7 px-6 py-10'
      }`}
    >
      {/* Day-to-Dech Logo + Orbital Ring + Wordmark */}
      <div className="flex flex-col items-center gap-3.5 text-center">
        <div className="relative flex items-center justify-center scene-3d">
          <div
            aria-hidden="true"
            className={`dtd-halo-pulse absolute rounded-full blur-2xl ${
              isCompact ? 'h-16 w-16' : 'h-24 w-24'
            }`}
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(59,130,246,0.48) 0%, rgba(20,184,166,0.20) 52%, rgba(9,13,22,0) 76%)'
                : 'radial-gradient(circle, rgba(37,99,235,0.34) 0%, rgba(13,148,136,0.20) 54%, rgba(248,250,252,0) 76%)',
            }}
          />
          {!isCompact ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-3 rounded-full border border-[#2563EB]/30 animate-orbit-3d dark:border-[#3B82F6]/40"
            />
          ) : null}
          <div
            className={`dtd-logo-float relative overflow-hidden border-2 bg-white shadow-xl dark:bg-[#121826] ${
              isCompact
                ? 'h-12 w-12 rounded-xl border-[#E2E8F0] dark:border-[#3B82F6]/50'
                : 'h-16 w-16 rounded-2xl border-[#2563EB]/35 dark:border-[#3B82F6]/55'
            }`}
          >
            <img
              src={isDark ? BRAND_LOGO_DARK : BRAND_LOGO_LIGHT}
              alt="Day-to-Dech Logo"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>

        <div className="space-y-1">
          <h1
            className={`font-display dtd-wordmark-shimmer font-bold tracking-[-0.03em] ${
              isCompact ? 'text-xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            Day-to-Dech
          </h1>
          {!isCompact && subtitle ? (
            <p className="text-xs font-medium tracking-wide text-[#475569] dark:text-[#94A3B8]">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>

      {/* Signature Floating Tab-Bar with Spring Concave Notch & Rising Orb */}
      <div
        className="relative select-none"
        style={{
          width: `${barWidth}px`,
          paddingTop: `${Math.round(orbSize * 0.56)}px`,
        }}
      >
        {/* Elevated floating circular accent orb that glides into the notch */}
        <div
          aria-hidden="true"
          className="dtd-orb-spring pointer-events-none absolute top-0 left-0 z-20 flex items-center justify-center rounded-full shadow-lg"
          style={{
            width: `${orbSize}px`,
            height: `${orbSize}px`,
            transform: `translate3d(${activeCenterX - orbSize / 2}px, 0, 0)`,
            background: isDark
              ? 'linear-gradient(145deg, #60A5FA 0%, #3B82F6 100%)'
              : 'linear-gradient(145deg, #3B82F6 0%, #2563EB 100%)',
            boxShadow: isDark
              ? '0 12px 26px -6px rgba(59, 130, 246, 0.55), 0 0 0 3px rgba(20, 184, 166, 0.22), inset 0 1px 0 rgba(255,255,255,0.40)'
              : '0 12px 26px -6px rgba(37, 99, 235, 0.48), 0 0 0 3px rgba(13, 148, 136, 0.16), inset 0 1px 0 rgba(255,255,255,0.35)',
          }}
        />

        {/* Floating Dock Shell with Clipped Sliding Liquid Notch */}
        <div
          className="relative overflow-hidden shadow-xl"
          style={{
            width: `${barWidth}px`,
            height: `${barHeight}px`,
            borderRadius: isCompact ? '18px' : '22px',
            boxShadow: isDark
              ? '0 24px 52px -14px rgba(2, 6, 16, 0.80), 0 0 0 1px rgba(30, 41, 59, 0.95)'
              : '0 22px 46px -14px rgba(15, 23, 42, 0.18), 0 0 0 1px rgba(226, 232, 240, 0.95)',
          }}
        >
          <svg
            aria-hidden="true"
            width={totalSvgW}
            height={barHeight}
            viewBox={`0 0 ${totalSvgW} ${barHeight}`}
            className="dtd-orb-spring pointer-events-none absolute top-0 left-0"
            style={{
              transform: `translate3d(${svgOffsetX}px, 0, 0)`,
            }}
          >
            <path d={dockPath} fill={notchSurfaceColor} />
          </svg>
        </div>

        {/* Interactive Icons Layer (active icon rises directly to dead-center of the floating orb) */}
        <div
          className="pointer-events-auto absolute right-0 bottom-0 left-0 z-30 grid grid-cols-5"
          style={{height: `${barHeight}px`}}
        >
          {LOADER_TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = idx === activeIdx;
            const orbCenterY = orbSize / 2;
            const padTop = Math.round(orbSize * 0.56);
            const restingIconCenterY = padTop + barHeight / 2;
            const liftY = orbCenterY - restingIconCenterY;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={tab.label}
                className="relative flex h-full cursor-pointer items-center justify-center focus:outline-none"
              >
                <span
                  className={`dtd-orb-icon-spring flex items-center justify-center ${
                    isActive
                      ? 'text-white'
                      : 'text-[#475569] hover:text-[#2563EB] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
                  }`}
                  style={{
                    transform: isActive
                      ? `translate3d(0, ${liftY}px, 0) scale(1.08)`
                      : 'translate3d(0, 0, 0) scale(1)',
                  }}
                >
                  <Icon className={isCompact ? 'h-4 w-4' : 'h-5 w-5'} />
                </span>
                {!isCompact ? (
                  <span
                    className={`dtd-orb-icon-spring pointer-events-none absolute right-0 bottom-2 left-0 text-center text-[10px] font-semibold tracking-tight ${
                      isActive
                        ? 'text-[#2563EB] opacity-100 dark:text-[#3B82F6]'
                        : 'opacity-0'
                    }`}
                    style={{
                      transform: isActive ? 'translate3d(0, 0, 0)' : 'translate3d(0, 4px, 0)',
                    }}
                  >
                    {tab.label}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Status caption + sleek sweeping hairline */}
      <div className="flex flex-col items-center gap-2.5">
        <div className="h-[3px] w-36 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
          <div className="dtd-loader-bar-sweep h-full w-1/3 rounded-full bg-[#2563EB] dark:bg-[#3B82F6]" />
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
          <span>{message}</span>
          <span aria-hidden="true" className="flex items-center gap-0.5 pt-0.5">
            <span
              className="dtd-dot-bounce h-1 w-1 rounded-full bg-[#2563EB] dark:bg-[#3B82F6]"
              style={{animationDelay: '0ms'}}
            />
            <span
              className="dtd-dot-bounce h-1 w-1 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]"
              style={{animationDelay: '160ms'}}
            />
            <span
              className="dtd-dot-bounce h-1 w-1 rounded-full bg-[#2563EB] dark:bg-[#3B82F6]"
              style={{animationDelay: '320ms'}}
            />
          </span>
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="mt-2 cursor-pointer rounded-lg border border-[#E2E8F0] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F172A] shadow-xs transition-colors hover:border-[#2563EB]/40 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#F1F5F9] dark:hover:border-[#3B82F6]/50 dark:hover:bg-[#182235]"
          >
            Back to app
          </button>
        ) : null}
      </div>
    </div>
  );

  if (isCompact) {
    return content;
  }

  return (
    <div className="dtd-ambient-canvas fixed inset-0 z-[100] flex min-h-screen w-full items-center justify-center overflow-hidden scene-3d">
      {/* Subtle floating spatial planes behind the notch dock */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden scene-3d">
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#2563EB]/12 blur-3xl animate-float-3d dark:bg-[#3B82F6]/14" />
        <div className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#0D9488]/12 blur-3xl animate-float-3d-rev dark:bg-[#14B8A6]/12" />
      </div>
      {content}
    </div>
  );
}
