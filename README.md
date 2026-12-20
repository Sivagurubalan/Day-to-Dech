# Day-to-Dech — One Life, One Ecosystem

**Day-to-Dech** is a privacy-first personal operating system built with **React Native + Expo** (Web & Capacitor Android APK/AAB), **Fastify + Prisma**, and **Supabase Auth / PostgreSQL (RLS)**. It unifies secure authentication, daily focus sessions, habit tracking, local & district journal news, PIN-protected email triage, everyday utilities, an AI assistant (**Your Companion**), and offline-first cloud synchronization inside a responsive glassmorphism interface.

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [End-to-End Application Workflows](#end-to-end-application-workflows)
   - [1. Authentication, Google Sign-In & Verification Workflow](#1-authentication-google-sign-in--verification-workflow)
   - [2. Six-Tab Navigation & Screen Map](#2-six-tab-navigation--screen-map)
   - [3. Privacy Email Vault & Inbox Triage Workflow](#3-privacy-email-vault--inbox-triage-workflow)
   - [4. Location, District News Journal & Page-Turner Workflow](#4-location-district-news-journal--page-turner-workflow)
   - [5. Alerts Escalation & Mobile SMS Notification Workflow](#5-alerts-escalation--mobile-sms-notification-workflow)
   - [6. Offline-First Queue, Sync & Backup Workflow](#6-offline-first-queue-sync--backup-workflow)
3. [Project Structure](#project-structure)
4. [Backend API Reference](#backend-api-reference)
5. [Environment Configuration & Setup](#environment-configuration--setup)
6. [Running Locally & Building Android APK / AAB](#running-locally--building-android-apk--aab)
7. [Security & Privacy Model](#security--privacy-model)

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Day-to-Dech Client (Web & Capacitor Android APK)"]
        Login["LoginDashboardScreen\n(Google OAuth · Email OTP · Mobile OTP)"]
        Tabs["NavigationShell (Glassmorphism Dock)\nHome · Inbox · Queries · Companion · Alerts · Services"]
        Store["Zustand Store + Offline Queue\n(AsyncStorage / Capacitor Preferences)"]
        Native["Capacitor Plugins\nBiometricPrompt · Camera · Geolocation · Push · Share"]
    end

    subgraph API["Fastify Backend API (apps/api :4000)"]
        Auth["Auth & Security Engine\nPKCE OAuth · Email OTP · SMS OTP · JWT Refresh"]
        Sync["Last-Write-Wins Sync & Backups\nSHA-256 Verification · Conflict Resolution"]
        AIProxy["AI Companion Proxy (/v1/companion/ask)"]
        Notify["Notification & Twilio SMS Dispatcher"]
    end

    subgraph Cloud["Cloud Infrastructure"]
        Supa["Supabase\nAuth (Google / Email / Phone) + PostgreSQL RLS"]
        Resend["Resend / SMTP\n(Verification Emails & Recovery)"]
        Twilio["Twilio SMS\n(OTP & Focus Task Alerts)"]
        OpenAI["OpenAI API\n(gpt-4o-mini / gpt-4.1-mini)"]
    end

    Login --> Store
    Tabs --> Store
    Store --> Native
    Client -->|"HTTPS / REST + Bearer JWT"| API
    Auth --> Supa
    Auth --> Resend
    Auth --> Twilio
    Notify --> Twilio
    Sync --> Supa
    AIProxy --> OpenAI
```

---

## End-to-End Application Workflows

### 1. Authentication, Google Sign-In & Verification Workflow

Day-to-Dech enforces server-verified identity before unlocking the workspace. Users can authenticate through three channels:

```mermaid
sequenceDiagram
    actor User
    participant UI as LoginDashboardScreen
    participant API as Fastify Backend (/v1/auth/*)
    participant Auth as Supabase / Google / Email

    alt Continue with Google (OAuth 2.0 PKCE)
        User->>UI: Tap "Continue with Google"
        UI->>API: POST /v1/auth/google/start (validated redirectTo)
        API-->>UI: Google/Supabase OAuth URL + CSRF state
        UI->>Auth: Google Account Picker & Consent
        Auth-->>UI: Redirect back (?code & state or daytodech://auth/callback)
        UI->>API: POST /v1/auth/google/callback
        API->>Auth: Server-side token exchange & verify email_verified = true
        API->>API: Upsert User (no duplicates), update lastLoginAt
        API-->>UI: Signed AuthSession (accessToken + refreshToken)
    else Email & Password + Ownership Verification
        User->>UI: Enter Name, Email & Password -> Register
        UI->>API: POST /v1/auth/register (format + MX domain check)
        API->>Auth: Send 6-digit OTP & verification link (60s cooldown)
        API-->>UI: 201 { pendingVerification: true } (no session tokens yet)
        User->>UI: Enter 6-digit OTP (or click verification link)
        UI->>API: POST /v1/auth/email/verify
        API-->>UI: Activate User (emailVerified = true) + AuthSession
    else Mobile Number + Strict SMS OTP
        User->>UI: Enter Phone Number (+country code)
        UI->>API: POST /v1/auth/otp-request
        API->>Auth: Dispatch 6-digit SMS OTP (Supabase or Twilio)
        User->>UI: Enter SMS OTP
        UI->>API: POST /v1/auth/otp-verify
        API-->>UI: Verify code & issue AuthSession
    end
```

**Built-in safeguards:**
- Unverified email accounts receive `403 EMAIL_NOT_VERIFIED` if attempting to log in or access protected endpoints.
- Resending verification emails enforces a 60-second cooldown (`429 VERIFICATION_COOLDOWN`) and rate limiting.
- OAuth redirect targets are strictly validated against an origin allowlist (`http://localhost:*`, `https://localhost*`, `daytodech://auth/callback`, and `ALLOWED_OAUTH_REDIRECTS`).
- Google-only users requesting Forgot Password are informed clearly that their account is managed by Google authentication.

---

### 2. Six-Tab Navigation & Screen Map

All core daily workflows live inside the persistent floating glassmorphism bottom dock (`Navigation.tsx`), with lazy-loaded secondary modules and Android hardware back-button support:

```mermaid
flowchart TD
    AuthGate{Authenticated?} -->|No| Login["LoginDashboardScreen\n(Google OAuth · Email Verify · Mobile OTP)"]
    AuthGate -->|Yes + App Lock| Biometric["Biometric / Vault PIN Gate"]
    AuthGate -->|Unlocked| Shell["NavigationShell (Bottom Dock)"]

    Shell --> Tab1["1. Home (TodayScreen)\nFocus Stopwatch · Morning Reflections · Local News Cards · Quick Habits"]
    Shell --> Tab2["2. Inbox (InboxScreen)\nEmail Vault Lock · Important Highlight · Auto Categories"]
    Shell --> Tab3["3. Queries (QueriesScreen)\nEmail Search & Category Filter · Confidence Triage"]
    Shell --> Tab4["4. Companion (CompanionScreen)\nYour Companion AI Chat · Context-Aware Suggestions"]
    Shell --> Tab5["5. Alerts (AlertsScreen)\nDone / Snooze / Skip · Escalation Rules · Mobile SMS Dispatch"]
    Shell --> Tab6["6. Services (ServicesScreen)\nDaily Utility Shortcuts · Saved Address & Tools (Last Dock Tab)"]

    Tab1 -->|Header / Quick Cards| Sub1["HabitsScreen · InsightsScreen · SettingsScreen"]
    Tab1 -->|Tap News Card| Reader["JournalNewsReader + JournalPageTurner\n(Interactive Page-Turn & Custom Reference Photo)"]
```

---

### 3. Privacy Email Vault & Inbox Triage Workflow

- Protected by **Email Vault (`EmailVaultGate`)**, locked behind a salted SHA-256 PIN (`2468` default, customizable in **Settings**).
- Incoming mail is categorized automatically via stable keys (`utility_bills`, `client_threads`, `newsletters`, `needs_review`, plus custom user-renamed categories) with `isImportant` priority tagging and fast query filtering inside **QueriesScreen**.
- Syncing with backend API (`POST /v1/inbox/:userId/sync`, `/rename`) honors JWT ownership isolation (`403` on cross-account access).

---

### 4. Location, District News Journal & Page-Turner Workflow

- Users can grant GPS access (`navigator.geolocation` / Capacitor permissions) or enter a structured address (**Street, Neighborhood, City, District, State**) remembered across sessions.
- **TodayScreen** generates **Nearby** and **District** news cards (`localNews`) enriched with user-saved reference imagery (`pickOrCaptureReferencePhoto` via Camera or Gallery) and opens an animated page-turning article reader (`JournalNewsReader` + `JournalPageTurner`).
- Light and Dark themes pair with dynamic interactive parallax backdrops (`InteractiveBackdrop`: `hybrid`, `laptop`, `nature`, `minimal`).

---

### 5. Alerts Escalation & Mobile SMS Notification Workflow

```mermaid
flowchart LR
    Trigger["Reminder Due\n(Critical / Important / Routine)"] --> Action{User Response}
    Action -->|Done| Log["Log Adherence & Streak"]
    Action -->|Snooze| Defer["Snooze +15m\n(Reset Escalation Timer)"]
    Action -->|Skip| Reason["Capture Skip Reason"]
    Trigger -->|No Response Within 2m| Nudge["Escalation Level 1\nSecond Audible/Push Nudge"]
    Nudge -->|Critical & Unacknowledged| Caregiver["Escalation Level 2\nNotify Trusted Caregiver / Saved Mobile Number"]
```

- Quiet hours respect user schedules (`start` – `end`) with optional `criticalBypass`.
- Focus-task reminders and saved home addresses can be dispatched directly to the user's verified mobile number (`POST /v1/messages/:userId/notify-mobile`).

---

### 6. Offline-First Queue, Sync & Backup Workflow

```mermaid
flowchart LR
    Edit["User Action / Note / Draft"] -->|Online| Push["POST /v1/sync/:userId/push\n(Last-Write-Wins Timestamp Check)"]
    Edit -->|Offline| Queue["Buffered in syncQueue + Local Storage\n(Auto-Saved Drafts Preserved)"]
    Queue -->|Network Reconnect| Flush["Auto-Flush Queue via resilientFetch"]
    Flush --> Push
    Backup["Manual / Scheduled Backup"] -->|"SHA-256 Checksum"| CloudBak["POST /v1/backups/:userId\nConfirmed Only After Server Receipt"]
```

---

## Project Structure

```text
.
├── apps/
│   ├── api/                        # Fastify backend server (Node.js + TypeScript)
│   │   ├── prisma/schema.prisma    # PostgreSQL database models (Users, Sessions, Backups, OTPs)
│   │   └── src/
│   │       ├── index.ts            # API routes, rate limiting, OAuth & sync endpoints
│   │       ├── auth.ts             # scrypt hashing, JWT signing, session & verified-email guard
│   │       ├── supabaseAuth.ts     # Supabase OAuth PKCE, Email OTP, Recovery & Phone adapter
│   │       ├── emailVerification.ts# Strict email format/MX validator & Resend mailer
│   │       ├── sms.ts              # Phone normalization & Twilio SMS dispatcher
│   │       ├── push.ts             # Notification & push alert helper
│   │       └── localFallbackDb.ts  # Local JSON store fallback when DATABASE_URL is omitted
│   └── mobile/                     # Expo + React Native app (Web + Capacitor Android)
│       ├── App.tsx                 # Theme, error boundary, OAuth redirect & Android deep links
│       ├── capacitor.config.ts     # Android app config (com.daytodech.app, daytodech:// scheme)
│       ├── android/                # Native Capacitor Android Studio Gradle project
│       └── src/
│           ├── components/         # Glassmorphism UI, EmailVaultGate, Backdrop, NewsReader
│           ├── navigation/         # 6-tab dock, lazy routes, Android back & deep links
│           ├── screens/            # LoginDashboard, Today, Inbox, Queries, Companion, Alerts, Services, Habits, Insights, Settings
│           ├── services/           # apiSync, capacitorBridge, companionAi, locationNews, nativeStorage, network, notifications
│           └── store/useAppStore.ts# Persistent Zustand state, offline queue & auth actions
└── packages/
    └── shared/                     # Shared TypeScript domain types, light/dark tokens, insights & taxonomy
```

---

## Backend API Reference

| Category | Method & Endpoint | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Server health + configured provider flags |
| **Providers** | `GET /v1/auth/providers` | Live Google, Email & Phone provider readiness |
| **Google OAuth** | `POST /v1/auth/google/start` | Validate `redirectTo`, create PKCE + CSRF state URL |
| **Google OAuth** | `POST /v1/auth/google/callback` | Exchange code/token server-side, upsert user & issue session |
| **Email Auth** | `POST /v1/auth/register` | Validate email/MX, create unverified user & send OTP/link |
| **Email Auth** | `POST /v1/auth/email/verify` | Verify 6-digit email OTP & activate user session |
| **Email Auth** | `POST /v1/auth/email/verify-token` | Verify link token / `token_hash` & activate user session |
| **Email Auth** | `POST /v1/auth/email/resend` | Resend email verification (enforces 60s cooldown) |
| **Login / Session** | `POST /v1/auth/login` | Email + password login (blocks unverified & Google-only users) |
| **Login / Session** | `POST /v1/auth/refresh` / `/logout` | Rotate refresh tokens or revoke active session |
| **Login / Session** | `GET /v1/auth/me` | Return authenticated user profile & session expiration |
| **Password Recovery** | `POST /v1/auth/reset-request` / `/reset-confirm` | Send recovery OTP/link, reset password & revoke old sessions |
| **Mobile OTP** | `POST /v1/auth/otp-request` / `/otp-verify` | Send & strictly verify SMS OTP via Supabase or Twilio |
| **Inbox & Mail** | `GET /v1/inbox/:userId`, `POST .../sync`, `.../rename` | Isolated mailbox categories & sync |
| **Sync & Backup** | `POST /v1/sync/:userId/push`, `GET .../pull` | Last-write-wins offline mutation sync |
| **Sync & Backup** | `POST /v1/backups/:userId`, `GET .../latest` | Verified cloud backup snapshots with SHA-256 checksum |
| **Notifications** | `GET /v1/notifications/:userId`, `POST .../notify-mobile` | Alert history + Twilio SMS dispatch for focus/address |
| **AI Companion** | `POST /v1/companion/ask` | Backend-proxied OpenAI assistant endpoint |

---

## Environment Configuration & Setup

### 1. Backend API ([apps/api/.env.example](file:///e:/orynex/stuff%20creations/routine/apps/api/.env.example))
Copy `apps/api/.env.example` to `apps/api/.env.local` (never commit `.env.local`) and fill in your credentials:
- **Required for Auth & Cloud Sync**: `AUTH_JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (and `DATABASE_URL` when using Postgres directly instead of `.local-db.json`).
- **Google OAuth**: Enable **Google** inside **Supabase Dashboard → Authentication → Providers → Google** and add redirect URLs (`http://localhost:8081`, `daytodech://auth/callback`), or supply `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env.local`.
- **Email Verification**: Enable **Confirm email** in Supabase Auth Email settings, or set `RESEND_API_KEY` + `EMAIL_FROM` in `apps/api/.env.local`.
- **Mobile SMS OTP**: Configure Twilio inside **Supabase Dashboard → Authentication → Providers → Phone**, or set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` in `apps/api/.env.local`.
- **AI Companion**: Set `OPENAI_API_KEY` in `apps/api/.env.local` (kept strictly server-side).

### 2. Mobile / Web Client (`apps/mobile/.env.local`)
```env
EXPO_PUBLIC_API_URL=http://localhost:4000
```
*(Never place private API keys or client secrets inside `apps/mobile/.env.local`.)*

---

## Running Locally & Building Android APK / AAB

```bash
# 1. Install workspace dependencies (root)
npm install

# 2. Generate Prisma client (inside apps/api)
npm run db:generate

# 3. Start Fastify backend API (port 4000)
npm run api

# 4. Start Expo web/mobile app (port 8081)
npm run web
```

### Android APK / Google Play AAB Build
```bash
cd apps/mobile

# Export production web bundle and sync into Capacitor Android
npm run build:web
npm run cap:sync

# Build debug APK or release APK / AAB (configure keystore.properties from keystore.properties.example first)
cd android
./gradlew assembleDebug
./gradlew assembleRelease
./gradlew bundleRelease
```

---

## Security & Privacy Model
- **Zero Frontend Secrets**: OpenAI, Google OAuth secrets, Resend, Twilio, and Supabase service-role credentials stay exclusively on the backend or inside Supabase Auth.
- **Row Level Security (RLS)**: Supabase tables (`profiles`, `user_settings`, `routine_sync_records`, `backup_snapshots`, `mobile_alerts`, etc.) restrict access strictly to `(select auth.uid()) = user_id`.
- **Rate Limiting & Session Hygiene**: Authentication and email/OTP endpoints use sliding-window rate limits, scrypt password hashes, single-use OAuth CSRF states, and full session revocation on logout or password reset.
