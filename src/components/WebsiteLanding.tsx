import React, {useState} from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Compass,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {useApp} from '../store/AppContext';
import {BrandCrest} from './ui';
import heroWorkspaceImg from '../assets/website/hero-workspace.jpg';
import localRadarImg from '../assets/website/local-radar.jpg';
import vaultGlassImg from '../assets/website/vault-glass.jpg';

export interface WebsiteLandingProps {
  onSignIn: () => void;
  onGetStarted: () => void;
  onExplore3D: () => void;
}

const NAV_LINKS = [
  {label: 'Features', href: '#features'},
  {label: 'Inbox', href: '#inbox'},
  {label: 'Local', href: '#local'},
  {label: 'Privacy', href: '#privacy'},
] as const;

export function WebsiteLanding({onSignIn, onGetStarted, onExplore3D}: WebsiteLandingProps) {
  const {resolvedTheme, setThemeMode} = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDark = resolvedTheme === 'dark';

  const scrollToSection = (href: string) => {
    setMobileMenuOpen(false);
    const id = href.replace(/^#/, '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  return (
    <div
      id="top"
      className="dtd-ambient-canvas relative min-h-screen w-full text-[#09090B] selection:bg-[#09090B] selection:text-white dark:text-white dark:selection:bg-white dark:selection:text-[#09090B]"
    >
      {/* Subtle monochrome top wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 75% 45% at 50% -8%, rgba(255,255,255,0.06) 0%, transparent 72%)'
            : 'radial-gradient(ellipse 75% 45% at 50% -8%, rgba(9,9,11,0.045) 0%, transparent 72%)',
        }}
      />

      {/* Sticky 3-zone header: Brand | Nav Links | Primary Action */}
      <header className="sticky top-0 z-40 border-b border-black/[0.07] bg-[#F4F4F5]/82 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#09090B]/80">
        <div className="mx-auto flex h-[72px] w-full max-w-[1280px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#top');
            }}
            className="flex shrink-0 items-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090B]/30 dark:focus-visible:ring-white/40"
            aria-label="Day-2-Dech home"
          >
            <BrandCrest size="md" />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-8 md:flex"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.href);
                }}
                className="shrink-0 whitespace-nowrap text-sm font-medium text-[#09090B]/65 transition-colors hover:text-[#09090B] dark:text-white/60 dark:hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onSignIn}
              className="dech-shimmer-btn dtd-tap inline-flex h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#09090B] px-5 text-xs font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#18181B] dark:bg-white dark:text-[#09090B] dark:hover:bg-[#E4E4E7]"
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-black/10 text-[#09090B]/75 transition-colors hover:bg-black/[0.05] md:hidden dark:border-white/12 dark:text-white/75 dark:hover:bg-white/[0.08]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen ? (
          <div className="border-t border-black/[0.07] bg-[#F4F4F5]/95 px-5 py-4 backdrop-blur-xl md:hidden dark:border-white/[0.08] dark:bg-[#09090B]/95">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.href);
                  }}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#09090B]/75 transition-colors hover:bg-black/[0.05] hover:text-[#09090B] dark:text-white/70 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  {item.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onGetStarted();
                }}
                className="mt-2 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-black/12 bg-black/[0.04] text-xs font-bold uppercase tracking-[0.12em] text-[#09090B] transition-colors hover:bg-black/[0.08] dark:border-white/15 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]"
              >
                <span>Get Started</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </nav>
          </div>
        ) : null}
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="mx-auto flex w-full max-w-[1280px] flex-col justify-center px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:min-h-[calc(100svh-72px)] lg:px-10 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#09090B]/50 dark:text-white/45">
                Personal Workspace
              </p>

              <h1
                className="font-display mt-5 font-extrabold leading-[1.03] tracking-[-0.038em] text-[#09090B] [text-wrap:balance] dark:text-white"
                style={{fontSize: 'clamp(2.5rem, 4.6vw, 4.15rem)'}}
              >
                One calm home for your day, mail, and local world.
              </h1>

              <p className="mt-6 max-w-[44ch] text-base leading-relaxed text-[#09090B]/65 sm:text-[17px] dark:text-white/60">
                Organize daily focus and reminders, read Gmail behind a private PIN vault, follow
                nearby news on a live map, and ask quick questions in one focused place.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="dech-shimmer-btn dtd-tap inline-flex h-12 cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-[#09090B] px-7 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#18181B] dark:bg-white dark:text-[#09090B] dark:hover:bg-[#E4E4E7]"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onSignIn}
                  className="group inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#09090B]/70 underline-offset-4 transition-colors hover:text-[#09090B] hover:underline dark:text-white/65 dark:hover:text-white"
                >
                  <span>Sign in to Your Dech</span>
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative overflow-hidden rounded-[28px] border border-black/[0.08] bg-[#111114] shadow-[0_32px_80px_-28px_rgba(0,0,0,0.28)] dark:border-white/[0.1] dark:shadow-[0_40px_100px_-30px_rgba(0,0,0,0.85)]">
                <img
                  src={heroWorkspaceImg}
                  alt="Minimalist obsidian desk and smoked glass workspace representing Day-2-Dech"
                  className="aspect-[16/10] w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities / Asymmetric Bento Grid */}
        <section
          id="features"
          className="scroll-mt-20 border-t border-black/[0.07] py-20 sm:py-28 dark:border-white/[0.07]"
        >
          <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-10">
            <div className="mb-14 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#09090B]/45 dark:text-white/40">
                  Built for daily rhythm
                </p>
                <h2 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.032em] text-[#09090B] [text-wrap:balance] sm:text-5xl dark:text-white">
                  Everything you check every morning, kept quiet and connected.
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-[#09090B]/60 dark:text-white/55">
                Switch between planning, mail, local news, and everyday utilities from one bottom
                dock with fast page transitions.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* 01 — Wide marquee card */}
              <article className="dech-glass-card flex flex-col justify-between rounded-[28px] border p-7 sm:p-9 lg:col-span-2">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono-num text-xs font-medium tracking-[0.16em] text-[#09090B]/45 dark:text-white/40">
                    01
                  </span>
                  <Bell className="h-5 w-5 text-[#09090B]/65 dark:text-white/65" strokeWidth={1.7} />
                </div>

                <div className="mt-12 max-w-xl">
                  <h3 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#09090B] sm:text-3xl dark:text-white">
                    Daily focus &amp; escalating alerts
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#09090B]/65 sm:text-[15px] dark:text-white/60">
                    Set focus blocks, check off recurring habits, and schedule reminders that
                    follow up clearly if an important task slips past its window.
                  </p>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-4 border-t border-black/[0.07] pt-6 sm:grid-cols-3 dark:border-white/[0.08]">
                  <div>
                    <div className="text-sm font-semibold text-[#09090B] dark:text-white">
                      Today brief
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#09090B]/55 dark:text-white/50">
                      Clear priorities and daily progress in one scroll.
                    </p>
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#09090B] dark:text-white">
                      Focus timer
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#09090B]/55 dark:text-white/50">
                      Dedicated sessions linked straight to your calendar week.
                    </p>
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#09090B] dark:text-white">
                      Persistent alerts
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#09090B]/55 dark:text-white/50">
                      Missed reminders stay visible until you act on them.
                    </p>
                  </div>
                </div>
              </article>

              {/* 02 — Companion */}
              <article className="dech-glass-card flex flex-col justify-between rounded-[28px] border p-7 sm:p-9">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono-num text-xs font-medium tracking-[0.16em] text-[#09090B]/45 dark:text-white/40">
                    02
                  </span>
                  <MessageSquare
                    className="h-5 w-5 text-[#09090B]/65 dark:text-white/65"
                    strokeWidth={1.7}
                  />
                </div>

                <div className="mt-12">
                  <h3 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#09090B] dark:text-white">
                    Fast companion
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#09090B]/65 dark:text-white/60">
                    Ask a direct question and get a crisp streamed answer right away. When you ask
                    about your own tasks or mail, it reads the workspace context you already have
                    open.
                  </p>
                </div>
              </article>

              {/* 03 — Services */}
              <article className="dech-glass-card flex flex-col justify-between rounded-[28px] border p-7 sm:p-9">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono-num text-xs font-medium tracking-[0.16em] text-[#09090B]/45 dark:text-white/40">
                    03
                  </span>
                  <Compass
                    className="h-5 w-5 text-[#09090B]/65 dark:text-white/65"
                    strokeWidth={1.7}
                  />
                </div>

                <div className="mt-12">
                  <h3 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#09090B] dark:text-white">
                    Everyday services
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#09090B]/65 dark:text-white/60">
                    Keep quick GPS lookups, local references, and daily shortcuts within reach
                    inside a single structured directory instead of dozens of browser tabs.
                  </p>
                </div>
              </article>

              {/* 04 — Local News & Map (wide visual card) */}
              <article
                id="local"
                className="dech-glass-card scroll-mt-24 overflow-hidden rounded-[28px] border lg:col-span-2"
              >
                <div className="grid h-full grid-cols-1 md:grid-cols-12">
                  <div className="flex flex-col justify-between p-7 sm:p-9 md:col-span-6">
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono-num text-xs font-medium tracking-[0.16em] text-[#09090B]/45 dark:text-white/40">
                        04
                      </span>
                      <MapPin
                        className="h-5 w-5 text-[#09090B]/65 dark:text-white/65"
                        strokeWidth={1.7}
                      />
                    </div>

                    <div className="mt-10 md:mt-0">
                      <h3 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#09090B] sm:text-3xl dark:text-white">
                        Local news &amp; interactive map
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#09090B]/65 sm:text-[15px] dark:text-white/60">
                        Read regional stories within a 100 km radius of your chosen area, mapped
                        interactively so you can scan district updates cleanly without noisy feeds.
                      </p>
                    </div>
                  </div>

                  <div className="relative min-h-[240px] bg-[#0B0B0D] md:col-span-6 md:min-h-[300px]">
                    <img
                      src={localRadarImg}
                      alt="Carved dark slate topographic map relief representing local news mapping"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Protected Inbox Section */}
        <section
          id="inbox"
          className="scroll-mt-20 border-t border-black/[0.07] py-20 sm:py-28 dark:border-white/[0.07]"
        >
          <div className="mx-auto grid w-full max-w-[1280px] grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-10">
            <div className="lg:col-span-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#09090B]/45 dark:text-white/40">
                Protected Inbox
              </p>
              <h2 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.032em] text-[#09090B] [text-wrap:balance] sm:text-5xl dark:text-white">
                Read what matters first. Keep sensitive mail locked away.
              </h2>
              <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-[#09090B]/65 dark:text-white/60">
                Connect your Gmail account in read-only mode or paste messages manually to receive
                clear priority summaries without granting send or delete permissions.
              </p>

              <div className="mt-10 divide-y divide-black/[0.08] border-y border-black/[0.08] dark:divide-white/[0.08] dark:border-white/[0.08]">
                <div className="flex items-start gap-4 py-5">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#09090B]/70 dark:text-white/70" strokeWidth={1.7} />
                  <div>
                    <h3 className="text-sm font-semibold text-[#09090B] dark:text-white">
                      Read-only connection
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#09090B]/60 dark:text-white/55">
                      Review unread threads and urgent notices inside Day-2-Dech while your inbox
                      stays untouched.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 py-5">
                  <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#09090B]/70 dark:text-white/70" strokeWidth={1.7} />
                  <div>
                    <h3 className="text-sm font-semibold text-[#09090B] dark:text-white">
                      PIN-locked vault
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#09090B]/60 dark:text-white/55">
                      Sensitive messages and private records stay hidden until you unlock your vault
                      with your personal PIN.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 py-5">
                  <ShieldCheck
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#09090B]/70 dark:text-white/70"
                    strokeWidth={1.7}
                  />
                  <div>
                    <h3 className="text-sm font-semibold text-[#09090B] dark:text-white">
                      Clear priorities &amp; action summaries
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#09090B]/60 dark:text-white/55">
                      Long threads are condensed into plain takeaways so you can decide what needs
                      attention today.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-[28px] border border-black/[0.08] bg-[#0B0B0D] shadow-[0_32px_80px_-28px_rgba(0,0,0,0.28)] dark:border-white/[0.1] dark:shadow-[0_40px_100px_-30px_rgba(0,0,0,0.85)]">
                <img
                  src={vaultGlassImg}
                  alt="Interlocking smoked glass blocks with brushed titanium bevels representing encrypted inbox privacy"
                  className="aspect-[4/3] w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Privacy & Ownership Ledger */}
        <section
          id="privacy"
          className="scroll-mt-20 border-t border-black/[0.07] py-20 sm:py-28 dark:border-white/[0.07]"
        >
          <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#09090B]/45 dark:text-white/40">
                Privacy &amp; Control
              </p>
              <h2 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.032em] text-[#09090B] [text-wrap:balance] sm:text-5xl dark:text-white">
                Built to stay out of your way and under your control.
              </h2>
            </div>

            <div className="mt-14 divide-y divide-black/[0.08] border-y border-black/[0.08] dark:divide-white/[0.08] dark:border-white/[0.08]">
              <div className="grid grid-cols-1 gap-3 py-7 md:grid-cols-12 md:items-baseline md:gap-8">
                <span className="font-mono-num text-xs text-[#09090B]/45 md:col-span-2 dark:text-white/40">
                  Accounts
                </span>
                <h3 className="font-display text-lg font-bold text-[#09090B] md:col-span-4 dark:text-white">
                  Sign in your way
                </h3>
                <p className="text-sm leading-relaxed text-[#09090B]/65 md:col-span-6 dark:text-white/60">
                  Use Google sign-in for quick access or create a dedicated workspace with your own
                  name and password.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 py-7 md:grid-cols-12 md:items-baseline md:gap-8">
                <span className="font-mono-num text-xs text-[#09090B]/45 md:col-span-2 dark:text-white/40">
                  Vault
                </span>
                <h3 className="font-display text-lg font-bold text-[#09090B] md:col-span-4 dark:text-white">
                  PIN-protected personal data
                </h3>
                <p className="text-sm leading-relaxed text-[#09090B]/65 md:col-span-6 dark:text-white/60">
                  Lock sensitive email contents behind a private PIN code and unlock them only when
                  you want to read them.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 py-7 md:grid-cols-12 md:items-baseline md:gap-8">
                <span className="font-mono-num text-xs text-[#09090B]/45 md:col-span-2 dark:text-white/40">
                  Appearance
                </span>
                <h3 className="font-display text-lg font-bold text-[#09090B] md:col-span-4 dark:text-white">
                  Light daylight &amp; dark glass themes
                </h3>
                <p className="text-sm leading-relaxed text-[#09090B]/65 md:col-span-6 dark:text-white/60">
                  Switch smoothly between a crisp monochrome daylight canvas and obsidian glass for
                  comfortable evening reading.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Closing Call to Action */}
        <section className="border-t border-black/[0.07] py-24 sm:py-32 dark:border-white/[0.07]">
          <div className="mx-auto max-w-[900px] px-5 text-center sm:px-8">
            <h2
              className="font-display font-extrabold leading-[1.06] tracking-[-0.035em] text-[#09090B] [text-wrap:balance] dark:text-white"
              style={{fontSize: 'clamp(2.25rem, 4.5vw, 3.85rem)'}}
            >
              Ready to move your day into one place?
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-[#09090B]/60 dark:text-white/55">
              Create your personal workspace in seconds and bring your tasks, inbox, local news, and
              quick answers together.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
              <button
                type="button"
                onClick={onGetStarted}
                className="dech-shimmer-btn dtd-tap inline-flex h-12 cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-[#09090B] px-8 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#18181B] dark:bg-white dark:text-[#09090B] dark:hover:bg-[#E4E4E7]"
              >
                <span>Create Your Dech</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onExplore3D}
                className="cursor-pointer whitespace-nowrap text-xs font-semibold uppercase tracking-[0.14em] text-[#09090B]/55 underline-offset-4 transition-colors hover:text-[#09090B] hover:underline dark:text-white/50 dark:hover:text-white"
              >
                Explore 3D view
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-black/[0.07] py-10 dark:border-white/[0.07]">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-center lg:px-10">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <BrandCrest size="sm" />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#09090B]/55 dark:text-white/50">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.href);
                  }}
                  className="transition-colors hover:text-[#09090B] dark:hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#09090B]/60 transition-colors hover:text-[#09090B] dark:text-white/55 dark:hover:text-white"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
            </button>

            <button
              type="button"
              onClick={onSignIn}
              className="cursor-pointer text-xs font-medium text-[#09090B]/60 transition-colors hover:text-[#09090B] dark:text-white/55 dark:hover:text-white"
            >
              Sign In
            </button>

            <span className="text-xs text-[#09090B]/40 dark:text-white/35">© Day-2-Dech</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
