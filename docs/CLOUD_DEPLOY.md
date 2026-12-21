# Cloud Deployment Guide (Backend API + Web + Android APK)

Your repository is configured for zero-friction cloud deployment using [render.yaml](../render.yaml) and [apps/api/Dockerfile](../apps/api/Dockerfile).

## 1. Deploy Backend API + Web App (1-Click Render Blueprint)
1. Open https://dashboard.render.com/blueprints and click **New Blueprint Instance**.
2. Connect your private `Sivagurubalan/Day-to-Dech` GitHub repository (`render.yaml` is detected automatically).
3. Provide your runtime environment secrets when prompted:
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`
   - `OPENAI_API_KEY` (powers *Your Companion* securely from backend only)
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (optional SMS OTP)
   - `RESEND_API_KEY` (optional direct verification emails)
   - `ALLOWED_WEB_ORIGINS` (set to your live `day-to-dech-web` HTTPS URL)
   - Note: `AUTH_JWT_SECRET` and `TOKEN_ENCRYPTION_KEY` are auto-generated securely by Render.
4. Click **Apply** to deploy:
   - `day-to-dech-api` (`https://<your-api>.onrender.com`, health `/health`, Privacy Policy `/privacy`)
   - `day-to-dech-web` (`https://<your-web>.onrender.com`)

> Docker alternative: `docker build -f apps/api/Dockerfile -t day-to-dech-api .` and `docker run -p 4000:4000 --env-file apps/api/.env.local day-to-dech-api`.

---

## 2. Connect Your Android APK to the Live Cloud Server
Once `day-to-dech-api` is live at `https://<your-api>.onrender.com`:
1. In GitHub **Repo → Actions → Build Android APK & Play Store AAB → Run workflow**, enter your HTTPS URL under **`api_url`** (or save `EXPO_PUBLIC_API_URL` as a GitHub Actions Repository Variable).
2. Alternatively, in an already-installed APK, tap **Server settings** at the bottom of the Login screen, paste your HTTPS URL, and tap **Save & Test** without rebuilding.

---

## 3. Publish on Google Play Store
Follow [PLAY_STORE_RELEASE.md](./PLAY_STORE_RELEASE.md) and [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) to add your upload keystore secrets and download **`Day-to-Dech-playstore.aab`** for Google Play Console.

---

## 4. Keep the Server Live Every Minute (24/7 Uptime)
- **Local PC 24/7 Supervisor:** Run `npm run live` or register auto-start at Windows logon via `powershell -ExecutionPolicy Bypass -File scripts/install-always-on.ps1` (launches [scripts/server-supervisor.mjs](../scripts/server-supervisor.mjs), probes `/ping` every 30s, and auto-restarts on any crash).
- **Cloud 24/7 Keep-Alive:** [.github/workflows/keep-alive.yml](../.github/workflows/keep-alive.yml) pings `${EXPO_PUBLIC_API_URL}/ping` and `/health` every 10 minutes automatically once `EXPO_PUBLIC_API_URL` is set in GitHub Variables. For 1-minute checks on free-tier hosts, add an HTTP monitor (such as UptimeRobot or Better Stack) pointing to `https://<your-api>/ping`.

