import {initializeApp, getApps} from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const BASIC_SIGN_IN_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

export const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

const PENDING_GMAIL_REDIRECT_KEY = 'dtd_pending_gmail_redirect';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Explicitly persist Google login across reloads, closed tabs, and browser restarts
// inside Firebase's secure IndexedDB storage until the user signs out in Settings.
const persistenceReady = setPersistence(auth, browserLocalPersistence).catch(() => {
  // Browser may block IndexedDB in strict private mode; server HttpOnly cookie acts as backup
});

// Basic sign-in requests only profile + email so regular app login never hits
// Google's restricted Gmail scope verification wall.
const provider = new GoogleAuthProvider();
for (const scope of BASIC_SIGN_IN_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({prompt: 'select_account'});

// Short-lived Google OAuth access token stays strictly in memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedGmailEmail: string | null = null;
let isSigningIn = false;

export type GoogleAuthResult =
  | {redirected: true}
  | {
      redirected: false;
      user: User;
      accessToken: string | null;
      idToken: string;
    };

export type GmailConnectResult =
  | {redirected: true}
  | {
      redirected: false;
      email: string;
      accessToken: string;
      idToken: string;
      name: string | null;
    };

function isInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Detects embedded Android WebView, iOS WKWebView, and in-app browsers where
 * popup child windows (`window.opener`) break or cannot return OAuth tokens.
 */
export function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAndroidWebView =
    /\bwv\b/i.test(ua) || (/Android/i.test(ua) && /Version\/\d+\.\d+/i.test(ua) && /Chrome\//i.test(ua));
  const isIosWebView =
    /(iPhone|iPod|iPad)/i.test(ua) && /AppleWebKit/i.test(ua) && !/Safari/i.test(ua);
  const isKnownWrapper =
    /\b(FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|MicroMessenger|WebView)\b/i.test(ua);
  return isAndroidWebView || isIosWebView || isKnownWrapper;
}

/** Detects installed PWA standalone mode where popup windows are often detached. */
export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mediaMatch = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const iosStandalone = (window.navigator as Navigator & {standalone?: boolean}).standalone === true;
    return mediaMatch || iosStandalone;
  } catch {
    return false;
  }
}

function shouldPreferRedirectAuth(): boolean {
  if (isInIframe()) return false;
  return isEmbeddedWebView() || isStandaloneDisplayMode();
}

function isPopupUnsupportedError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as {code?: unknown}).code || '')
      : '';
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  );
}

export function consumePendingGmailRedirect(): boolean {
  try {
    if (window.sessionStorage.getItem(PENDING_GMAIL_REDIRECT_KEY) === '1') {
      window.sessionStorage.removeItem(PENDING_GMAIL_REDIRECT_KEY);
      return true;
    }
  } catch {
    // sessionStorage unavailable
  }
  return false;
}

export function initGoogleAuth(
  onAuthUser: (user: User, idToken: string, accessToken: string | null) => void | Promise<void>,
  onAuthEmpty: () => void | Promise<void>,
) {
  let active = true;
  let unsubscribe = () => {};

  void (async () => {
    await persistenceReady;
    if (!active) return;

    // Resolve any pending signInWithRedirect return (used by WebViews / standalone PWAs)
    try {
      const redirectResult = await getRedirectResult(auth);
      if (redirectResult && active) {
        const credential = GoogleAuthProvider.credentialFromResult(redirectResult);
        cachedAccessToken = credential?.accessToken ?? null;
        cachedGmailEmail = redirectResult.user.email ?? null;
        const idToken = await redirectResult.user.getIdToken();
        if (!active) return;
        await onAuthUser(redirectResult.user, idToken, cachedAccessToken);
      }
    } catch {
      // No pending redirect or redirect was cancelled
    }

    if (!active) return;

    unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!active) return;
      if (user) {
        if (!cachedAccessToken && isSigningIn) return;
        try {
          const idToken = await user.getIdToken();
          if (!active) return;
          await onAuthUser(user, idToken, cachedAccessToken);
        } catch {
          if (!active) return;
          await onAuthEmpty();
        }
      } else {
        cachedAccessToken = null;
        cachedGmailEmail = null;
        await onAuthEmpty();
      }
    });
  })();

  return () => {
    active = false;
    unsubscribe();
  };
}

export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  // In Android WebViews / standalone PWAs, popups break because child windows lose window.opener.
  // Use same-tab redirect flow so Google returns directly back to the site.
  if (shouldPreferRedirectAuth()) {
    isSigningIn = true;
    await signInWithRedirect(auth, provider);
    return {redirected: true};
  }

  // Call signInWithPopup synchronously in the click event turn (before any await)
  // so browsers do not lose user activation and throw auth/popup-blocked.
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    await persistenceReady;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const idToken = await result.user.getIdToken();
    cachedAccessToken = credential?.accessToken ?? null;
    cachedGmailEmail = result.user.email ?? null;
    return {
      redirected: false,
      user: result.user,
      accessToken: cachedAccessToken,
      idToken,
    };
  } catch (err) {
    if (!isInIframe() && isPopupUnsupportedError(err)) {
      await signInWithRedirect(auth, provider);
      return {redirected: true};
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

/**
 * Connect (or re-authorize) Gmail access strictly in memory.
 * Must be called from a direct user interaction (button click).
 */
export async function connectGmailAccess(preferredEmail?: string): Promise<GmailConnectResult> {
  const gmailProvider = new GoogleAuthProvider();
  for (const scope of OAUTH_SCOPES) {
    gmailProvider.addScope(scope);
  }
  gmailProvider.setCustomParameters({
    prompt: 'consent select_account',
    ...(preferredEmail ? {login_hint: preferredEmail} : {}),
  });

  if (shouldPreferRedirectAuth()) {
    try {
      window.sessionStorage.setItem(PENDING_GMAIL_REDIRECT_KEY, '1');
    } catch {
      // sessionStorage unavailable
    }
    isSigningIn = true;
    await signInWithRedirect(auth, gmailProvider);
    return {redirected: true};
  }

  // Call signInWithPopup synchronously before any await
  // so browsers preserve user gesture permission for the OAuth popup.
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, gmailProvider);
    await persistenceReady;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Gmail access permission. Please try again and allow Gmail read access.');
    }
    const idToken = await result.user.getIdToken();
    cachedAccessToken = credential.accessToken;
    cachedGmailEmail = result.user.email ?? preferredEmail ?? null;
    return {
      redirected: false,
      email: result.user.email || preferredEmail || 'Gmail account',
      accessToken: credential.accessToken,
      idToken,
      name: result.user.displayName ?? null,
    };
  } catch (err) {
    if (!isInIframe() && isPopupUnsupportedError(err)) {
      try {
        window.sessionStorage.setItem(PENDING_GMAIL_REDIRECT_KEY, '1');
      } catch {
        // sessionStorage unavailable
      }
      await signInWithRedirect(auth, gmailProvider);
      return {redirected: true};
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function refreshGoogleIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function getCachedGmailEmail(): string | null {
  return cachedGmailEmail;
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
  cachedGmailEmail = null;
}

export function formatGoogleAuthError(err: unknown, context: 'signin' | 'gmail'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as {code?: unknown}).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const combined = `${code} ${rawMessage}`.toLowerCase();

  if (
    combined.includes('disallowed_useragent') ||
    combined.includes('web-view') ||
    combined.includes('webview') ||
    (isEmbeddedWebView() && (code === 'auth/popup-closed-by-user' || combined.includes('cancelled')))
  ) {
    return context === 'gmail'
      ? 'Google blocks Gmail sign-in inside embedded in-app browsers. Open this site in Chrome or Safari to connect Gmail.'
      : 'Google blocks sign-in inside embedded in-app browsers. Sign in with your Name & Password below, or open this site in Chrome or Safari.';
  }

  if (
    combined.includes('access_denied') ||
    combined.includes('access-denied') ||
    combined.includes('verification')
  ) {
    if (context === 'gmail') {
      return `Google blocked Gmail access because project ${firebaseConfig.projectId} is in Testing mode (unverified). Add your Gmail address as a Test User in Google Cloud Console (Google Auth Platform → Audience → Test users), then try Connect Gmail again.`;
    }
    return `Google blocked sign-in because project ${firebaseConfig.projectId} is currently restricted to approved Test Users. Add your email under Test Users in Google Cloud Console or sign in with email and password.`;
  }

  if (code === 'auth/popup-blocked' || combined.includes('popup-blocked')) {
    return isInIframe()
      ? 'Browser blocked the Google sign-in popup inside this embedded preview. Allow pop-ups for this site in your browser address bar, or open the app in its own browser tab and try again.'
      : 'Browser blocked the Google sign-in popup. Please allow pop-ups for this site in your browser address bar and try again.';
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return context === 'gmail'
      ? 'Gmail connection popup was closed before permission was granted.'
      : 'Google sign-in popup was closed before finishing.';
  }

  if (code === 'auth/unauthorized-domain') {
    return `This domain is not yet authorized in Firebase Authentication for project ${firebaseConfig.projectId}.`;
  }

  if (rawMessage && !rawMessage.startsWith('Firebase:')) {
    return rawMessage;
  }

  return context === 'gmail'
    ? 'Gmail connection was cancelled or blocked. Please allow pop-ups and try again.'
    : 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.';
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  cachedGmailEmail = null;
  try {
    await auth.signOut();
  } catch {
    // Already signed out
  }
}
