<p align="center">
  <img src="docs/assets/day-to-dech-hero.gif" alt="Day-to-Dech Animated Showcase" width="100%" />
</p>

<h1 align="center">Day-to-Dech — One Life, One Ecosystem</h1>
<p align="center">
  <strong>One environment, one solution application</strong> — Privacy-first daily focus, encrypted email vault, local district news reader, AI companion, everyday services, and offline-first sync for Web & Android.
</p>

## Official Android APK Download

> **Public Users vs. Private Repo:** Because this repository is **Private** to protect source code and credentials, the GitHub APK link below works only when signed in as the repository owner (unauthenticated visitors see `404`). For public users without GitHub login, share your live Day-to-Dech server `/download` or `/download/apk` route.

| Package | Purpose | Download |
| :--- | :--- | :--- |
| **Android Signed APK (`v0.2.0`)** | Install directly on Android devices (R8-obfuscated) | [Download `Day-to-Dech-release.apk`](https://github.com/Sivagurubalan/Day-to-Dech/raw/main/releases/Day-to-Dech-release.apk) |

---

## Core Features

- **Conversational Name Onboarding**: Enter your name to open an animated dialogue with **Your Companion** while saving your isolated profile directly in the encrypted database.
- **Zero-Leak Database Security**: All synced user routines, notes, connected mailbox tokens, and backups are **AES-256-GCM encrypted at rest** (`apps/api`) alongside local `AES-GCM` device storage encryption, session-bound JWT verification, and R8 release obfuscation.
- **Midnight Sapphire Glassmorphism UI**: Translucent glass cards, Focus countdown ring, 7-day emerald streak strip, and Light/Dark themes.
- **PIN-Locked Email Vault & Queries**: Biometric + PIN gate protects categorized inbox emails (`Queries` instant search & triage).
- **Local District News & Page Turner**: Address/GPS-aware nearby headlines inside an animated page-turner reader.
- **Your Companion & Services**: Backend-proxied AI assistant, escalating reminder alerts, and everyday utility tools anchored in a 6-tab glass dock.

---

## Workflow Overview

<p align="center">
  <img src="docs/assets/day-to-dech-workflows.gif" alt="Day-to-Dech Workflows" width="100%" />
</p>

```mermaid
flowchart TD
    Entry["Conversational Name Onboarding\n(POST /v1/auth/name-session)"] -->|Saved & Encrypted in DB| Dock["6-Tab Glass Dock"]
    Dock --> T1["1. Home — Focus Ring · Weekly Strip · Local News"]
    Dock --> T2["2. Inbox — PIN/Biometric Email Vault"]
    Dock --> T3["3. Queries — Protected Inbox Search & Review"]
    Dock --> T4["4. Companion — Your Companion AI Assistant"]
    Dock --> T5["5. Alerts — Due Now Hero · Snooze / Skip · Escalations"]
    Dock --> T6["6. Services — Everyday Tools · Settings & Backups"]
```

---

## Project Structure & Deployment Docs

```text
.
├── apps/
│   ├── api/                 # Fastify API + AES-256-GCM DB encryption + Unified Web hosting
│   └── mobile/              # Expo React Native + Capacitor Android project (com.daytodech.app)
├── packages/shared/         # Shared types, tokens, taxonomy & insights engine
├── releases/                # Official signed Day-to-Dech-release.apk
├── scripts/                 # 24/7 always-on server supervisor & Windows logon setup
├── render.yaml              # Unified 1-click cloud deploy configuration
└── docs/
    ├── CLOUD_DEPLOY.md      # Cloud hosting & 24/7 uptime guide
    ├── PLAY_STORE_RELEASE.md# Play Console submission guide
    └── PRIVACY_POLICY.md    # Privacy Policy & Play Store Data Safety summary
```

### Run Locally (`24/7 Supervisor`)
```bash
npm install
npm run db:generate
npm run live   # Keeps Web (8081), API (4000), and HTTPS tunnel online with auto-restart
```
