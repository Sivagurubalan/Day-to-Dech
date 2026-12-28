import React, {useMemo, useState} from 'react';
import {AlertCircle, ArrowLeft, Check, ExternalLink, Eye, EyeOff, Moon, Sun} from 'lucide-react';
import {useApp} from '../store/AppContext';
import {isEmbeddedWebView} from '../services/firebaseAuth';
import {GlassShardHero} from './glass/GlassShardHero';
import {WebsiteLanding} from './WebsiteLanding';
import {BrandCrest} from './ui';

type AuthMode = 'signin' | 'signup';

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  barClass: string;
} {
  if (!password) return {score: 0, label: '', barClass: ''};
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (password.length >= 12 || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return {score: 1, label: 'Weak', barClass: 'bg-red-500'};
  if (score === 2) return {score: 2, label: 'Fair', barClass: 'bg-amber-400'};
  if (score === 3) return {score: 3, label: 'Good', barClass: 'bg-white/75 dark:bg-white/75'};
  return {score: 4, label: 'Strong', barClass: 'bg-emerald-500'};
}

export function LoginDashboard() {
  const {resolvedTheme, setThemeMode, registerAccount, loginWithPassword, loginWithGoogle} =
    useApp();

  const [view, setView] = useState<'website' | 'auth' | 'shards'>('website');
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const isDark = resolvedTheme === 'dark';
  const inWebView = useMemo(() => isEmbeddedWebView(), []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters long.');
        return;
      }
      if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        setErrorMsg('Password must include at least one letter and one number.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please re-enter the same password.');
        return;
      }
      setBusy(true);
      const res = await registerAccount({name: cleanName, password, confirmPassword});
      setBusy(false);
      if (!res.ok) setErrorMsg(res.error || 'Could not create your account.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }
    setBusy(true);
    const res = await loginWithPassword({name: cleanName, password});
    setBusy(false);
    if (!res.ok) setErrorMsg(res.error || 'Incorrect name or password.');
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleBusy(true);
    const res = await loginWithGoogle();
    setGoogleBusy(false);
    if (!res.ok) setErrorMsg(res.error || 'Google sign-in could not be completed.');
  };

  const openAuth = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setConfirmPassword('');
    setView('auth');
    window.scrollTo({top: 0});
  };

  if (view === 'shards') {
    return (
      <GlassShardHero
        onOpenStudio={() => {
          openAuth('signin');
        }}
      />
    );
  }

  if (view === 'website') {
    return (
      <WebsiteLanding
        onSignIn={() => openAuth('signin')}
        onGetStarted={() => openAuth('signup')}
        onExplore3D={() => {
          setView('shards');
          window.scrollTo({top: 0});
        }}
      />
    );
  }

  return (
    <div className="dtd-ambient-canvas relative flex min-h-screen w-full flex-col justify-between overflow-hidden px-5 py-6 text-[#09090B] sm:px-10 sm:py-8 dark:text-white">
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.035) 0%, transparent 56%)'
            : 'radial-gradient(circle at 50% 42%, rgba(9,9,11,0.04) 0%, transparent 56%)',
        }}
      />

      {/* Top Bar: Official logo left, RETURN TO SHARDS pill + theme toggle right */}
      <header className="relative z-20 flex w-full items-center justify-between gap-4">
        <BrandCrest size="md" />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
            aria-label="Toggle color theme"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-black/10 bg-black/[0.03] text-[#09090B]/65 transition-colors hover:bg-black/[0.07] hover:text-[#09090B] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/60 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setView('website');
              window.scrollTo({top: 0});
            }}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-black/10 bg-black/[0.03] px-5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#09090B]/70 transition-colors hover:bg-black/[0.07] hover:text-[#09090B] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/65 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to website</span>
          </button>
        </div>
      </header>

      {/* Centered DECH. Glass Auth Card */}
      <main className="relative z-10 mx-auto my-8 flex w-full max-w-[460px] flex-1 items-center justify-center">
        <div className="dech-glass-card w-full rounded-[32px] border p-8 sm:p-10">
          <div className="mb-8 text-center">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#09090B] dark:text-white">
              {mode === 'signin' ? 'Welcome back' : 'Create Your Dech'}
            </h1>
            <p className="mt-2 text-sm text-[#09090B]/55 dark:text-white/45">
              {mode === 'signin'
                ? 'Enter your credentials to access your dech'
                : 'Choose a unique name and strong password for your workspace'}
            </p>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="mb-6 space-y-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              {errorMsg.toLowerCase().includes('pop-up') || errorMsg.toLowerCase().includes('popup') ? (
                <p className="pl-6 text-xs leading-relaxed text-[#09090B]/60 dark:text-white/55">
                  Allow pop-ups in your browser bar and retry, or sign in with your Name &amp; Password below.
                </p>
              ) : null}
            </div>
          ) : null}

          {inWebView ? (
            <div className="mb-5 rounded-2xl border border-black/10 bg-black/[0.03] px-4 py-3 text-xs leading-relaxed text-[#09090B]/70 dark:border-white/10 dark:bg-white/[0.04] dark:text-white/65">
              <p>
                In-app browsers often block Google sign-in. For the smoothest login, use your{' '}
                <span className="font-semibold text-[#09090B] dark:text-white">Name &amp; Password</span>{' '}
                below or open this site in Chrome/Safari.
              </p>
              <a
                href={typeof window !== 'undefined' ? window.location.origin : 'https://day-2-dech.onrender.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#09090B] underline-offset-4 hover:underline dark:text-white"
              >
                <span>Open in browser</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : null}

          {/* Primary Google Sign-In Button at top (matches DECH Auth Studio) */}
          <button
            type="button"
            className="gsi-material-button dech-shimmer-btn"
            onClick={() => void handleGoogleSignIn()}
            disabled={googleBusy || busy}
          >
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{display: 'block'}}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span>{googleBusy ? 'Connecting to Google…' : 'Sign in with Google'}</span>
            </div>
          </button>

          <div className="my-7 flex items-center gap-4">
            <div className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.07]" />
            <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#09090B]/35 dark:text-white/30">
              or with account
            </span>
            <div className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.07]" />
          </div>

          <form key={mode} onSubmit={(e) => void handleSubmit(e)} className="dtd-enter space-y-5">
            <div>
              <label
                htmlFor="auth-name"
                className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#09090B]/55 dark:text-white/40"
              >
                Account Name
              </label>
              <input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="username"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="dech-input h-12 w-full rounded-2xl px-4 text-sm placeholder:text-[#09090B]/30 dark:placeholder:text-white/25"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#09090B]/55 dark:text-white/40"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={mode === 'signup' ? 8 : 1}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Create a strong password' : '••••••••'}
                  className="dech-input h-12 w-full rounded-2xl pl-4 pr-12 text-sm placeholder:text-[#09090B]/30 dark:placeholder:text-white/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-[#09090B]/40 hover:text-[#09090B] dark:text-white/35 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {mode === 'signup' ? (
                <div className="mt-2.5 space-y-1.5">
                  {password.length > 0 ? (
                    <div className="flex items-center gap-2.5">
                      <div className="grid flex-1 grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1 rounded-full transition-colors ${
                              strength.score >= step
                                ? strength.barClass
                                : 'bg-black/10 dark:bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#09090B]/50 dark:text-white/45">
                        {strength.label}
                      </span>
                    </div>
                  ) : null}
                  <p className="text-[11px] text-[#09090B]/45 dark:text-white/35">
                    At least 8 characters including a letter and a number.
                  </p>
                </div>
              ) : null}
            </div>

            {mode === 'signup' ? (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#09090B]/55 dark:text-white/40"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    name="confirmPassword"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className={`dech-input h-12 w-full rounded-2xl pl-4 pr-12 text-sm placeholder:text-[#09090B]/30 dark:placeholder:text-white/25 ${
                      passwordsMismatch
                        ? 'border-red-500/60 focus:border-red-500'
                        : passwordsMatch
                          ? 'border-emerald-500/60 focus:border-emerald-500'
                          : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((s) => !s)}
                    aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-[#09090B]/40 hover:text-[#09090B] dark:text-white/35 dark:hover:text-white"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordsMatch ? (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    Passwords match
                  </p>
                ) : passwordsMismatch ? (
                  <p className="mt-1.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                    Passwords do not match
                  </p>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy || googleBusy}
              className="mt-2 flex h-12 w-full cursor-pointer items-center justify-center rounded-2xl border border-black/15 bg-black/[0.06] text-xs font-bold uppercase tracking-[0.18em] text-[#09090B] transition-all hover:bg-[#09090B] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.07] dark:text-white dark:hover:bg-white dark:hover:text-[#09090B]"
            >
              {busy
                ? mode === 'signup'
                  ? 'Creating Your Dech…'
                  : 'Signing In…'
                : mode === 'signup'
                  ? 'Create Your Dech'
                  : 'Sign In'}
            </button>
          </form>

          <p className="mt-7 text-center text-xs text-[#09090B]/50 dark:text-white/40">
            {mode === 'signin' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="cursor-pointer font-semibold text-[#09090B] underline-offset-4 hover:underline dark:text-white"
                >
                  Create Your Dech
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="cursor-pointer font-semibold text-[#09090B] underline-offset-4 hover:underline dark:text-white"
                >
                  Sign In
                </button>
              </>
            )}
          </p>
        </div>
      </main>

      {/* Quiet bottom links */}
      <footer className="relative z-10 flex items-center justify-center gap-6 text-[10px] font-medium uppercase tracking-[0.2em] text-[#09090B]/35 dark:text-white/30">
        <span>Terms</span>
        <span aria-hidden="true">·</span>
        <span>Privacy</span>
        <span aria-hidden="true">·</span>
        <span>Secure Workspace</span>
      </footer>
    </div>
  );
}
