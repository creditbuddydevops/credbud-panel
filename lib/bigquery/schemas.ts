import { z } from "zod";

export const crashlyticsOverviewSchema = z.object({
  totalEvents: z.number(),
  fatalCount: z.number(),
  nonFatalCount: z.number(),
  anrCount: z.number(),
  affectedInstallations: z.number(),
  crashFreeUsersRate: z.number(),
});

export type CrashlyticsOverview = z.infer<typeof crashlyticsOverviewSchema>;

export const crashlyticsIssueSchema = z.object({
  issueId: z.string(),
  title: z.string(),
  subtitle: z.string().optional(),
  errorType: z.string(),
  eventCount: z.number(),
  affectedUsers: z.number(),
  firstSeen: z.string(),
  lastSeen: z.string(),
  appVersions: z.array(z.string()),
  topDevice: z.string().optional(),
  topOs: z.string().optional(),
});

export type CrashlyticsIssue = z.infer<typeof crashlyticsIssueSchema>;

export const gaActiveUsersSchema = z.object({
  dau: z.number(),
  wau: z.number(),
  mau: z.number(),
  stickiness: z.number(),
  newUsers: z.number(),
  returningUsers: z.number(),
  dailySeries: z.array(
    z.object({
      date: z.string(),
      users: z.number(),
      newUsers: z.number(),
    })
  ),
});

export type GaActiveUsers = z.infer<typeof gaActiveUsersSchema>;

export const bqCostSummarySchema = z.object({
  totalCostEstimateUsd: z.number(),
  totalBytesBilled: z.number(),
  jobCount: z.number(),
  dailyCosts: z.array(
    z.object({
      date: z.string(),
      costUsd: z.number(),
      bytesBilled: z.number(),
    })
  ),
  topQueries: z.array(
    z.object({
      query: z.string(),
      bytesBilled: z.number(),
      estimatedCostUsd: z.number(),
      user: z.string(),
      timestamp: z.string(),
    })
  ),
});

export type BqCostSummary = z.infer<typeof bqCostSummarySchema>;
