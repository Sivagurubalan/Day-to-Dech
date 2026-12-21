# Deploying Day-to-Dech to Users & Google Play Store

**Package ID:** `com.daytodech.app`  
**Target SDK:** Android 15 (`targetSdkVersion = 35`, `minSdkVersion = 23`)  
**Release Hardening:** R8 obfuscation (`minifyEnabled true`), `shrinkResources true`, `allowBackup="false"`, `usesCleartextTraffic="false"`, zero client source maps.

---

## Step 1 — Host Your Backend API Over HTTPS
For public users on mobile data or Wi-Fi, host `apps/api` on Render, Railway, Fly.io, or your own HTTPS server with:
- `NODE_ENV=production`
- `AUTH_JWT_SECRET` (32+ random characters)
- `TOKEN_ENCRYPTION_KEY` (32+ random characters for AES-256-GCM)
- `ALLOWED_WEB_ORIGINS` (comma-separated allowed origins if hosting web)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OPENAI_API_KEY`, `TWILIO_*`, `RESEND_API_KEY`
- Set `EXPO_PUBLIC_API_URL=https://your-live-api-domain.com` as a GitHub Repository Variable (**Settings → Secrets and variables → Actions → Variables**).

---

## Step 2 — Generate Your Private Play Store Upload Keystore (Once)
Run this locally where Java `keytool` is installed (**never commit `.keystore` or `keystore.properties` to Git**):

```bash
keytool -genkeypair -v -keystore daytodech-upload.keystore -alias daytodech-upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

Encode it to Base64 and add these 4 **Repository Secrets** in **GitHub Repo → Settings → Secrets and variables → Actions → Secrets**:
1. `ANDROID_KEYSTORE_BASE64` — Base64 contents of `daytodech-upload.keystore`
2. `ANDROID_KEYSTORE_PASSWORD` — keystore password
3. `ANDROID_KEY_ALIAS` — `daytodech-upload`
4. `ANDROID_KEY_PASSWORD` — key password

---

## Step 3 — Build Signed APK (Direct Users) & Signed AAB (Google Play)
1. Open **GitHub Repo → Actions → Build Android APK & Play Store AAB → Run workflow**.
2. Enter your live HTTPS `api_url` (or rely on the saved `EXPO_PUBLIC_API_URL` variable) and optional `version_code` / `version_name`.
3. Download **`Day-to-Dech-Android-Release`** from the completed run:
   - **`Day-to-Dech-playstore.aab`** → Upload directly to **Google Play Console** (*Internal Testing → Closed Testing → Production*).
   - **`Day-to-Dech-release.apk`** → Signed, R8-obfuscated APK ready to share directly with testers and users.

---

## Step 4 — Google Play Console Checklist
- **Privacy Policy URL:** Host [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) on HTTPS (or GitHub Pages / your backend `/privacy`) and paste the URL under **App content → Privacy policy**.
- **Account Deletion URL / Flow:** Reference the in-app **Settings → Delete Account & Wipe Data** flow.
- **Data Safety Form:** Follow the table at the bottom of [PRIVACY_POLICY.md](./PRIVACY_POLICY.md).
- **App Access / Demo Credentials:** Provide a test email/mobile reviewer instruction under **App access** since login is OTP/email-verified.
