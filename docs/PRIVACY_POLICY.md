# Day-to-Dech Privacy Policy

**Effective Date:** December 21, 2026  
**Application:** Day-to-Dech (`com.daytodech.app`) — *One Life, One Ecosystem*

---

## 1. Overview
Day-to-Dech is a personal routine, focus, encrypted email triage, local district news, and AI companion application designed with privacy-first local and cloud controls.

## 2. Information We Collect & How It Is Used
- **Account Identifiers (Email Address & Mobile Number):** Used strictly for account registration, email OTP verification, SMS mobile OTP authentication, password recovery, and critical focus/caregiver escalation alerts when enabled by the user.
- **Routine, Focus, Notes & Inbox Data:** Saved locally in encrypted client storage (`AES-GCM` / device-sealed persistence) and synchronized via HTTPS to your authenticated backend account when online.
- **Location / Street Address (Optional):** Requested only with explicit permission to fetch nearby district news and neighborhood headlines. No continuous background location tracking is performed.
- **Camera / Photo Library (Optional):** Accessed only when you choose to attach or update profile/journal images.
- **Push Notification Tokens:** Used exclusively to deliver scheduled reminders, account alerts, and security notifications.
- **Biometric Authentication:** Handled entirely by Android's hardware keystore (`BiometricPrompt`); biometric templates never leave your device or touch Day-to-Dech servers.

## 3. Data Security & Protection
- **In Transit:** All remote API communication enforces HTTPS (`usesCleartextTraffic="false"`).
- **At Rest (Backend):** Connected mailbox tokens are encrypted using authenticated **AES-256-GCM** encryption; passwords use salted `scrypt` hashing; AI companion proxy access requires verified session authentication.
- **At Rest (Device):** Persisted app state is sealed locally, `android:allowBackup="false"` prevents unauthorized ADB cloud extraction, and release builds enable R8 code obfuscation (`minifyEnabled true`).

## 4. Data Retention, Export & Account Deletion
You are in full control of your data:
- **Export / Backup:** Create or restore JSON backups anytime inside **Settings**.
- **Complete Account Deletion:** Inside **Settings → Delete Account & Wipe Data**, you can permanently erase your user session, synced routines, backups, notifications, connected mailboxes, and local encrypted storage at any time.

## 5. Third-Party Services
Day-to-Dech integrates only the backend providers configured by the service operator (such as Supabase Auth, Twilio SMS OTP, Resend email verification, Firebase Cloud Messaging, and OpenAI server-side proxy for *Your Companion*). Zero data is sold or shared with ad networks or data brokers.

---

## Google Play Store Data Safety Summary (`com.daytodech.app`)
| Data Type | Collected | Purpose | Encrypted in Transit | User Can Delete |
| --- | --- | --- | --- | --- |
| Email Address | Yes | Account authentication & inbox triage | Yes (HTTPS) | Yes |
| Phone Number | Yes | Mobile OTP login & critical SMS alerts | Yes (HTTPS) | Yes |
| Approximate / Precise Location | Optional | Local district & neighborhood news | Yes (HTTPS) | Yes |
| App Activity & Notes | Yes | Focus sessions, journals & reminders | Yes (HTTPS) | Yes |
| Device Push IDs | Optional | Reminder & security notifications | Yes (HTTPS) | Yes |
| Diagnostics / Ads | **No** | Never collected or shared | N/A | N/A |
