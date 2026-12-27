import React, {useMemo, useRef, useState} from 'react';
import {AlertCircle, Check, Eye, EyeOff, Moon, ShieldCheck, Sun} from 'lucide-react';
import {useApp} from '../store/AppContext';
import {BRAND_LOGO_LIGHT, BRAND_LOGO_DARK} from './ui';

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

  if (score <= 1) return {score: 1, label: 'Weak', barClass: 'bg-[#DC2626] dark:bg-[#EF4444]'};
  if (score === 2) return {score: 2, label: 'Fair', barClass: 'bg-[#D97706] dark:bg-[#F59E0B]'};
  if (score === 3) return {score: 3, label: 'Good', barClass: 'bg-[#2563EB] dark:bg-[#3B82F6]'};
  return {score: 4, label: 'Strong', barClass: 'bg-[#16A34A] dark:bg-[#22C55E]'};
}

export function LoginDashboard() {
  const {resolvedTheme, setThemeMode, registerAccount, loginWithPassword, loginWithGoogle} =
    useApp();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tilt, setTilt] = useState({rx: 0, ry: 0});
  const cardRef = useRef<HTMLDivElement | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const isDark = resolvedTheme === 'dark';

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setConfirmPassword('');
  };

  const handleCardMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({rx: -y * 5, ry: x * 5});
  };

  const handleCardLeave = () => setTilt({rx: 0, ry: 0});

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
      const res = await registerAccount({
        name: cleanName,
        password,
        confirmPassword,
      });
      setBusy(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not create your account.');
      }
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }
    setBusy(true);
    const res = await loginWithPassword({name: cleanName, password});
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Incorrect name or password.');
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleBusy(true);
    const res = await loginWithGoogle();
    setGoogleBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Google sign-in could not be completed.');
    }
  };

  return (
    <div className="dtd-ambient-canvas relative min-h-screen w-full overflow-hidden text-[#0F172A] dark:text-[#F1F5F9] flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 scene-3d">
      {/* Stitch 3D Floating Ambient Geometry Planes */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden scene-3d">
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#2563EB]/12 blur-3xl animate-float-3d dark:bg-[#3B82F6]/14" />
        <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#0D9488]/12 blur-3xl animate-float-3d-rev dark:bg-[#14B8A6]/12" />
        <div className="hidden lg:block absolute top-1/4 left-12 h-36 w-36 rounded-xl border border-[#E2E8F0]/80 bg-white/35 backdrop-blur-md animate-float-3d dark:border-[#1E293B]/80 dark:bg-[#121826]/35" />
        <div className="hidden lg:block absolute bottom-1/4 right-14 h-28 w-44 rounded-xl border border-[#0D9488]/25 bg-white/30 backdrop-blur-md animate-float-3d-rev dark:border-[#14B8A6]/25 dark:bg-[#121826]/30" />
      </div>

      {/* Top Bar: Brand Identity + Theme Switch */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="h-9 w-9 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E293B] dark:bg-[#121826]">
            <img
              src={isDark ? BRAND_LOGO_DARK : BRAND_LOGO_LIGHT}
              alt="Day-to-Dech"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            Day-to-Dech
          </span>
        </div>

        <button
          type="button"
          onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
          aria-label="Toggle color theme"
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white/90 px-3.5 text-xs font-semibold text-[#0F172A] shadow-xs backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[#2563EB]/40 dark:border-[#1E293B] dark:bg-[#121826]/90 dark:text-[#F1F5F9] dark:hover:border-[#3B82F6]/50"
        >
          {isDark ? (
            <>
              <Sun className="h-4 w-4 text-[#F59E0B]" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 text-[#2563EB]" />
              <span>Dark</span>
            </>
          )}
        </button>
      </header>

      {/* Main Split Desktop / Centered 3D Tilt Liquid Glass Auth Card */}
      <main className="relative z-10 mx-auto my-8 grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Left Editorial Overview (Desktop) */}
        <section className="hidden lg:col-span-6 lg:flex lg:flex-col lg:justify-center lg:pr-6">
          <div className="mb-4 h-1 w-12 rounded-full bg-[#2563EB] dark:bg-[#3B82F6]" />
          <h1 className="font-display max-w-xl text-4xl font-bold leading-[1.12] tracking-[-0.025em] text-[#0F172A] [text-wrap:balance] dark:text-[#F1F5F9]">
            One clear workspace for your day, mail, and local briefing.
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Track focus blocks and reminders, keep important messages locked behind a personal PIN,
            and review live neighborhood updates with precision GPS accuracy.
          </p>

          <dl className="mt-8 grid max-w-lg grid-cols-1 gap-5 border-t border-[#E2E8F0] pt-6 text-sm dark:border-[#1E293B]">
            <div>
              <dt className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Private Account Credentials
              </dt>
              <dd className="mt-0.5 text-[#475569] dark:text-[#94A3B8]">
                Create an account with your name and password, saved privately as a salted hash in
                the server database.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Stays Signed In Until Logout
              </dt>
              <dd className="mt-0.5 text-[#475569] dark:text-[#94A3B8]">
                Your session stays active across refreshes and restarts until you explicitly sign
                out in Settings.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Protected Email Vault
              </dt>
              <dd className="mt-0.5 text-[#475569] dark:text-[#94A3B8]">
                Bills, client threads, and health notices stay organized behind your private PIN.
              </dd>
            </div>
          </dl>
        </section>

        {/* Right 3D Liquid Glass Auth Card */}
        <section className="flex w-full justify-center lg:col-span-6 lg:justify-end scene-3d">
          <div
            ref={cardRef}
            onMouseMove={handleCardMove}
            onMouseLeave={handleCardLeave}
            style={{
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
            className="liquid-glass tilt-card-3d w-full max-w-[440px] rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 dark:border-[#1E293B]"
          >
            <div className="mb-6 layer-z-12">
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#0F172A] [text-wrap:balance] dark:text-[#F1F5F9]">
                {mode === 'signin' ? 'Welcome to Day-to-Dech' : 'Create your account'}
              </h2>
              <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">
                {mode === 'signin'
                  ? 'Enter your account name and password, or continue with Google.'
                  : 'Choose a unique name and strong password to keep your workspace private.'}
              </p>
            </div>

            {/* Segmented Mode Tabs */}
            <div
              role="tablist"
              aria-label="Account access mode"
              className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 dark:border-[#1E293B] dark:bg-[#090D16]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition-all whitespace-nowrap ${
                  mode === 'signin'
                    ? 'bg-[#2563EB] text-white shadow-xs dark:bg-[#3B82F6]'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition-all whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-[#2563EB] text-white shadow-xs dark:bg-[#3B82F6]'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Create account
              </button>
            </div>

            {errorMsg ? (
              <div
                role="alert"
                className="mb-5 space-y-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/8 px-3.5 py-2.5 text-sm text-[#DC2626] dark:border-[#EF4444]/40 dark:bg-[#EF4444]/12 dark:text-[#EF4444]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                {errorMsg.toLowerCase().includes('pop-up') || errorMsg.toLowerCase().includes('popup') ? (
                  <p className="pl-6 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                    Click the pop-up blocked icon in your browser&apos;s address bar, select{' '}
                    <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Always allow pop-ups</span>, and try again — or open this app in its own browser tab, or sign in with your Name &amp; Password below.
                  </p>
                ) : null}
              </div>
            ) : null}

            <form
              key={mode}
              onSubmit={(e) => void handleSubmit(e)}
              className="animate-tab-flip-3d space-y-4 layer-z-12"
            >
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                >
                  Name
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
                  className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9] dark:placeholder:text-[#64748B] dark:focus:border-[#3B82F6] dark:focus:bg-[#121826] dark:focus:ring-[#3B82F6]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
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
                    placeholder={mode === 'signup' ? 'Create a strong password' : 'Enter your password'}
                    className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#F1F5F9] dark:placeholder:text-[#64748B] dark:focus:border-[#3B82F6] dark:focus:bg-[#121826] dark:focus:ring-[#3B82F6]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {mode === 'signup' ? (
                  <div className="mt-2 space-y-1.5">
                    {password.length > 0 ? (
                      <div className="flex items-center gap-2">
                        <div className="grid flex-1 grid-cols-4 gap-1">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`h-1.5 rounded-full transition-colors ${
                                strength.score >= step
                                  ? strength.barClass
                                  : 'bg-[#E2E8F0] dark:bg-[#1E293B]'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="font-mono-num text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                          {strength.label}
                        </span>
                      </div>
                    ) : null}
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Use at least 8 characters with at least one letter and one number.
                    </p>
                  </div>
                ) : null}
              </div>

              {mode === 'signup' ? (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                  >
                    Re-enter password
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
                      className={`h-11 w-full rounded-lg border bg-[#F8FAFC] pl-3.5 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#090D16] dark:text-[#F1F5F9] dark:placeholder:text-[#64748B] dark:focus:bg-[#121826] ${
                        passwordsMismatch
                          ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20 dark:border-[#EF4444] dark:focus:border-[#EF4444] dark:focus:ring-[#EF4444]/20'
                          : passwordsMatch
                            ? 'border-[#16A34A] focus:border-[#16A34A] focus:ring-[#16A34A]/20 dark:border-[#22C55E] dark:focus:border-[#22C55E] dark:focus:ring-[#22C55E]/20'
                            : 'border-[#E2E8F0] focus:border-[#2563EB] focus:ring-[#2563EB]/20 dark:border-[#1E293B] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((s) => !s)}
                      aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {passwordsMatch ? (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[#16A34A] dark:text-[#22C55E]">
                      <Check className="h-3.5 w-3.5" />
                      Passwords match
                    </p>
                  ) : passwordsMismatch ? (
                    <p className="mt-1.5 text-[11px] font-medium text-[#DC2626] dark:text-[#EF4444]">
                      Passwords do not match
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16]/70 dark:text-[#94A3B8]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#22C55E]" />
                  <span>Remembered login · Stays signed in until logout in Settings</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="mt-1 flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#2563EB] text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              >
                {busy
                  ? mode === 'signup'
                    ? 'Creating account…'
                    : 'Signing in…'
                  : mode === 'signup'
                    ? 'Create account & launch'
                    : 'Sign in to workspace'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-[#475569] dark:text-[#94A3B8]">
              <div className="h-px flex-1 bg-[#E2E8F0] dark:bg-[#1E293B]" />
              <span>or</span>
              <div className="h-px flex-1 bg-[#E2E8F0] dark:bg-[#1E293B]" />
            </div>

            {/* Official Google Sign-In Material Button */}
            <button
              type="button"
              className="gsi-material-button"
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
                <span>{googleBusy ? 'Connecting to Google...' : 'Sign in with Google'}</span>
              </div>
            </button>

            <p className="mt-5 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
              {mode === 'signin' ? (
                <>
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="cursor-pointer font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="cursor-pointer font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
        <span>Day-to-Dech · Private workspace</span>
        <span>Credentials saved securely on server · Stay signed in until logout in Settings</span>
      </footer>
    </div>
  );
}
