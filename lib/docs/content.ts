export type DocBlock =
  | { type: "heading"; id: string; text: string }
  | { type: "paragraph"; text: string }
  | { type: "callout"; tone: "info" | "warning" | "lime"; title: string; text: string }
  | { type: "list"; items: string[] }
  | { type: "code"; label: string; lang: string; code: string }
  | { type: "table"; headers: string[]; rows: string[][] };

export interface DocPage {
  id: string;
  groupId: string;
  title: string;
  summary: string;
  scope: "Ecosystem" | "Android" | "Dashboard" | "Firebase" | "Security" | "Ops" | "Agent";
  tags: string[];
  updated: string;
  blocks: DocBlock[];
}

export interface DocGroup {
  id: string;
  title: string;
  pages: DocPage[];
}

export interface AgentPlaybook {
  id: string;
  filename: string;
  title: string;
  audience: string;
  summary: string;
  tags: string[];
  content: string;
}

export const AGENT_PLAYBOOKS: AgentPlaybook[] = [
  {
    id: "master-agent",
    filename: "AGENT.md",
    title: "Master Ecosystem AGENT.md",
    audience: "Any engineer or coding agent working across app + dashboard",
    summary: "Complete architecture, Firebase project rules, security constraints, and repo map in one pasteable file.",
    tags: ["master", "overview", "firebase", "android", "dashboard", "repos"],
    content: `# Creditbuddy Ecosystem — AGENT.md

## Repositories (Single Firebase Project: \`creditbuddy-main\`)
- Android app (\`main-app\`): \`https://github.com/creditbuddydevops/main-app.git\`
  - Local path: \`credbud_app/\` (Kotlin, Jetpack Compose, Material 3)
  - Current release baseline: \`v1.7\` (\`versionCode = 8\`)
- Web control dashboard (\`credbud-panel\`): \`https://github.com/creditbuddydevops/credbud-panel.git\`
  - Local path: \`credbud_ecosystem/\` (Next.js 14 App Router, TypeScript, Tailwind CSS)
- Shared Firebase project ID: \`creditbuddy-main\` (project number \`749085018510\`)
- Top Admin account: \`creditbuddydevops@gmail.com\` (Google SSO + mandatory 2FA)

## Hard Security Rules
1. Never commit \`.env.local\`, service account JSONs, keystores, or raw API keys.
2. Never print secret values in terminal logs, responses, or PR descriptions.
3. Dashboard auth is fail-closed: every protected API route must call \`requireSession(req)\` or \`requirePermission(perm, req)\` and verify BOTH \`__session\` (Firebase cookie) and \`__mfa\` (HMAC-signed, Firestore-backed session).
4. Never access Firestore directly from browser client pages in \`app/(dashboard)/**\`. Always go through authenticated server API routes using \`adminDb()\`, Zod validation, and \`writeAuditLog()\`.
5. \`auditor\`, \`auditor_invites\`, \`auditor_sessions\`, \`auditor_secrets\`, \`auditor_otps\`, and \`admin_team\` are server-only (\`allow read, write: if false;\`).
6. Keep the Play Console review sandbox (\`PlayReviewAccount.kt\`) strictly read-only — it must never mutate loans, coins, profiles, complaints, or Firestore.
7. Never re-introduce universal OTP bypass codes (e.g. \`1234\` / \`123456\`).

## Design System Rules
- Palette: \`#141414\` / \`#1C1C1C\` / \`#F5F5F3\` neutrals, Acid Lime \`#D8FF54\`, Soft Lavender \`#C575F8\`, Emergency Red \`#FF4D4F\`.
- Fonts: \`Bricolage Grotesque\` (display), \`Plus Jakarta Sans\` (body), \`Instrument Serif\` italic (editorial accent), \`JetBrains Mono\` (data/IDs/code).
- Flat 1px borders, clean 8px spacing scale, Lucide icons only.
- Banned: glassmorphism, gradient backgrounds, neon glows, emojis in UI, AI marketing buzzwords.

## Verification Checklist Before Pushing
- Dashboard: \`Remove-Item -Recurse -Force .next; npm run build\` must exit 0 with all \`/api/*\` routes marked dynamic (\`ƒ\`) and zero \`firebase/firestore\` imports in \`app/(dashboard)/\`.
- Android: Clear \`app/build/kotlin\` before building release (\`./gradlew :app:assembleRelease\`), then verify APK signing and \`zipalign -c -P 16 4\`.
- Firestore: Test queries via Admin SDK against \`creditbuddy-main\` so no missing composite index silently returns empty data inside \`.catch(() => null)\`.`,
  },
  {
    id: "android-agent",
    filename: "agent-android.md",
    title: "Android App Agent Playbook",
    audience: "Mobile developers updating screens, auth, or releases",
    summary: "Exact Kotlin entry points, Compose UI conventions, keyboard handling, release build commands, and Play Review rules.",
    tags: ["android", "kotlin", "compose", "apk", "release", "otp"],
    content: `# Creditbuddy Android App — agent.md

## Repo & Stack
- Repo: \`https://github.com/creditbuddydevops/main-app.git\` (keep repository **Private**)
- Stack: Kotlin, Jetpack Compose, Material 3, Firebase Auth + Firestore, \`FragmentActivity\` (\`MainActivity\`)

## Key Files
- \`Navigation.kt\`: App navigation, maintenance gate, force-update gate, popup dialog, frozen/banned gate, all 6 banner placements, \`handleRemoteAction\`, tab feature flags (\`enableBorrow\`, \`enableEarn\`, \`enableLearn\`, \`enableAds\`, \`enableComplaints\`).
- \`data/RemoteConfigManager.kt\`: Live Firestore snapshot listeners for \`app_config/global\`, \`borrow_config/global\`, \`earn_config/global\`, \`festivals\`, \`banners\`, \`ads\`, \`learn_modules\`.
- \`viewmodel/CreditbuddyViewModel.kt\`: State flows, wallet/credit/coin mutations, Play Review guards.
- \`ui/components/ZineComponents.kt\`: \`HeroCreditCard\` (\`walletValidThru\`, \`walletTag\`, \`walletMotto\`) and theme cards.
- \`ui/screens/HomeScreen.kt\`, \`BorrowScreen.kt\`, \`EarnScreen.kt\`, \`LearnScreen.kt\`, \`ProfileScreen.kt\`.
- \`ui/screens/SplashFlowScreen.kt\`: Phone OTP + Google login (keep keyboard-responsive with \`.imePadding()\`, auto-scroll, \`ImeAction.Done\`).
- \`ui/components/UserDetailsFormSheet.kt\`: Bidirectional Phone <-> Google/Email binding.
- \`security/SecurityManager.kt\`: Biometric/PIN app lock (30s auto-lock), default-ON \`FLAG_SECURE\`, root/debugger/emulator check, HTTPS-only external URL launcher.
- \`data/PlayReviewAccount.kt\`: Read-only Google Play reviewer sandbox (blocks all mutations and Firestore writes).

## Hard Rules
- Emergency Medical credit line cards stay red on both Home and Borrow.
- Do not add regulatory consent checkboxes or 600 starter buddy coins copy back into the login screen.
- Never allow \`1234\` / \`123456\` universal OTP bypasses.
- Keep theme switching instant and smooth (avoid blocking recomposition on heavy I/O).
- Always respect remote config flags from \`RemoteConfigManager.kt\` instead of hardcoding copy/limits/visibility.

## Build & Verify (Windows PowerShell)
\`\`\`powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "app\\build\\kotlin"
.\\gradlew :app:assembleRelease
\`\`\`
- Increment \`versionCode\` and \`versionName\` in \`app/build.gradle.kts\` before distributing a new APK so older devices install cleanly as updates.
- Verify signature (\`v1=true, v2=true, v3=true\`) and \`zipalign -c -P 16 4\`.`,
  },
  {
    id: "dashboard-agent",
    filename: "agent-dashboard.md",
    title: "Dashboard Panel Agent Playbook",
    audience: "Web engineers adding control pages or server API routes",
    summary: "Exact Next.js 14 API handler pattern with RBAC, Zod, cache invalidation, audit logging, and Resend alerts.",
    tags: ["dashboard", "nextjs", "api", "rbac", "zod", "cache"],
    content: `# Creditbuddy Control Panel — agent.md

## Repo & Stack
- Repo: \`https://github.com/creditbuddydevops/credbud-panel.git\`
- Stack: Next.js 14 App Router, TypeScript, Tailwind CSS, React Query, Zustand, Zod, Firebase Admin SDK, Resend.

## Mandatory Pattern for Every New API Route
1. Export \`export const dynamic = "force-dynamic";\` on GET routes reading live data.
2. Call \`const auth = await requirePermission("<permission>", req); if (auth.response) return auth.response;\`
   - Available permissions live in \`lib/rbac.ts\`: \`control:read\`, \`control:write\`, \`complaints:read\`, \`complaints:write\`, \`users:read\`, \`users:write\`, \`flags:read\`, \`flags:write\`, \`errors:read\`, \`errors:write\`, \`alerts:read\`, \`alerts:write\`, \`notifications:send\`, \`team:manage\`, \`settings:manage\`, \`pii:read\`.
3. Validate input bodies with Zod (\`lib/schemas/index.ts\`). Use \`sanitizeDocId\`, \`sanitizeText\`, and \`safeRouteOrUrl\` / \`safeUrl\` from \`lib/security.ts\`.
4. Read/write Firestore only via \`adminDb()\` from \`@/lib/firebaseAdmin\`.
5. Avoid composite index surprises: either confirm the index exists live on \`creditbuddy-main\` or use a single-field range query + bounded in-memory sort/filter.
6. Invalidate relevant short-TTL cache keys (\`deleteCached("control:overview")\`, \`deleteCachedByPrefix("notifications:feed")\`, \`deleteCached("email:active_auditors")\`).
7. Record every mutation with \`writeAuditLog({ actor: auth.session, action, target, summary, before, after, req })\`.
8. For high-severity actionable events (critical outage, security revocation, FATAL crash, maintenance toggle, urgent complaint), trigger \`sendAlertEmailToRoles(...)\` from \`@/lib/emailNotifier\`.

## Mandatory Pattern for Every New Dashboard Page
- Place under \`app/(dashboard)/<route>/page.tsx\` so it automatically inherits **both** \`middleware.ts\` and server-side \`getServerSession()\` checks in \`app/(dashboard)/layout.tsx\`.
- Fetch data through \`apiFetch()\` from \`@/lib/apiFetch\`. Never import \`firebase/firestore\` in client pages.
- Follow the Creditbuddy flat editorial palette (\`bg-surface\`, \`border-border\`, \`bg-brand-lime\`, \`bg-brand-lavender\`, \`lucide-react\` icons only, zero gradients/glows/emojis).
- Define loading, empty, error, disabled, and submitting states for every action.

## Verify Before Pushing
\`\`\`powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue ".next"
npm run build
\`\`\`
Confirm every \`/api/*\` route prints \`ƒ\` (Dynamic), never \`○\` (Static).`,
  },
  {
    id: "remote-sync-agent",
    filename: "agent-remote-sync.md",
    title: "Remote Config Sync Agent Playbook",
    audience: "Full-stack agents adding a new live app setting",
    summary: "Step-by-step contract to add a field so changing it in the dashboard updates Android instantly without an APK release.",
    tags: ["remote-config", "sync", "firestore", "schema", "android", "dashboard"],
    content: `# Adding a New Live Remote-Control Field — agent.md

Follow all 5 steps in order so dashboard edits reflect immediately in the Android app.

## 1. Dashboard Schema & Defaults
- Add the Zod field (with a safe default and bounds) to \`credbud_ecosystem/lib/schemas/index.ts\` (\`AppConfigSchema\`, \`EarnConfigSchema\`, \`BorrowConfigSchema\`, \`FestivalSchema\`, \`BannerSchema\`, \`AdSlotSchema\`, or \`LearnModuleSchema\`).
- Add the matching default value in \`credbud_ecosystem/lib/controlDefaults.ts\`.

## 2. Dashboard API & Cache Invalidation
- Verify \`app/api/control/config/route.ts\` (or the specific \`/api/control/<resource>\` route) persists the field cleanly via \`adminDb()\`, calls \`writeAuditLog\`, and clears \`control:overview\` cache.
- Keep field names **exact camelCase** across Zod, Firestore, and Kotlin.

## 3. Dashboard UI Editor
- Add a labeled input/toggle in the matching control page (\`app/(dashboard)/control/events|banners|ads|borrow|earn|learn/page.tsx\`).
- Show inline save feedback via \`toast.success\` / \`toast.error\`.

## 4. Android Data Model & Listener
- Add the exact same field name (with safe default) to the data class in \`credbud_app/.../data/RemoteConfigManager.kt\`.
- Parse it safely from the Firestore \`DocumentSnapshot\` (e.g. \`doc.getString("...") ?: default\`, \`doc.getBoolean("...") ?: default\`, \`doc.getLong("...")?.toInt() ?: default\`).

## 5. Android UI Consumption & Verification
- Wire the \`StateFlow\` value into the Compose screen (\`HomeScreen\`, \`BorrowScreen\`, \`EarnScreen\`, \`LearnScreen\`, \`Navigation.kt\`, or \`ZineComponents.kt\`).
- Test: update the field in the dashboard -> confirm Firestore doc updated -> confirm Android updates live without restarting.`,
  },
  {
    id: "security-agent",
    filename: "agent-security.md",
    title: "Security & Rules Audit Playbook",
    audience: "Security reviewers and release engineers",
    summary: "Audit checklist for Firestore rules, 2FA sessions, CSRF origin checks, secrets hygiene, and automated alerts.",
    tags: ["security", "rules", "2fa", "mfa", "csrf", "audit"],
    content: `# Creditbuddy Security Audit — agent.md

## Audit Targets
1. **Secrets & Git Hygiene**
   - Verify \`.env.local\`, service accounts, and APKs/keystores are ignored by \`.gitignore\`.
   - Search staged diffs for \`AIza\`, \`re_\`, \`BEGIN PRIVATE KEY\`, or hardcoded Bearer tokens.
2. **Dashboard Fail-Closed Auth**
   - Confirm \`middleware.ts\` allows only explicit public routes (\`/login\`, \`/invite\`, \`/status\`, \`/api/public/status\`, \`/api/auth/session\`, \`/api/team/invite\`, \`/api/team/invite/accept\`, \`/api/health-check\`, \`/api/ingest\`).
   - Confirm \`app/(dashboard)/layout.tsx\` runs \`getServerSession()\` server-side (defense-in-depth).
   - Confirm every protected API route calls \`requireSession\` or \`requirePermission\`, which also enforces \`verifySameOrigin(req)\`.
   - Confirm \`clearSessionCacheForUid()\` runs on logout, role change, suspension, and session revocation.
3. **Firestore Rules (\`firestore.rules\`)**
   - \`auditor\`, \`auditor_invites\`, \`auditor_sessions\`, \`auditor_secrets\`, \`auditor_otps\`, \`admin_secrets\`, \`admin_team\`: \`allow read, write: if false;\`.
   - Users cannot self-modify \`role\`, \`admin\`, \`isAdmin\`, \`banned\`, \`isBanned\`, \`isFrozen\`.
   - Telemetry (\`app_logs\`, \`events\`, \`sessions\`) requires \`request.auth != null\` for \`create\`.
   - Default deny rule \`match /{document=**} { allow read, write: if false; }\` stays at the bottom.
4. **Live Smoke Test**
   - Unauthenticated GET on all \`/api/control/*\`, \`/api/ops/*\`, \`/api/team\`, \`/api/users\`, \`/api/security/sessions\`, \`/api/notifications/feed\` must return \`401\`.
   - Cross-origin POST \`/api/auth/session\` must return \`403\`.
   - Bogus \`x-api-key\` POST \`/api/ingest\` must return \`403\`.
   - Security headers present: \`X-Frame-Options: DENY\`, \`X-Content-Type-Options: nosniff\`, \`Referrer-Policy\`, \`Content-Security-Policy\`.`,
  },
  {
    id: "ops-agent",
    filename: "agent-ops.md",
    title: "Ops, Incidents & Resend Alerts Playbook",
    audience: "On-call admins, developers, and support leads",
    summary: "How automated emails fire, how to declare/resolve incidents, rotate keys, and recover from outages.",
    tags: ["ops", "incidents", "resend", "email", "maintenance", "runbook"],
    content: `# Creditbuddy Operations Runbook — agent.md

## Automated Email Alerts (\`lib/emailNotifier.ts\` via Resend)
Sender domain: \`onboard.creditbuddy.org.in\` (configured via \`RESEND_API_KEY\` and \`RESEND_FROM_EMAIL\`).
Recipients are pulled dynamically from active records in the \`auditor\` collection:
- **Fatal crash ingested (\`POST /api/ingest\`)**: \`Owner\`, \`Admin\`, \`Developer\` (15-min cooldown per fingerprint).
- **Incident declared (\`POST /api/ops/incidents\`)**: \`Owner\`, \`Admin\`, \`Developer\` (+ \`Support\` on Critical/Major).
- **Incident status updated (\`PATCH /api/ops/incidents\`)**: \`Owner\`, \`Admin\`, \`Developer\`, \`Support\`.
- **Maintenance mode toggled (\`PUT /api/control/config?scope=app\`)**: \`Owner\`, \`Admin\`, \`Developer\`, \`Support\`.
- **Urgent complaint escalation (\`PATCH /api/control/complaints/[id]\`)**: \`Owner\`, \`Admin\`, \`Support\`.
- **Emergency revoke-all sessions (\`POST /api/ops/audit\`)**: \`Owner\`, \`Admin\` (no cooldown).
- **Auditor role/status/2FA reset (\`PATCH /api/team/[uid]\`)**: affected member directly + \`Owner\`, \`Admin\` for suspension/revocation/2FA reset.

## Outage Response Steps
1. Open \`/incidents\` and click **Declare incident** (publishes immediately to \`/status\` and emails on-call team).
2. If mobile users are impacted by a broken release or backend outage, toggle **Maintenance mode** on Overview (\`/\`) or \`/control/events\`.
3. Inspect \`/errors\` and \`/logs\` to identify the failing version or endpoint.
4. After mitigation, click **Mark resolved** on \`/incidents\` and exit maintenance mode.

## Emergency Access Lockdown
- Single teammate: open \`/team\` -> **Inspect** / **Suspend** or **Revoke sessions**.
- All teammates: open \`/audit\` -> **Revoke other sessions** (invalidates all non-self MFA sessions + revokes Firebase refresh tokens + emails Admins).
- Rotate compromised keys in hosting env vars and redeploy: \`RESEND_API_KEY\`, \`INGESTION_API_KEY\`, \`SESSION_COOKIE_SECRET\`, \`MFA_ENCRYPTION_KEY\`.`,
  },
];

export const DOC_GROUPS: DocGroup[] = [
  {
    id: "start",
    title: "Start here",
    pages: [
      {
        id: "overview",
        groupId: "start",
        title: "Ecosystem overview",
        summary: "How the Android app, web control panel, Resend alerts, and single Firebase project fit together.",
        scope: "Ecosystem",
        tags: ["architecture", "firebase", "creditbuddy-main", "repos", "sync"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "paragraph",
            text: "Creditbuddy runs as two codebases connected to one shared Firebase project (`creditbuddy-main`). Every remote configuration change saved inside this dashboard writes through the Firebase Admin SDK and pushes live to the Android app via Firestore snapshot listeners.",
          },
          {
            type: "callout",
            tone: "lime",
            title: "Dashboard-only internal docs",
            text: "These docs live under the authenticated /docs route. Access requires both a valid Firebase session cookie (__session) and a verified 2-step session cookie (__mfa), enforced in middleware and server-side layout rendering.",
          },
          { type: "heading", id: "repositories", text: "Repositories & ownership" },
          {
            type: "table",
            headers: ["Component", "Repository", "Stack", "Baseline"],
            rows: [
              ["Android app", "github.com/creditbuddydevops/main-app (Private)", "Kotlin, Jetpack Compose, Material 3", "v1.7 (code 8)"],
              ["Control panel", "github.com/creditbuddydevops/credbud-panel", "Next.js 14, TypeScript, Tailwind, Admin SDK", "Active main"],
              ["Firebase project", "creditbuddy-main (749085018510)", "Auth, Firestore, FCM", "Shared prod"],
              ["Email delivery", "Resend (onboard.creditbuddy.org.in)", "Transactional OTP, invites, alert emails", "Verified"],
            ],
          },
          { type: "heading", id: "data-flow", text: "How live sync works" },
          {
            type: "list",
            items: [
              "Admin edits a setting, festival theme, banner, ad slot, loan product, or lesson inside this dashboard.",
              "Dashboard API route verifies __session + __mfa + RBAC permission, validates with Zod, updates Firestore via adminDb(), clears short-TTL cache, and writes an immutable entry to admin_audit.",
              "Android RemoteConfigManager.kt receives the Firestore snapshot update immediately with no APK release required.",
              "Mobile crashes and API telemetry post to POST /api/ingest (or authenticated Firestore writes) and surface in /errors, /logs, and automated Resend emails for FATAL crashes.",
            ],
          },
        ],
      },
      {
        id: "quickstart",
        groupId: "start",
        title: "Local quickstart",
        summary: "Run the dashboard and Android app locally with the right env vars and sign-in flow.",
        scope: "Ecosystem",
        tags: ["setup", "dev", "env", "npm", "gradle"],
        updated: "2026-12-30",
        blocks: [
          { type: "heading", id: "run-dashboard", text: "Run the web dashboard" },
          {
            type: "code",
            label: "PowerShell — local dev server",
            lang: "powershell",
            code: `Set-Location "credbud_ecosystem"
npm install
npm run dev
# Open http://localhost:3000/login and sign in with Google + 2FA`,
          },
          { type: "heading", id: "clean-build", text: "Clean production build check" },
          {
            type: "code",
            label: "PowerShell — clean Next.js 14 build",
            lang: "powershell",
            code: `Remove-Item -Recurse -Force -ErrorAction SilentlyContinue ".next"
npm run build`,
          },
          {
            type: "callout",
            tone: "warning",
            title: "NEXT_PUBLIC_* env vars are baked at build time",
            text: "Whenever you change NEXT_PUBLIC_APP_FIREBASE_* or NEXT_PUBLIC_DASHBOARD_URL, clear .next and run npm run build again so the client bundle picks up the updated values.",
          },
          { type: "heading", id: "top-admin", text: "Initial top admin access" },
          {
            type: "paragraph",
            text: "The bootstrapped top Admin account is creditbuddydevops@gmail.com (Google SSO sign-in, active Admin record in the auditor collection). Always enroll Authenticator App (TOTP) and store backup recovery codes.",
          },
        ],
      },
    ],
  },
  {
    id: "android",
    title: "Android app",
    pages: [
      {
        id: "android-architecture",
        groupId: "android",
        title: "App structure & key files",
        summary: "Where navigation, remote config, UI cards, security locks, and ViewModel logic live in credbud_app.",
        scope: "Android",
        tags: ["kotlin", "compose", "navigation", "viewmodel", "remoteconfig"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "table",
            headers: ["File", "Responsibility"],
            rows: [
              ["MainActivity.kt", "Extends FragmentActivity to support BiometricPrompt app lock and FLAG_SECURE."],
              ["Navigation.kt", "Handles maintenance gate, force-update gate, popup dialog, frozen/banned gate, 6 banner placements, handleRemoteAction, and tab enable flags."],
              ["data/RemoteConfigManager.kt", "Real-time Firestore listeners exposing StateFlows for app, borrow, earn, festivals, banners, ads, and learn."],
              ["viewmodel/CreditbuddyViewModel.kt", "Central state, wallet/credit/coin logic, and Play Review write guards."],
              ["ui/components/ZineComponents.kt", "HeroCreditCard (walletValidThru, walletTag, walletMotto) and editorial cards."],
              ["ui/screens/HomeScreen.kt", "Home wallet card, staggered credit lines (Emergency Medical in red), active festival/ticker/sponsor card."],
              ["ui/screens/BorrowScreen.kt", "One Day Cash, Personal Cash, Emergency Medical cards, Coming Soon waitlists, APR/KFS details."],
              ["ui/screens/EarnScreen.kt", "Spin wheel, coin flip, Watch & Earn ads, referrals, campus ambassador, daily streaks."],
              ["ui/screens/LearnScreen.kt", "Published modules, markdown reader, quizzes, and coin rewards."],
              ["security/SecurityManager.kt", "30s auto-lock biometric/PIN gate, FLAG_SECURE default ON, root/debugger/emulator check, HTTPS-only links."],
            ],
          },
          {
            type: "callout",
            tone: "info",
            title: "Keep the Android repo private",
            text: "main-app currently ships the client-side WhatsApp OTP provider integration directly inside WhatsAppOtpRepository.kt. Keep the repository Private and plan to move OTP dispatch server-side before wide public launch.",
          },
        ],
      },
      {
        id: "android-auth",
        groupId: "android",
        title: "Auth, binding & Play Review sandbox",
        summary: "Phone OTP + Google login, bidirectional phone/email binding, and strict read-only Google Play reviewer rules.",
        scope: "Android",
        tags: ["auth", "otp", "google", "binding", "play-console", "reviewer"],
        updated: "2026-12-30",
        blocks: [
          { type: "heading", id: "login-binding", text: "Phone <-> Google account binding" },
          {
            type: "list",
            items: [
              "Users can sign in via Phone OTP or Google Sign-In on SplashFlowScreen.kt.",
              "If a user signs in via Phone OTP, UserDetailsFormSheet.kt prompts them to link an email/Google account inside the app.",
              "If a user signs in via Google, UserDetailsFormSheet.kt prompts them to bind a mobile number inside the app.",
              "All login and detail sheets use .imePadding(), vertical scroll, and ImeAction.Done so fields never hide behind the keyboard.",
              "Universal OTP bypass codes (1234 / 123456) are completely removed from WhatsAppOtpRepository.kt and InfobipSmsRepository.kt.",
            ],
          },
          { type: "heading", id: "play-review", text: "Google Play Console review account" },
          {
            type: "paragraph",
            text: "PlayReviewAccount.kt provides a strictly read-only sandbox for Play Console app verification. Reviewer sessions cannot mutate loans, coin balances, profiles, complaints, waitlists, or Firestore documents.",
          },
          {
            type: "table",
            headers: ["Field", "Value"],
            rows: [
              ["Review phone", "Stored in Google Play Console App Access (removed from repo/docs)"],
              ["Review OTP", "Stored in Google Play Console App Access (removed from repo/docs)"],
              ["Sandbox UID", "play_reviewer_readonly"],
              ["Write access", "Blocked across all ViewModel and Firestore paths"],
            ],
          },
        ],
      },
      {
        id: "android-release",
        groupId: "android",
        title: "Build & APK release checklist",
        summary: "Reliable Kotlin 2.3 release builds, signing verification, zipalign, and preventing 'package invalid' errors.",
        scope: "Android",
        tags: ["gradle", "apk", "release", "zipalign", "signing"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "code",
            label: "PowerShell — clean release APK build",
            lang: "powershell",
            code: `Set-Location "credbud_app"
# Always clear Kotlin incremental cache to avoid compiler cache bugs
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "app\\build\\kotlin"
.\\gradlew :app:assembleRelease`,
          },
          {
            type: "list",
            items: [
              "Always bump versionCode (integer) and versionName before sharing a new APK.",
              "Keep signing keystore consistent across builds; mismatched signatures cause Android to reject installs as invalid/conflicting.",
              "Verify v1/v2/v3 signatures with apksigner and 16 KB page alignment with zipalign -c -P 16 4.",
              "Share the release APK via HTTPS link or Drive download — messaging apps sometimes truncate or alter partial APK files.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "dashboard",
    title: "Web dashboard",
    pages: [
      {
        id: "dashboard-auth",
        groupId: "dashboard",
        title: "Auth, 2FA & RBAC",
        summary: "Two-cookie fail-closed authentication, role permissions, CSRF protection, and session caching.",
        scope: "Dashboard",
        tags: ["auth", "2fa", "totp", "mfa", "rbac", "cookies", "csrf"],
        updated: "2026-12-30",
        blocks: [
          { type: "heading", id: "two-step", text: "Two-cookie session model" },
          {
            type: "list",
            items: [
              "Step 1 (__session): HTTP-only Firebase Admin session cookie (5 days), checked with revocation enabled against active auditor/{uid} status.",
              "Step 2 (__mfa): HMAC-signed cookie tied to a Firestore document in auditor_sessions with expiry, revoked flag, and User-Agent hash.",
              "Supported 2FA methods: Authenticator App (TOTP, encrypted with AES-256-GCM), Email 6-digit OTP (Resend), WhatsApp/SMS OTP (Renflair), and 8 single-use hashed backup codes.",
              "Short-TTL auth cache (15s in lib/cache.ts) speeds up navigation and is explicitly cleared on logout, role changes, suspension, and session revocation.",
            ],
          },
          { type: "heading", id: "rbac-roles", text: "Roles & permissions" },
          {
            type: "table",
            headers: ["Role", "Capabilities"],
            rows: [
              ["Owner / Admin", "Full access: remote control, users, complaints, alerts, FCM send, team invites/roles, security & audit, settings, PII."],
              ["Developer", "Remote control writes, feature flags, waitlist read, telemetry/errors/logs, alerts write. No team/settings/PII."],
              ["Support", "Users read/write, complaints read/write, waitlist read, remote control read, errors read, alerts read."],
              ["Viewer", "Read-only across analytics, users (masked), errors, data, flags, control, complaints, waitlist, alerts."],
            ],
          },
        ],
      },
      {
        id: "dashboard-apis",
        groupId: "dashboard",
        title: "API route reference",
        summary: "Complete map of server-side routes grouped by domain and required permission.",
        scope: "Dashboard",
        tags: ["api", "routes", "endpoints", "rest", "control", "ops"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "table",
            headers: ["Route", "Methods", "Auth / Permission", "Purpose"],
            rows: [
              ["/api/auth/session", "GET, POST, DELETE", "Public POST (same-origin) / Session", "Create, inspect, or revoke __session + __mfa."],
              ["/api/auth/2fa/*", "GET, POST", "Primary (__session)", "TOTP setup/verify, Email OTP, Mobile OTP, Backup codes, status."],
              ["/api/control/overview", "GET", "control:read", "Cached control room counts, active theme, credit lines, audit feed."],
              ["/api/control/config?scope=app|earn|borrow", "GET, PUT", "control:read / control:write", "Global app, earn, and borrow remote configs + maintenance email trigger."],
              ["/api/control/festivals(/[id])", "GET, POST, PATCH, DELETE", "control:read / control:write", "Festival theme presets and schedules."],
              ["/api/control/banners(/[id])", "GET, POST, PATCH, DELETE", "control:read / control:write", "In-app banners & launch dialogs across 6 placements."],
              ["/api/control/ads(/[id])", "GET, POST, PATCH, DELETE", "control:read / control:write", "Watch & Earn ad slots and Home sponsor configs."],
              ["/api/control/learn(/[id])", "GET, POST, PATCH, DELETE", "control:read / control:write", "Academy modules, quizzes, ordering, publishing."],
              ["/api/control/complaints(/[id])", "GET, PATCH, DELETE", "complaints:read / complaints:write", "Support ticket replies and urgent escalation emails."],
              ["/api/control/waitlist", "GET, PATCH", "waitlist:read / waitlist:write", "Borrow early-access waitlist review."],
              ["/api/control/flags(/[key])", "GET, POST, PATCH, DELETE", "flags:read / flags:write", "Feature flag toggles and rollouts."],
              ["/api/ops/alerts", "GET, POST, PATCH, DELETE", "alerts:read / alerts:write", "Threshold alert rules persisted in alert_rules."],
              ["/api/ops/audit", "GET, POST", "team:manage", "Audit trail, active counts, emergency revoke-all sessions."],
              ["/api/ops/incidents", "GET, POST, PATCH", "alerts:read / alerts:write", "Declare/resolve incidents + automated Resend email notices."],
              ["/api/ops/notifications", "GET, POST", "alerts:read / notifications:send", "FCM topic broadcast submission & dispatch history."],
              ["/api/team(/[uid])", "GET, POST, PATCH", "team:manage", "Auditor directory, invites, role/status updates, 2FA reset."],
              ["/api/security/sessions", "GET, POST, DELETE", "Session", "Self MFA status, backup code regen, revoke own session."],
              ["/api/ingest", "POST", "x-api-key (timing-safe)", "Mobile telemetry batch ingest + FATAL crash email alert."],
              ["/api/public/status", "GET", "Public (no PII)", "Live maintenance flag & incidents for /status."],
              ["/api/health-check", "GET", "Public (force-dynamic)", "Live Firestore & Auth connectivity check."],
            ],
          },
        ],
      },
    ],
  },
  {
    id: "sync",
    title: "Remote control & sync",
    pages: [
      {
        id: "remote-collections",
        groupId: "sync",
        title: "Remote config collections",
        summary: "Exact Firestore documents controlling maintenance, themes, banners, loans, rewards, and academy lessons.",
        scope: "Firebase",
        tags: ["app_config", "borrow_config", "earn_config", "festivals", "banners", "ads", "learn_modules"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "table",
            headers: ["Collection / Doc", "Managed on page", "Key fields consumed by Android"],
            rows: [
              ["app_config/global", "/ & /control/events", "maintenanceMode, maintenanceTitle/Message/Eta, minAppVersionCode, latestAppVersionName, updateUrl, walletMotto, walletValidThru, homeTickerText, homeSponsor*, supportEmail/Phone, enableBorrow/Earn/Learn/Ads/Complaints."],
              ["borrow_config/global", "/control/borrow", "globalWaitlistEnabled, disbursalNotice, products.{one_day|personal|emergency} (enabled, comingSoon, displayName, minAmount, maxAmount, aprPercent, processingFeePercent, tenuresDays, kfsTerms)."],
              ["earn_config/global", "/control/earn", "coinFlip*, spinWheel*, spinSlices[], watchAds*, campusAmbassador*, referralCodePrefix, referralReward*, referralTiers[], dailyStreakBonusCoins."],
              ["festivals/*", "/control/events", "enabled, priority, startAt, endAt, accentHex, secondaryHex, bannerBgHex, bannerTextHex, greetingTitle/Subtitle, badgeLabel, ctaText/Route, walletTag."],
              ["banners/*", "/control/banners", "title, body, placement (6 slots), tone, badgeText, ctaText/Link, targetVersion, dismissible, enabled, priority, startAt, endAt."],
              ["ads/*", "/control/ads", "title, sponsor, description, placement, ctaText, targetUrl, rewardCoins, durationSec, dailyCapPerUser, priority, enabled."],
              ["learn_modules/*", "/control/learn", "title, category, summary, bodyMarkdown, durationMin, rewardCoins, difficulty, order, published, questions[]."],
              ["feature_flags/*", "/flags", "key, description, type, value, rolloutPercent, environments[]."],
            ],
          },
          {
            type: "callout",
            tone: "info",
            title: "Safe links & routes",
            text: "Banner and announcement CTAs validate with safeRouteOrUrl(): allowed values are in-app route names (home, borrow, earn, learn, profile, transactions, wallet, support, settings), relative paths, creditbuddy:// deep links, or https:// URLs.",
          },
        ],
      },
    ],
  },
  {
    id: "security",
    title: "Firebase, security & email",
    pages: [
      {
        id: "firestore-rules",
        groupId: "security",
        title: "Firestore security model",
        summary: "Public-read remote control, owner-scoped financial docs, server-only auditor collections, and default deny.",
        scope: "Security",
        tags: ["firestore.rules", "auditor", "rbac", "security", "collections"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "table",
            headers: ["Tier", "Collections", "Access policy"],
            rows: [
              ["User-scoped", "users/{uid}, loans, transactions", "Owner or Admin read; owners cannot change role/admin/banned/isFrozen flags."],
              ["Remote control", "app_config, config, feature_flags, festivals, banners, ads, learn_modules, earn_config, borrow_config, incidents", "Public read; Admin write only (all dashboard writes go via Admin SDK)."],
              ["Support & waitlist", "complaints, waitlist", "Signed-in create scoped to own userId; owner/Admin read; Admin update/delete."],
              ["Telemetry", "app_logs, events, sessions, presence", "Signed-in create; Admin read/manage (presence owner-scoped)."],
              ["Server-only", "auditor, auditor_invites, auditor_sessions, auditor_secrets, auditor_otps, admin_secrets, admin_team, alert_rules, notifications", "allow read, write: if false — Admin SDK exclusively."],
            ],
          },
          {
            type: "callout",
            tone: "warning",
            title: "Deploy rules via Firebase Console if CLI returns 403",
            text: "If firebase deploy --only firestore:rules fails with HTTP 403 (serviceusage.serviceUsageConsumer), either run firebase login --reauth with the owner account or paste firestore.rules directly into Firebase Console -> Firestore -> Rules and click Publish.",
          },
        ],
      },
      {
        id: "automated-emails",
        groupId: "security",
        title: "Automated Resend emails",
        summary: "How automated emails alert the right teammates on crashes, incidents, maintenance changes, and security events.",
        scope: "Security",
        tags: ["resend", "email", "alerts", "otp", "invites", "cooldown"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "paragraph",
            text: "Emails are sent through Resend using the verified domain onboard.creditbuddy.org.in (lib/auditor.ts + lib/emailNotifier.ts). Recipient lists are queried dynamically from active records in the auditor collection and filtered by role. All user-controlled text is HTML-escaped.",
          },
          {
            type: "table",
            headers: ["Trigger", "Recipients", "Cooldown / Notes"],
            rows: [
              ["FATAL crash via POST /api/ingest", "Owner, Admin, Developer", "15-min cooldown per fingerprint to avoid inbox floods."],
              ["Incident declared (/api/ops/incidents POST)", "Owner, Admin, Developer (+ Support on Critical/Major)", "Immediate on declare."],
              ["Incident updated / resolved (PATCH)", "Owner, Admin, Developer, Support", "Immediate status notification."],
              ["Maintenance mode toggled ON/OFF", "Owner, Admin, Developer, Support", "Fires only when boolean changes."],
              ["Complaint escalated to urgent", "Owner, Admin, Support", "Fires when priority flips to urgent."],
              ["Emergency revoke-all sessions", "Owner, Admin", "No cooldown; always notifies top admins."],
              ["Team role/status/2FA reset", "Affected user directly + Admins on suspend/revoke/reset", "Includes exact change summary."],
              ["Team invitation & Email 2FA OTP", "Target recipient", "Single-use 48h invite link / 6-digit OTP."],
            ],
          },
        ],
      },
      {
        id: "env-vars",
        groupId: "security",
        title: "Environment variables reference",
        summary: "Every env var name required in local .env.local and production hosting (never commit values).",
        scope: "Security",
        tags: ["env", "secrets", "vercel", "hosting", "resend", "renflair"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "table",
            headers: ["Variable name", "Scope", "Purpose"],
            rows: [
              ["FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY", "Server only", "Firebase Admin SDK credentials for creditbuddy-main."],
              ["NEXT_PUBLIC_APP_FIREBASE_* (7 keys)", "Build-time public", "Firebase Web SDK config for Google Sign-In on /login and /invite."],
              ["SESSION_COOKIE_SECRET", "Server only", "Signing key for session integrity."],
              ["MFA_ENCRYPTION_KEY", "Server only", "AES-256-GCM TOTP encryption and HMAC __mfa cookie signing."],
              ["INGESTION_API_KEY", "Server only", "Shared secret checked via timing-safe comparison on POST /api/ingest."],
              ["RESEND_API_KEY", "Server only", "Resend API key for OTP, invites, and automated issue emails."],
              ["RESEND_FROM_EMAIL", "Server only", "Verified sender (e.g. Creditbuddy Security <no-reply@onboard.creditbuddy.org.in>)."],
              ["RENFLAIR_API_KEY", "Server only", "WhatsApp/SMS OTP gateway for 2FA."],
              ["NEXT_PUBLIC_DASHBOARD_URL", "Server + client", "Canonical HTTPS dashboard origin used in email CTA and invite links."],
            ],
          },
        ],
      },
    ],
  },
  {
    id: "ops",
    title: "Operations & runbooks",
    pages: [
      {
        id: "troubleshooting",
        groupId: "ops",
        title: "Troubleshooting runbook",
        summary: "Fast fixes for the most common Firebase, Next.js, 2FA, and Android build issues.",
        scope: "Ops",
        tags: ["errors", "troubleshooting", "403", "unauthorized-domain", "indexes", "bom", "fcm"],
        updated: "2026-12-30",
        blocks: [
          {
            type: "table",
            headers: ["Symptom", "Root cause", "Fix"],
            rows: [
              ["auth/unauthorized-domain on Google login", "Domain missing from Firebase Auth allowlist", "Add localhost / production domain in Firebase Console -> Auth -> Settings -> Authorized domains."],
              ["firebase deploy returns HTTP 403", "CLI signed into an account without IAM access", "Run firebase login --reauth with the owner account, or paste rules in Firebase Console."],
              ["Next.js build throws PageNotFoundError ENOENT", "Stale .next cache from interrupted build", "Delete .next folder and re-run npm run build."],
              ["Telemetry cards show 0 despite live docs", "Missing Firestore composite index swallowed by catch", "Check query with Admin SDK; use single-field range + in-memory sort or deploy firestore.indexes.json."],
              ["Push broadcasts submit but devices receive nothing", "Android client has not subscribed to FCM topics yet", "Register FirebaseMessaging.getInstance().subscribeToTopic(\"all\") in credbud_app."],
              ["PowerShell broke first line of .env.local", "Windows PowerShell 5.1 writes UTF-8 BOM", "Strip leading 0xEF 0xBB 0xBF bytes so .env.local is plain UTF-8 without BOM."],
              ["Android APK says 'package appears invalid'", "Corrupted transfer, mismatched signing key, or lower versionCode", "Clear app/build/kotlin, bump versionCode, rebuild release, verify apksigner + zipalign."],
            ],
          },
        ],
      },
    ],
  },
];

export const ALL_DOC_PAGES: DocPage[] = DOC_GROUPS.flatMap((g) => g.pages);
