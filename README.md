<p align="center">
  <img src="docs/assets/day-to-dech-hero.gif" alt="Day-to-Dech Animated Showcase" width="100%" />
</p>

<h1 align="center">Day-to-Dech — One Life, One Ecosystem</h1>
<p align="center">
  <strong>One environment, one solution application</strong> — Privacy-first routine workspace, verified auth, PIN-locked email triage, local district news reader, AI companion, and offline-first sync for Web & Android APK.
</p>

<p align="center">
  <a href="https://github.com/Sivagurubalan/Day-to-Dech/raw/main/releases/Day-to-Dech-release.apk">
    <img src="https://img.shields.io/badge/Official_Release_APK-Day--to--Dech_v0.2.0-2A5FE8?style=for-the-badge&logo=android&logoColor=white" alt="Download Official Day-to-Dech Release APK" />
  </a>
  &nbsp;
  <a href="https://github.com/Sivagurubalan/Day-to-Dech/releases/latest/download/Day-to-Dech-release.apk">
    <img src="https://img.shields.io/badge/Latest_Release_APK-Direct_Download-34D399?style=for-the-badge&logo=googleplay&logoColor=04140d" alt="Download Latest Release APK" />
  </a>
</p>

> **1-Click Official Android APK Download:**
> - **Official Signed Release APK (Recommended):** [Download `Day-to-Dech-release.apk`](https://github.com/Sivagurubalan/Day-to-Dech/raw/main/releases/Day-to-Dech-release.apk)
> - **GitHub Release Asset:** [Download `Day-to-Dech-release.apk` (v0.2.0)](https://github.com/Sivagurubalan/Day-to-Dech/releases/latest/download/Day-to-Dech-release.apk)
> - **Play Store & Signing Guide:** [docs/PLAY_STORE_RELEASE.md](docs/PLAY_STORE_RELEASE.md) · **Privacy Policy:** [docs/PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md)

---

## Why Day-to-Dech?

Day-to-Dech replaces fragmented habit trackers, notes apps, email alerts, local news feeds, and reminder tools with one cohesive, glassmorphism workspace backed by **React Native + Expo**, **Capacitor Android**, **Fastify**, and **Supabase (Auth + PostgreSQL RLS)**.

- **Verified Entry Only**: Login via Email + strict 6-digit ownership verification (OTP or email link) or Mobile SMS OTP, with full Forgot Password recovery.
- **Calm Glassmorphism UX**: Frosted translucent cards, Light & Dark themes, scenic interactive backdrops (*Studio*, *Laptop*, *Nature*, *Clean*), and smooth directional screen transitions.
- **Zero-Loss Offline Sync**: Changes buffer locally in device storage and auto-sync when connectivity returns via Last-Write-Wins conflict resolution and SHA-256 cloud backups.

---

## Animated Workflow Pipeline

<p align="center">
  <img src="docs/assets/day-to-dech-workflows.gif" alt="Day-to-Dech End-to-End Workflows" width="100%" />
</p>

---

## How Everything Works (Step-by-Step Workflows)

### 1. Authentication & Email Verification Workflow

Every user must verify ownership of their email or phone number before any protected routine, inbox, or cloud backup data can be unlocked.

```mermaid
sequenceDiagram
    actor User
    participant App as LoginDashboardScreen
    participant API as Fastify API (/v1/auth/*)
    participant Cloud as Supabase Auth / Email / Twilio

    alt Email & Password Registration
        User->>App: Enter Name, Email & Password
        App->>API: POST /v1/auth/register (format + DNS MX check)
        API->>Cloud: Send 6-digit OTP & verification link (60s cooldown)
        API-->>App: 201 { pendingVerification: true } (no session tokens yet)
        User->>App: Enter 6-digit Email OTP (or open link)
        App->>API: POST /v1/auth/email/verify
        API-->>App: Activate emailVerified = true + Issue JWT Session
    else Mobile Number + SMS OTP
        User->>App: Enter Mobile Number (+country code)
        App->>API: POST /v1/auth/otp-request
        API->>Cloud: Send 6-digit SMS OTP (Supabase or Twilio)
        User->>App: Enter 6-digit SMS Code
        App->>API: POST /v1/auth/otp-verify
        API-->>App: Confirm OTP + Issue JWT Session
    end
```

**Security guarantees built into this flow:**
- **No Unverified Entry**: Unverified logins return `403 EMAIL_NOT_VERIFIED` and route the user back to the verification screen.
- **Abuse & Brute-Force Protection**: Sliding-window rate limits, 60-second resend cooldown (`429 VERIFICATION_COOLDOWN`), 15-minute token expiry, and max 5 OTP attempts per challenge.
- **Password Recovery**: `POST /v1/auth/reset-request` & `POST /v1/auth/reset-confirm` invalidate every previous active refresh session once a new password is saved.

---

### 2. Six-Tab Navigation & Screen Workflow

After verification (and optional biometric / Vault PIN unlock), users navigate across six primary tabs anchored in a floating glassmorphism dock, with secondary screens accessible via quick controls and Android's hardware back button.

```mermaid
flowchart TD
    Start{Authenticated?} -->|No| Login["LoginDashboardScreen\n(Email Verification · Forgot Password · Mobile OTP)"]
    Start -->|App Lock Active| Lock["BiometricPrompt / Vault PIN Gate"]
    Start -->|Unlocked| Dock["Floating 6-Tab Glass Dock"]

    Dock --> T1["1. Home (TodayScreen)\nFocus Timer · Reflections · Weekly Strip · Local News"]
    Dock --> T2["2. Inbox (InboxScreen)\nPrivacy Email Vault · Auto Categories · Priority Triage"]
    Dock --> T3["3. Queries (QueriesScreen)\nInstant Search · Category Filters · Review Queue"]
    Dock --> T4["4. Companion (CompanionScreen)\nYour Companion AI Chat · Actionable Routing"]
    Dock --> T5["5. Alerts (AlertsScreen)\nDone / Snooze / Skip · Escalations · Mobile SMS"]
    Dock --> T6["6. Services (ServicesScreen)\nUtilities · Address & Tools (Last Dock Tab)"]

    T1 -->|Story Tap| Reader["JournalNewsReader + JournalPageTurner\n(Animated Page-Turn · Camera/Gallery Photo)"]
    T1 -->|Header / Quick Links| More["HabitsScreen · InsightsScreen · SettingsScreen"]
```

---

### 3. Privacy Email Vault & Queries Triage

1. **Locked by Default**: `InboxScreen` opens behind `EmailVaultGate` using a salted 64-bit PIN hash (never stored in plaintext).
2. **Smart Categorization**: Messages are sorted into stable categories (`utility_bills`, `client_threads`, `newsletters`, `needs_review`, plus custom renamed folders) and flagged with `isImportant` / `needsReview`.
3. **Instant Queries**: `QueriesScreen` provides zero-lag search and confidence triage across protected inbox items while keeping cross-user API access blocked (`403 Forbidden`).

---

### 4. Saved Address, GPS & Local District Journal Reader

- Enter a structured address (**Street, Neighborhood, City, District, State**) or grant GPS access inside **LocationPromptCard**.
- **TodayScreen** curates **Nearby** and **District** updates blended with user reference photography (`Camera` / `Gallery` via `@capacitor/camera` on Android or file picker on Web).
- Tapping any story opens **JournalNewsReader** + **JournalPageTurner** for an animated book-page reading flow.

---

### 5. Alerts Escalation & Mobile SMS Workflow

```mermaid
flowchart LR
    Due["Scheduled Focus Alert Due"] --> Choice{User Action}
    Choice -->|Done| Log["Mark Completed & Update Streak"]
    Choice -->|Snooze| Snooze["Defer +15 min"]
    Choice -->|Skip| Why["Record Skip Context"]
    Due -->|Unacknowledged 2m| L1["Level 1: Repeat Nudge"]
    L1 -->|Critical Priority| L2["Level 2: Notify Saved Mobile / Caregiver via Twilio SMS"]
```

---

### 6. Offline-First Sync & Verified Backups

```mermaid
flowchart LR
    Act["Create / Edit Note, Habit or Draft"] --> Net{Online?}
    Net -->|Yes| API["POST /v1/sync/:userId/push\n(Last-Write-Wins Timestamp)"]
    Net -->|No| Buf["Buffered in syncQueue + Local Storage"]
    Buf -->|Network Restored| Auto["Auto-Flush Queue on Reconnect"]
    Auto --> API
    Bak["Cloud Backup"] -->|"SHA-256 Digest"| Server["POST /v1/backups/:userId\n(Receipt Confirmed by Backend)"]
```

---

## Backdrop & Brand Visuals

| Studio Hybrid | Workspace Laptop | Open-World Nature |
| :---: | :---: | :---: |
| <img src="apps/mobile/assets/backdrops/hybrid.jpg" width="240" alt="Studio Backdrop" /> | <img src="apps/mobile/assets/backdrops/laptop.jpg" width="240" alt="Laptop Backdrop" /> | <img src="apps/mobile/assets/backdrops/nature.jpg" width="240" alt="Nature Backdrop" /> |

---

## System Architecture & Project Structure

```text
.
├── apps/
│   ├── api/                        # Fastify Backend API (Node.js + TypeScript)
│   │   ├── prisma/schema.prisma    # PostgreSQL schema (Users, Sessions, OTPs, Backups, Alerts)
│   │   └── src/
│   │       ├── index.ts            # Auth, Inbox, Sync, Backups, Companion AI & Notification routes
│   │       ├── auth.ts             # scrypt password hashes, JWT signing & verified-email guard
│   │       ├── supabaseAuth.ts     # Supabase Auth OTP, Recovery & Phone adapter
│   │       ├── emailVerification.ts# Strict email syntax/MX check & Resend transactional mailer
│   │       ├── sms.ts              # Phone normalization & Twilio SMS delivery
│   │       └── localFallbackDb.ts  # Persistent JSON fallback when DATABASE_URL is omitted
│   └── mobile/                     # Expo + React Native app (Web & Capacitor Android APK)
│       ├── App.tsx                 # Theme, error boundary, parallax backdrop & deep links
│       ├── capacitor.config.ts     # Android build config (com.daytodech.app, daytodech:// scheme)
│       ├── android/                # Native Capacitor Android Studio project
│       └── src/
│           ├── components/         # Frosted UI, EmailVaultGate, InteractiveBackdrop, NewsReader
│           ├── navigation/         # 6-tab glass dock, lazy routes & Android hardware back handling
│           ├── screens/            # LoginDashboard, Today, Inbox, Queries, Companion, Alerts, Services, Habits, Insights, Settings
│           ├── services/           # apiSync, capacitorBridge, companionAi, locationNews, nativeStorage, network, notifications
│           └── store/useAppStore.ts# Persistent Zustand state & offline mutation queue
├── docs/assets/                    # Animated GIF banners & workflow diagrams for README
└── packages/shared/                # Shared domain types, light/dark tokens, insights & taxonomy
```

---

## Backend API Endpoints

| Domain | Endpoints | Role |
| :--- | :--- | :--- |
| **Health & Status** | `GET /health`, `GET /v1/auth/providers` | Service status & configured provider flags |
| **Registration & Verify** | `POST /v1/auth/register`, `/v1/auth/email/verify`, `/v1/auth/email/verify-token`, `/v1/auth/email/resend` | Strict email verification + 60s cooldown |
| **Login & Recovery** | `POST /v1/auth/login`, `/v1/auth/refresh`, `/v1/auth/logout`, `/v1/auth/reset-request`, `/v1/auth/reset-confirm`, `GET /v1/auth/me` | Session management & password reset |
| **Mobile OTP** | `POST /v1/auth/otp-request`, `/v1/auth/otp-verify` | Strict 6-digit SMS OTP authentication |
| **Mail & Categories** | `GET /v1/inbox/:userId`, `POST .../sync`, `.../rename` | Isolated encrypted email categorization |
| **Offline Sync & Backups** | `POST /v1/sync/:userId/push`, `GET .../pull`, `POST /v1/backups/:userId`, `GET .../latest` | Last-write-wins sync & SHA-256 backups |
| **Alerts & SMS** | `GET /v1/notifications/:userId`, `POST .../notify-mobile` | Notification history & focus/address SMS |
| **AI Companion** | `POST /v1/companion/ask` | Backend-proxied OpenAI assistant |

---

## Quick Start & Android APK / AAB Build

```bash
# 1. Install dependencies
npm install

# 2. Configure environment files (never commit .env.local)
#    - Copy apps/api/.env.example -> apps/api/.env.local
#    - Create apps/mobile/.env.local with EXPO_PUBLIC_API_URL=http://localhost:4000

# 3. Generate Prisma client & start backend API (port 4000)
npm run db:generate
npm run api

# 4. Start web application (port 8081)
npm run web
```

### Build Android APK / Play Store AAB
```bash
cd apps/mobile
npm run build:web
npm run cap:sync

cd android
./gradlew assembleDebug     # Testing APK
./gradlew assembleRelease   # Signed Release APK (configure keystore.properties first)
./gradlew bundleRelease     # Google Play AAB
```
