# Seven Professional Developer Services — Integration Guide

This guide documents the modular, zero-bloat integration architecture for **Day-to-Dech** (`apps/api`, `apps/mobile`, and Render deployment). All secret keys stay strictly server-side (`apps/api/.env.local` or Render Environment Variables), and every adapter degrades gracefully when unconfigured so existing functionality never breaks.

---

## Architecture Overview

| Service | Role in Day-to-Dech | Adapter File(s) | Status When Unset |
| :--- | :--- | :--- | :--- |
| **1. Resend** | Email verification, OTP, password reset & notifications | [emailVerification.ts](../apps/api/src/emailVerification.ts) | Graceful unconfigured notice |
| **2. Clerk** | Optional auth & user management | [clerk.ts](../apps/api/src/integrations/clerk.ts) | Existing Name Onboarding + JWT stays active |
| **3. Cloudflare** | DNS, CDN, SSL & WAF edge protection | [cloudflare.ts](../apps/api/src/integrations/cloudflare.ts) | Standard direct HTTPS headers |
| **4. PostHog** | Privacy-scrubbed product analytics | [posthog.ts](../apps/api/src/integrations/posthog.ts), [analytics.ts](../apps/mobile/src/services/analytics.ts) | Silent no-op |
| **5. Sentry** | Backend & client error tracking | [sentry.ts](../apps/api/src/integrations/sentry.ts), [monitoring.ts](../apps/mobile/src/services/monitoring.ts) | Local Fastify logger only |
| **6. Upstash Redis** | Caching, temporary OTP store & rate limiting | [upstash.ts](../apps/api/src/integrations/upstash.ts) | In-memory TTL fallback |
| **7. Pinecone** | Vector indexing & semantic search (`user_<id>` namespaces) | [pinecone.ts](../apps/api/src/integrations/pinecone.ts) | Returns HTTP `503` cleanly |

Environment templates (placeholders only — never commit real keys):
- Root reference: [`.env.example`](../.env.example)
- Backend secrets: [`apps/api/.env.example`](../apps/api/.env.example) → copy to `apps/api/.env.local`
- Frontend public keys: [`apps/mobile/.env.example`](../apps/mobile/.env.example) → copy to `apps/mobile/.env.local`

Health & readiness endpoint (booleans only, never exposes secrets):
```bash
GET /v1/integrations/status
GET /health   # includes `integrations: { resend, clerk, cloudflare, posthog, sentry, upstash, pinecone }`
```

---

## 1. Resend — Email Delivery & OTP Notifications
- **Account Creation:** https://resend.com/signup
- **Setup Steps:**
  1. Create an API key under **API Keys → Create API Key** (permission: *Sending access*).
  2. For production domains, add and verify your sending domain under **Domains** (adds SPF/DKIM DNS records). For initial testing, use `onboarding@resend.dev`.
- **Required Credentials:** Resend API Key, verified sender address.
- **Environment Variables (`apps/api/.env.local` / Render):**
  - `RESEND_API_KEY`
  - `EMAIL_FROM` (e.g. `Day-to-Dech <onboarding@resend.dev>`)
- **Testing:** Verify `integrations.resend === true` on `GET /v1/integrations/status`, then call `POST /v1/auth/register` or `POST /v1/auth/resend-verification` with a test email address.
- **Free-Tier Limits:** ~3,000 emails/month (100 emails/day, 1 custom domain — check https://resend.com/pricing for current quotas).

---

## 2. Clerk — Optional Authentication & User Management
- **Compatibility Note:** Day-to-Dech currently uses **Conversational Name Onboarding** (`POST /v1/auth/name-session`) + JWT sessions (plus optional Supabase Auth). Clerk is wired as an **opt-in adapter** so existing login and user data remain completely intact.
- **Account Creation:** https://dashboard.clerk.com/sign-up
- **Setup Steps:**
  1. Create an application in Clerk Dashboard.
  2. Under **API Keys**, copy your Publishable Key and Secret Key.
- **Required Credentials:** Publishable Key, Secret Key, optional Issuer URL.
- **Environment Variables:**
  - Backend (`apps/api/.env.local` / Render): `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `CLERK_ISSUER`
  - Frontend (`apps/mobile/.env.local`): `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
- **Testing:** Verify `integrations.clerk === true` on `GET /v1/integrations/status`. Use `verifyClerkUserById("user_...")` from [clerk.ts](../apps/api/src/integrations/clerk.ts) when enabling Clerk sign-in routes.
- **Free-Tier Limits:** Generous developer free tier (check https://clerk.com/pricing for current MAU limits).

---

## 3. Cloudflare — DNS, CDN & Website Security
- **Account Creation:** https://dash.cloudflare.com/sign-up
- **Setup Steps:**
  1. Add your custom domain (e.g. `daytodech.app`) and update your domain registrar's nameservers to Cloudflare.
  2. Add a `CNAME` record pointing to your Render service (`day-to-dech-utbn.onrender.com`) with **Proxy status: Proxied (orange cloud)**.
  3. Set **SSL/TLS → Full (strict)**, enable **Always Use HTTPS**, and enable **Bot Fight Mode** / basic WAF rules.
  4. Do not cache `/v1/*` API responses (add a Cache Rule bypassing cache for `/v1/*`).
- **Required Credentials (Optional for API metadata/automation):** Zone ID, API Token (`CLOUDFLARE_API_TOKEN` stays server-side).
- **Environment Variables (`apps/api/.env.local` / Render):**
  - `CLOUDFLARE_PROXY_ENABLED="true"` (only enable once traffic strictly flows through Cloudflare proxy)
  - `CLOUDFLARE_ZONE_ID` (optional)
  - `CLOUDFLARE_API_TOKEN` (optional)
- **Testing:** Request `https://<your-domain>/v1/integrations/status` and verify `cloudflareEdge.proxied === true`.
- **Free-Tier Limits:** Free DNS, CDN, Universal SSL, basic DDoS protection, and limited custom WAF/Page rules (check https://www.cloudflare.com/plans/).

---

## 4. PostHog — Product Analytics & User Behaviour Tracking
- **Account Creation:** https://app.posthog.com/signup
- **Setup Steps:**
  1. Create a project and copy the **Project API Key** (`phc_...`) and ingest host (`https://us.i.posthog.com` or `https://eu.i.posthog.com`).
  2. Both adapters automatically strip sensitive fields (`password`, `token`, `secret`, `email`, `phone`, `otp`, `prompt`, `body`, `text`).
- **Required Credentials:** Project API Key, Host URL.
- **Environment Variables:**
  - Backend (`apps/api/.env.local` / Render): `POSTHOG_API_KEY`, `POSTHOG_HOST`
  - Frontend (`apps/mobile/.env.local`): `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`
- **Testing:** Call `POST /v1/auth/name-session` and confirm the anonymous `name_session_started` event appears in PostHog **Live Events** (no user name or prompt text is sent).
- **Free-Tier Limits:** Free monthly allowance of events & session replays (check https://posthog.com/pricing).

---

## 5. Sentry — Error Tracking & Application Monitoring
- **Account Creation:** https://sentry.io/signup/
- **Setup Steps:**
  1. Create a **Node.js** project (backend) and a **React / JavaScript** project (frontend/mobile), or one shared project.
  2. Copy the **DSN** URL from **Project Settings → Client Keys (DSN)**.
- **Required Credentials:** Sentry DSN URL(s).
- **Environment Variables:**
  - Backend (`apps/api/.env.local` / Render): `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`
  - Frontend (`apps/mobile/.env.local`): `EXPO_PUBLIC_SENTRY_DSN`
- **Testing:** Verify `integrations.sentry === true` on `GET /v1/integrations/status`. Backend Fastify `setErrorHandler` automatically forwards `5xx` exceptions without sensitive request headers or bodies.
- **Free-Tier Limits:** Developer free plan includes a monthly event cap for 1 user (check https://sentry.io/pricing/).

---

## 6. Upstash Redis — Caching, Temporary OTP & Rate Limiting
- **Account Creation:** https://console.upstash.com/
- **Setup Steps:**
  1. Create a Redis database in the region closest to your Render service.
  2. Open the **REST API** section and copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
- **Required Credentials:** REST URL, REST Token.
- **Environment Variables (`apps/api/.env.local` / Render):**
  - `UPSTASH_REDIS_REST_URL`
  - `UPSTASH_REDIS_REST_TOKEN`
- **What Uses It:** `GET /v1/news/local` weather caching (`300s` TTL), `checkDistributedRateLimit()` sliding window helper, and `storeTempOtpHash()` / `consumeTempOtpHash()` TTL OTP store. Automatically falls back to in-memory TTL cache when unset.
- **Testing:** Verify `integrations.upstash === true` on `GET /v1/integrations/status`. Call `GET /v1/news/local?lat=13.08&lon=80.27&city=Chennai` twice and confirm the `weather:13.08:80.27` key appears in Upstash Data Browser.
- **Free-Tier Limits:** Daily/monthly command quota on Upstash free tier (check https://upstash.com/pricing/redis).

---

## 7. Pinecone — Vector Database & Semantic Search
- **Account Creation:** https://app.pinecone.io/
- **Setup Steps:**
  1. Already connected via Antigravity MCP (`pinecone` server in `~/.gemini/config/mcp_config.json`).
  2. Create a serverless index with an **integrated embedding model** (e.g. `llama-text-embed-v2`, field map `text`) named `day-to-dech` in Pinecone Console (or via MCP `create-index-for-model`).
  3. Copy the index **Host URL** (`https://<index>.svc.<region>.pinecone.io`) and your API Key.
- **Required Credentials:** Pinecone API Key, Index Host URL, Index Name.
- **Environment Variables (`apps/api/.env.local` / Render):**
  - `PINECONE_API_KEY`
  - `PINECONE_INDEX_HOST`
  - `PINECONE_INDEX`
- **Security:** Every request is authenticated with `requireAuth` and strictly isolated inside namespace `user_<userId>` so users can never search or read another user's records.
- **Testing:** Call `POST /v1/search/index` with a Bearer token and `{ "records": [{ "id": "n1", "text": "Finish design review before 5pm", "category": "focus" }] }`, then query `POST /v1/search/semantic` with `{ "query": "design deadline" }`.
- **Free-Tier Limits:** Starter plan includes free serverless index limits and storage/read-write unit caps (check https://www.pinecone.io/pricing/).

---

## Step-by-Step User Checklist (What You Need to Provide / Configure)

Check off each service as you create accounts and paste keys directly into **`apps/api/.env.local`** and **Render → Environment** (never paste secrets in chat):

- [ ] **Resend:** Add `RESEND_API_KEY` and `EMAIL_FROM`
- [ ] **Clerk (Optional):** Add `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
- [ ] **Cloudflare:** Point custom domain `CNAME` to Render, set SSL `Full (strict)`, set `CLOUDFLARE_PROXY_ENABLED="true"`
- [ ] **PostHog:** Add `POSTHOG_API_KEY` (`EXPO_PUBLIC_POSTHOG_KEY`) and `POSTHOG_HOST` (`EXPO_PUBLIC_POSTHOG_HOST`)
- [ ] **Sentry:** Add `SENTRY_DSN` (and optional `EXPO_PUBLIC_SENTRY_DSN`)
- [ ] **Upstash Redis:** Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
- [ ] **Pinecone:** Create `day-to-dech` integrated-embedding index, then add `PINECONE_API_KEY`, `PINECONE_INDEX_HOST`, and `PINECONE_INDEX`
