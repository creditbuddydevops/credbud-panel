# Creditbuddy Control

Operations console, remote app configuration plane, media library, and Android telemetry dashboard for **Creditbuddy** (`creditbuddy-main`).

Production dashboard domain: `https://panel.creditbuddy.org.in`

---

## 1. Quick Start

### Prerequisites
- **Node.js** v18+ (v20+ recommended)
- **npm**
- A Firebase project (`creditbuddy-main`) with Auth, Firestore, and a service account key
- Optional: **Resend** (email OTP & team invites), **Renflair** (WhatsApp/SMS OTP), **Cloudflare R2** (media storage), and **BigQuery** (analytics exports)

### Local Setup
```bash
# 1. Install dependencies
npm install

# 2. Create local environment config
cp .env.example .env.local

# 3. Start development server
npm run dev
```

Open `http://localhost:3000`. Run only **one** `next dev` instance at a time so `.next` cache files do not collide.

### Bootstrap the First Admin Account
Grant your Firebase Auth user the `admin: true` claim and create its `auditor/{uid}` profile:

```powershell
$env:ADMIN_EMAIL="you@domain.com"
$env:ADMIN_ROLE="Admin"
npx tsx scripts/set-admin.ts
```

Sign in at `/login`, then enroll **Authenticator App (TOTP)**, **Email OTP**, or **WhatsApp/SMS OTP** at `/verify-2fa` (recovery backup codes are generated on first enrollment).

---

## 2. Environment Variables

Copy `.env.example` into `.env.local` (never commit `.env.local`).

| Group | Variables | Notes |
| --- | --- | --- |
| Firebase Web Client | `NEXT_PUBLIC_APP_FIREBASE_API_KEY`, `NEXT_PUBLIC_APP_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_APP_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_APP_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_APP_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_APP_FIREBASE_APP_ID` | Single unified project (`creditbuddy-main`). |
| Dashboard URL | `NEXT_PUBLIC_DASHBOARD_URL` | Used to generate team invite links (e.g. `https://panel.creditbuddy.org.in`). |
| Firebase Admin SDK | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Server-only. Never prefix with `NEXT_PUBLIC_`. |
| Session & MFA Crypto | `SESSION_COOKIE_SECRET`, `MFA_ENCRYPTION_KEY` | Min 32 random bytes each for HMAC cookies & AES-256-GCM TOTP encryption. |
| Telemetry Ingest | `INGESTION_API_KEY` | Min 16 chars; authenticates mobile SDK uploads to `/api/ingest`. |
| Email 2FA & Invites | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | HTTPS delivery via Resend from a verified sending domain. |
| WhatsApp / SMS OTP | `RENFLAIR_API_KEY`, `RENFLAIR_DEFAULT_COUNTRY` | Default country code `91`. Used by both panel 2FA and `/api/mobile/otp/*`. |
| Cloudflare R2 Media | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ROOT_PREFIX`, `R2_PUBLIC_BASE_URL` | Server-only S3-compatible keys. Defaults to `creditbuddy-panel-app` / `panel-app`. Falls back to `/api/media/public?key=...` when `R2_PUBLIC_BASE_URL` is unset. |

---

## 3. Architecture & Routes

```text
app/
  (auth)/
    login/                   Email/password & Google sign-in (revocation-checked session)
    verify-2fa/              Mandatory Step 2: TOTP, Email OTP, WhatsApp OTP, backup codes
    invite/                  Single-use team invitation acceptance & onboarding
  (dashboard)/
    /                        Control room overview, KPIs, quick modules, audit feed
    control/
      events/                Festival themes, maintenance mode, force-update gate
      banners/               Screen-top banners & launch popups (in-app routes or URLs)
      ads/                   Watch & Earn, home_native, and earn_banner slots + home sponsor
      borrow/                Loan product toggles, limits, APR, KFS terms, waitlist CSV export
      earn/                  Coin flip, spin wheel slices, referrals, campus ambassador
      learn/                 Academy lessons, quizzes, ordering, publish toggles
      complaints/            In-app user support ticket inbox & direct replies
    media/                   Cloudflare R2 asset library, upload limits, crop/optimize modal
    realtime/                Live active users, stream logs, screen distribution
    errors/                  Crash & error groups by fingerprint (safe fallback mapping)
    errors/[fingerprint]/    Stack trace viewer, distributions, status controls, notes
    logs/                    Filterable log explorer with histogram and JSON drawer
    api-health/              Latency percentiles (p50/p95/p99) & endpoint uptime
    performance/             App startup times, frame metrics, hardware tiers
    users/                   User directory with status controls
    users/[uid]/             User detail tabs (profile, activity, data, errors, devices, notes)
    sessions/                Session timeline & crash markers
    data/                    Firestore document browser & JSON editor
    analytics/               DAU/MAU, stickiness, growth metrics
    retention/               Cohort retention heatmap & funnels
    devices/                 Android OS fragmentation & version adoption
    geography/               Regional telemetry distribution
    flags/                   Feature flags & rollout controls
    announcements/           In-app announcements builder
    notifications/           Push notification composer (FCM)
    alerts/                  Live system warnings & threshold alert rule management
    incidents/               Incident management synced with /status
    functions/               Cloud Functions monitoring
    usage/                   Firebase usage & cost tracking
    audit/                   Immutable admin audit trail
    team/                    Auditor roster, invites, RBAC role updates, session/2FA resets
    settings/                2FA status, recovery codes, active sessions, env readiness
    settings/bigquery/       BigQuery export & dataset setup
    docs/                    SDK docs & test utilities
  status/                    Public service availability page
  api/
    auth/                    Session cookies + 2FA setup/verify endpoints
    control/                 CRUD APIs for config, festivals, banners, ads, learn, complaints, waitlist
    media/                   R2 upload, list, delete, limits config, public proxy
    mobile/otp/              Rate-limited server-side OTP endpoints issuing custom tokens
    notifications/feed/      Cached live warning feed powering Topbar NotificationCenter
    team/                    Invite creation/acceptance & auditor lifecycle management
    security/sessions/       Active MFA session list, revocation, backup code rotation
    stats/, errors/, logs/, users/, sessions/, analytics/, api-health/, realtime/, usage/, bq/, ingest/, health-check/
components/
  layout/                    Sidebar, Topbar, NotificationCenter, NavigationProgress
  media/                     ImageCropperModal (canvas crop/rotate/WebP), MediaPickerModal
  ui/                        Badges, CommandPalette, EmptyState, JsonViewer, KpiCard, StackTraceViewer
hooks/
  useCurrentUser.ts          Cached session profile hook
  queries/                   React Query hooks including useSystemAlerts
lib/
  auth.ts                    Fail-closed __session + __mfa verification with short-TTL cache
  auditor.ts                 Auditor directory, MFA sessions, OTP challenges, invites, Resend email
  cache.ts                   Bounded in-memory TTL cache & shared user count helper
  mfaCrypto.ts               AES-256-GCM TOTP encryption & HMAC cookie signing
  rbac.ts                    Role permission matrix & PII masking
  redirect.ts                Safe redirect validation
  schemas/                   Zod request/payload validation (including safeRouteOrUrl)
  security.ts                Rate limits, CSRF origin checks, URL/doc-ID sanitization, audit logs
  totp.ts                    RFC 6238 TOTP generation/verification (±30s drift tolerance)
  media/                     R2 S3 client, validation, limits config, folder/preset definitions
  bigquery/, queries/, mock/ Data loaders and analytics helpers
functions/                   Firebase Cloud Functions
kotlin/                      Android telemetry SDK snippets
scripts/                     set-admin.ts, create-bq-summaries.ts, discover-bq-schema.ts, seedData.ts
firestore.rules              Strict Firestore rules (auditor/MFA collections server-only)
firestore.indexes.json       Composite query indexes
middleware.ts                CSP, COOP (same-origin-allow-popups), CORP, cookie gating
SECURITY_AUDIT.md            Security audit log, fixes, and manual verification checklist
```

---

## 4. Security & Notifications

- **Two-stage authentication:** Protected routes require both a revocation-checked Firebase `__session` cookie and an HMAC-signed, Firestore-backed `__mfa` cookie tied to the user agent.
- **Interchangeable 2FA methods:** Users can enroll and verify using **Authenticator App (TOTP)**, **Email OTP (Resend)**, **WhatsApp/SMS OTP (Renflair)**, or single-use recovery backup codes.
- **Hardened HTTP headers:** `middleware.ts` enforces CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (for Google Sign-In popups), and `Cross-Origin-Resource-Policy: same-origin`.
- **Media safety:** Uploads under `/api/media/upload` enforce MIME/magic-byte validation (blocking SVG/HTML/scripts), per-type size limits, dimension caps, and storage quota checks before writing to Cloudflare R2.
- **Live warning system:** The Topbar `NotificationCenter` and `/alerts` share `GET /api/notifications/feed` (permission-scoped, 15s cached) to surface maintenance mode, fatal crashes, 1-hour error spikes, unresolved issues, urgent/open complaints, active incidents, and missing server env vars.
- See [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) for the full audit checklist and remediation status.

---

## 5. Android App Integration

The dashboard shares Firebase project `creditbuddy-main` with `credbud_app`:
- Add the Kotlin helpers in `/kotlin` (`PulseClient`, `ApiLogInterceptor`, `AppLogger`, `PulseCrashHandler`) for telemetry ingestion to `/api/ingest`.
- Remote control listeners read from `app_config/global`, `borrow_config/global`, `earn_config/global`, `festivals`, `banners`, `ads`, and `learn_modules`.
- Add **`panel.creditbuddy.org.in`** (and any preview domain) under Firebase Console → Authentication → Settings → **Authorized domains** so Google sign-in succeeds in production.

---

## 6. Deployment

### Web Dashboard (Vercel / Cloud Run)
```bash
npm run build
npm run start
```
Configure all variables from `.env.example` in your hosting environment (with `NEXT_PUBLIC_DASHBOARD_URL=https://panel.creditbuddy.org.in`).

### Firestore Rules, Indexes & Cloud Functions
```bash
firebase deploy --only firestore:rules,firestore:indexes,functions
```
