# Pulse: Full App Monitoring & Admin Dashboard

Pulse is a production-grade observability console and administrative control plane for Android mobile applications backed by Firebase (Firestore, Auth, Cloud Functions, and Crashlytics).

Designed with the aesthetic precision of Linear and Vercel: dense, dark-mode first, zero unnecessary decoration, and powered by server-side role-based access control (RBAC).

---

## 1. Quick Start

### 1.1 Prerequisites
- **Node.js**: v18+ (v20+ recommended)
- **npm** or **pnpm**

### 1.2 Local Setup
```bash
# 1. Install dependencies
npm install

# 2. Copy environment template
cp .env.example .env.local

# 3. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the console. With `NEXT_PUBLIC_USE_MOCK=true` (enabled by default), all 25+ dashboard screens, KPI sparklines, charts, and table drawers are fully interactive and pre-seeded.

---

## 2. Architecture & Modules

```
/app
  /(auth)/login                    Split-screen authentication with 2FA TOTP support
  /(dashboard)
    /                              Overview dashboard (8 KPIs, stacked area errors, composed API requests)
    /realtime                      Live active user counter, log stream terminal, screen distribution
    /errors                        Sentry-style error tracker grouped by fingerprint
    /errors/[fingerprint]          Issue detail (stack trace viewer, breadcrumbs, tags, comments)
    /logs                          Distributed client log explorer with histogram and JSON drawer
    /api-health                    Endpoint latency percentiles (p50/p95/p99) & 60-day uptime strip
    /performance                   Cold/warm start benchmarks, frame drop rates, hardware tiers
    /users                         User directory with auth badges, UIDs, and account status controls
    /users/[uid]                   User deep-dive (6 tabs: profile, activity, data, errors, devices, notes)
    /sessions                      Session replay with screen transition flow and crash markers
    /data                          Firestore browser with document JSON editor and schema validation
    /analytics                     Product analytics (DAU/MAU, stickiness, cumulative user growth)
    /retention                     Weekly cohort retention heatmap matrix & conversion funnels
    /devices                       Android OS fragmentation and Remote Config force-update editor
    /geography                     State-level telemetry density and regional latency hotspots
    /alerts                        Alert rules engine and active threshold firing coordinator
    /incidents                     Incident response management synced with public status page
    /flags                         Feature flags governance with rollout sliders & kill-switch
    /announcements                 In-app modal builder with live Compose smartphone preview frame
    /notifications                 Push notifications dispatcher via Firebase Admin FCM
    /functions                     Cloud Functions monitoring and scheduled cron management
    /usage                         Firebase Blaze quota consumption intelligence & cost optimizer
    /audit                         Immutable security audit trail and session revocation
    /team                          Admin team roster with server-enforced RBAC permission matrix
    /settings                      Retention window preferences and mobile ingest API keys
    /docs                          Kotlin SDK setup documentation and live test event dispatcher
  /status                          Public service availability page with 90-day status bars
/components
  /layout                          Collapsible Linear-style sidebar, topbar, command palette
  /ui                              KpiCard, Badges, StackTraceViewer, JsonViewer, EmptyState
/lib
  /firebaseAdmin.ts                Safe server-side Firebase Admin SDK initialization
  /firebaseClient.ts               Client-side authentication
  /rbac.ts                         Role-based access control and PII masking
  /schemas                         Zod validation schemas for all mutations and inputs
  /mock/seedData.ts                Seeded mock data provider powering mock mode
/functions                         Firebase Cloud Functions (fingerprinting, rollups, cleanup)
/kotlin                            Client Android SDK (AppLogger, OkHttp Interceptor, CrashHandler)
/firestore.rules                   Production Firestore security rules
/firestore.indexes.json            Composite query indexes
```

---

## 3. Connecting the Android App

Install the Kotlin files located in `/kotlin` into your Android project:
1. `PulseClient.initialize(application, ingestUrl, apiKey, appVersion)` in your `Application.onCreate()`.
2. Add `ApiLogInterceptor()` to your `OkHttpClient.Builder()`.
3. Use `Analytics.track(eventName, params)` across Compose navigation destinations.

---

## 4. Production Deployment

### 4.1 Deploying Next.js to Vercel
```bash
npx vercel
```
Set the following environment variables in the Vercel project settings:
- `NEXT_PUBLIC_USE_MOCK=false`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`
- `INGESTION_API_KEY`

### 4.2 Deploying Firestore Rules & Cloud Functions
```bash
firebase deploy --only firestore:rules,firestore:indexes,functions
```
