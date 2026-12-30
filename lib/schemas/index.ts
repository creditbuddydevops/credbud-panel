import { z } from "zod";
import { safeRouteOrUrl, safeUrl } from "@/lib/security";

const SafeUrlString = z
  .string()
  .max(500)
  .refine((v) => safeUrl(v), "URL must be http(s), creditbuddy://, or a relative path")
  .optional()
  .or(z.literal(""));

const SafeRouteOrUrlString = z
  .string()
  .max(500)
  .refine(
    (v) => safeRouteOrUrl(v),
    "Use an in-app route (home, borrow, earn, learn, profile), relative path, creditbuddy://, or http(s) URL"
  )
  .optional()
  .or(z.literal(""));

const HexColor = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a 6-digit hex code like #D8FF54");

export const LoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const UserActionSchema = z.object({
  action: z.enum(["disable", "enable", "revokeSessions", "sendPasswordReset", "delete", "setClaim"]),
  uid: z.string().min(1, "UID is required"),
  claimKey: z.string().optional(),
  claimValue: z.any().optional(),
  reason: z.string().optional(),
});

export const UserAdminPatchSchema = z.object({
  disabled: z.boolean().optional(),
  revokeSessions: z.boolean().optional(),
  reason: z.string().max(240).optional(),
  firestoreUpdates: z
    .object({
      creditLimit: z.number().min(0).max(500000).optional(),
      oneDayLimit: z.number().min(0).max(100000).optional(),
      emergencyLimit: z.number().min(0).max(200000).optional(),
      coins: z.number().int().min(0).max(10000000).optional(),
      cibilScore: z.number().int().min(300).max(900).optional(),
      streakDays: z.number().int().min(0).max(3650).optional(),
      isKycCompleted: z.boolean().optional(),
      isFrozen: z.boolean().optional(),
      isBanned: z.boolean().optional(),
      adminNote: z.string().max(400).optional(),
    })
    .optional(),
});

export const FeatureFlagSchema = z.object({
  key: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9_-]+$/, "Lowercase letters, numbers, dashes, and underscores only"),
  description: z.string().min(1).max(300),
  type: z.enum(["boolean", "string", "number", "json"]),
  value: z.union([z.boolean(), z.string().max(4000), z.number(), z.record(z.any()), z.array(z.any())]),
  rolloutPercent: z.number().min(0).max(100),
  environments: z.array(z.enum(["production", "staging", "dev"])).min(1),
});

export const AlertRuleSchema = z.object({
  name: z.string().min(3).max(120),
  metric: z.string().min(2).max(80),
  operator: z.enum([">", "<", "==", ">="]),
  threshold: z.number(),
  windowMin: z.number().int().positive(),
  severity: z.enum(["FATAL", "ERROR", "WARN"]),
  channels: z.array(z.enum(["Email", "Slack", "Telegram", "Webhook"])).min(1),
  cooldownMin: z.number().int().positive(),
  enabled: z.boolean().default(true),
});

export const AnnouncementSchema = z.object({
  title: z.string().min(3).max(120),
  body: z.string().min(5).max(800),
  image: SafeUrlString,
  ctaText: z.string().max(40).optional(),
  ctaLink: SafeRouteOrUrlString,
  targetVersion: z.string().max(32).optional(),
  startAt: z.string(),
  endAt: z.string(),
});

// ---------------- Remote Control Schemas ----------------

export const AppConfigSchema = z.object({
  maintenanceMode: z.boolean().default(false),
  maintenanceTitle: z.string().min(1).max(100).default("Scheduled Maintenance"),
  maintenanceMessage: z.string().max(400).default("We are upgrading Creditbuddy systems. Please check back shortly."),
  maintenanceEta: z.string().max(80).default(""),
  minAppVersionCode: z.number().int().min(1).max(10000).default(1),
  latestAppVersionName: z.string().max(24).default("1.2"),
  forceUpdateMessage: z.string().max(300).default("A newer version of Creditbuddy is required to continue."),
  updateUrl: SafeUrlString,
  activeFestivalId: z.string().max(64).default(""),
  walletMotto: z.string().max(60).default("YOUR CREDIT. YOUR RULES."),
  walletValidThru: z.string().max(12).default("12/29"),
  homeTickerText: z.string().max(160).default(""),
  homeSponsorTitle: z.string().max(80).default(""),
  homeSponsorSubtitle: z.string().max(160).default(""),
  homeSponsorCta: z.string().max(40).default("View offer"),
  homeSponsorUrl: SafeUrlString,
  homeSponsorImageUrl: SafeUrlString,
  homeSponsorEnabled: z.boolean().default(false),
  supportEmail: z.string().email().optional().or(z.literal("")),
  supportPhone: z.string().max(20).optional().or(z.literal("")),
  enableComplaints: z.boolean().default(true),
  enableAds: z.boolean().default(true),
  enableLearn: z.boolean().default(true),
  enableEarn: z.boolean().default(true),
  enableBorrow: z.boolean().default(true),
});

export const FestivalSchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
  preset: z.enum(["diwali", "holi", "newyear", "republic", "independence", "eid", "christmas", "custom"]).default("custom"),
  enabled: z.boolean().default(false),
  priority: z.number().int().min(0).max(100).default(10),
  startAt: z.string().max(40),
  endAt: z.string().max(40),
  accentHex: HexColor.default("#D8FF54"),
  secondaryHex: HexColor.default("#C575F8"),
  bannerBgHex: HexColor.default("#181818"),
  bannerTextHex: HexColor.default("#FFFFFF"),
  greetingTitle: z.string().min(2).max(100),
  greetingSubtitle: z.string().max(200).default(""),
  badgeLabel: z.string().max(32).default(""),
  ctaText: z.string().max(40).default(""),
  ctaRoute: z.string().max(80).default(""),
  walletTag: z.string().max(28).default(""),
  heroImageUrl: SafeUrlString,
  walletArtUrl: SafeUrlString,
});

export const BannerSchema = z.object({
  title: z.string().min(2).max(120),
  body: z.string().min(2).max(600),
  displayType: z.enum(["banner", "popup"]).default("banner"),
  placement: z.enum(["home_top", "popup_launch", "borrow_top", "earn_top", "learn_top", "profile_top"]).default("home_top"),
  popupFrequency: z.enum(["every_open", "once_per_day", "once_ever"]).default("once_per_day"),
  tone: z.enum(["lime", "lavender", "carbon", "red", "white"]).default("lavender"),
  badgeText: z.string().max(28).default(""),
  imageUrl: SafeUrlString,
  ctaText: z.string().max(40).default(""),
  secondaryCtaText: z.string().max(40).default("Close"),
  ctaLink: SafeRouteOrUrlString,
  targetVersion: z.string().max(24).default(""),
  dismissible: z.boolean().default(true),
  enabled: z.boolean().default(true),
  priority: z.number().int().min(0).max(100).default(10),
  startAt: z.string().max(40).default(""),
  endAt: z.string().max(40).default(""),
});

export const AdSlotSchema = z.object({
  title: z.string().min(2).max(100),
  sponsor: z.string().min(1).max(60),
  description: z.string().max(240).default(""),
  placement: z.enum(["watch_earn", "home_native", "earn_banner", "interstitial_soft"]).default("watch_earn"),
  ctaText: z.string().max(40).default("Watch ad"),
  targetUrl: SafeUrlString,
  mediaUrl: SafeUrlString,
  rewardCoins: z.number().int().min(0).max(500).default(10),
  durationSec: z.number().int().min(0).max(120).default(15),
  dailyCapPerUser: z.number().int().min(1).max(50).default(5),
  priority: z.number().int().min(0).max(100).default(10),
  enabled: z.boolean().default(true),
});

export const QuizQuestionSchema = z.object({
  question: z.string().min(3).max(300),
  options: z.array(z.string().min(1).max(140)).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().max(300).default(""),
});

export const LearnModuleSchema = z.object({
  title: z.string().min(2).max(120),
  category: z.enum(["Credit", "Budgeting", "UPI & Safety", "Emergency", "Investing", "Taxes"]).default("Credit"),
  summary: z.string().min(5).max(400),
  bodyMarkdown: z.string().min(10).max(10000),
  durationMin: z.number().int().min(1).max(120).default(3),
  rewardCoins: z.number().int().min(0).max(1000).default(25),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).default("Beginner"),
  coverUrl: SafeUrlString,
  order: z.number().int().min(0).max(999).default(1),
  published: z.boolean().default(false),
  questions: z.array(QuizQuestionSchema).max(15).default([]),
});

export const WheelSliceSchema = z.object({
  label: z.string().min(1).max(24),
  coins: z.number().int().min(0).max(10000),
  weight: z.number().int().min(1).max(100),
  colorHex: HexColor,
});

export const ReferralTierSchema = z.object({
  label: z.string().min(1).max(40),
  minReferrals: z.number().int().min(1).max(1000),
  bonusCoins: z.number().int().min(0).max(50000),
  perk: z.string().max(100).default(""),
});

export const EarnConfigSchema = z.object({
  coinFlipEnabled: z.boolean().default(true),
  coinFlipRewardWin: z.number().int().min(0).max(500).default(20),
  coinFlipRewardLose: z.number().int().min(0).max(100).default(5),
  coinFlipDailyCap: z.number().int().min(0).max(20).default(3),
  spinWheelEnabled: z.boolean().default(true),
  spinWheelDailyCap: z.number().int().min(0).max(10).default(1),
  spinSlices: z.array(WheelSliceSchema).min(2).max(12),
  watchAdsEnabled: z.boolean().default(true),
  watchAdsDailyCap: z.number().int().min(0).max(30).default(5),
  watchAdsDefaultCoins: z.number().int().min(0).max(200).default(10),
  campusAmbassadorEnabled: z.boolean().default(true),
  campusAmbassadorTitle: z.string().max(80).default("Campus Ambassador"),
  campusAmbassadorPrompt: z.string().max(300).default("Share Creditbuddy with 5 classmates to unlock bonus credit rewards."),
  campusAmbassadorRewardCoins: z.number().int().min(0).max(5000).default(250),
  referralCodePrefix: z.string().max(8).regex(/^[A-Z0-9]+$/).default("CB"),
  referralRewardInviter: z.number().int().min(0).max(5000).default(100),
  referralRewardInvitee: z.number().int().min(0).max(5000).default(50),
  referralTiers: z.array(ReferralTierSchema).max(6),
  dailyStreakBonusCoins: z.number().int().min(0).max(500).default(15),
});

export const LoanProductConfigSchema = z.object({
  enabled: z.boolean().default(true),
  comingSoon: z.boolean().default(true),
  comingSoonTitle: z.string().max(80).default("Priority access opening soon"),
  comingSoonNote: z.string().max(240).default("Join the waitlist to be notified when disbursals open."),
  displayName: z.string().min(2).max(60),
  tagline: z.string().max(120).default(""),
  minAmount: z.number().int().min(0).max(500000),
  maxAmount: z.number().int().min(0).max(500000),
  aprPercent: z.number().min(0).max(60),
  processingFeePercent: z.number().min(0).max(15),
  tenuresDays: z.array(z.number().int().min(1).max(730)).min(1).max(10),
  nbfcPartner: z.string().max(100).default("RBI-registered partner NBFC"),
  coolingOffDays: z.number().int().min(0).max(30).default(3),
  kfsTerms: z.string().max(1200).default(""),
});

export const BorrowConfigSchema = z.object({
  globalWaitlistEnabled: z.boolean().default(true),
  disbursalNotice: z.string().max(300).default("All loans are subject to KYC verification and partner NBFC approval."),
  products: z.object({
    one_day: LoanProductConfigSchema,
    personal: LoanProductConfigSchema,
    emergency: LoanProductConfigSchema,
  }),
});

export const ComplaintUpdateSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  adminReply: z.string().max(1500).optional(),
  internalNote: z.string().max(1000).optional(),
});

export const WaitlistUpdateSchema = z.object({
  status: z.enum(["waiting", "invited", "approved", "rejected"]),
  adminNote: z.string().max(300).optional(),
});

export const PushNotificationSchema = z.object({
  title: z.string().min(2).max(120),
  body: z.string().min(2).max(500),
  targetAudience: z.enum(["all", "android_v2", "beta_testers", "inactive_users"]),
  deepLink: SafeUrlString,
  dataPayload: z.record(z.string()).optional(),
});

export const IngestionLogSchema = z.object({
  level: z.enum(["FATAL", "ERROR", "WARN", "INFO", "DEBUG"]),
  tag: z.string().max(80),
  message: z.string().max(2000),
  userId: z.string().max(128).optional(),
  installId: z.string().max(128).optional(),
  sessionId: z.string().max(128).optional(),
  appVersion: z.string().max(40),
  device: z.string().max(120),
  androidVersion: z.union([z.number(), z.string()]),
  country: z.string().max(8).optional(),
  screen: z.string().max(120).optional(),
  timestamp: z.any().optional(),
  url: z.string().max(500).optional(),
  method: z.enum(["GET", "POST", "PUT", "DELETE", "PATCH"]).optional(),
  statusCode: z.number().nullable().optional(),
  durationMs: z.number().optional(),
  responseBytes: z.number().optional(),
  isFailure: z.boolean().optional(),
  errorType: z.string().max(120).optional(),
  sampleRate: z.number().optional(),
  exception: z.string().max(500).optional(),
  stackTrace: z.string().max(8000).optional(),
  fingerprint: z.string().max(64).optional(),
  thread: z.string().max(80).optional(),
  recovered: z.boolean().optional(),
});

export const TimeRangeQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  range: z.enum(["15m", "1h", "24h", "7d", "30d", "custom"]).default("24h"),
  appVersion: z.string().optional(),
  environment: z.string().optional(),
});

export const LogsQuerySchema = z.object({
  level: z.string().optional(),
  tag: z.string().optional(),
  userId: z.string().optional(),
  appVersion: z.string().optional(),
  device: z.string().optional(),
  statusCode: z.coerce.number().optional(),
  text: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(1000).default(50),
});

export const UsersQuerySchema = z.object({
  search: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(1000).default(50),
});
