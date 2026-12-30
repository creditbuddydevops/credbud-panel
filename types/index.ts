export type Severity = 'FATAL' | 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';

export type IssueStatus = 'Unresolved' | 'Investigating' | 'Resolved' | 'Ignored' | 'Regressed';

export type UserStatus = 'active' | 'disabled' | 'unverified';

export type AdminRole = 'Owner' | 'Admin' | 'Developer' | 'Support' | 'Viewer';

export interface LogEntry {
  id: string;
  level: Severity;
  tag: string;
  message: string;
  userId?: string;
  sessionId?: string;
  appVersion: string;
  device: string;
  androidVersion: string;
  timestamp: string;
  url?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  statusCode?: number;
  durationMs?: number;
  exception?: string;
  stackTrace?: string;
  fingerprint?: string;
  extra?: Record<string, any>;
}

export interface Issue {
  id: string;
  fingerprint: string;
  title: string;
  exceptionClass: string;
  occurrences: number;
  usersAffected: number;
  firstSeen: string;
  lastSeen: string;
  versions: string[];
  status: IssueStatus;
  assignee?: {
    uid: string;
    name: string;
    email: string;
  };
  sampleStackTrace?: string;
  breadcrumbs?: Array<{
    timestamp: string;
    type: 'screen' | 'api' | 'tap' | 'lifecycle';
    message: string;
  }>;
}

export interface UserItem {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  photoURL?: string;
  authProviders: ('google' | 'password' | 'phone' | 'anonymous')[];
  createdAt: string;
  lastSignInAt: string;
  lastActiveAt: string;
  appVersion: string;
  device: string;
  country: string;
  status: UserStatus;
  errorCount30d: number;
  customClaims?: Record<string, any>;
}

export interface SessionItem {
  id: string;
  userId: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  screensCount: number;
  eventCount: number;
  crashed: boolean;
  device: string;
  appVersion: string;
  network: 'WiFi' | '5G' | '4G' | 'Offline';
  country: string;
  screensTraversed?: string[];
}

export interface ApiEndpointItem {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  requests: number;
  errorPercent: number;
  p50: number;
  p95: number;
  p99: number;
  lastFailure?: string;
  health: 'healthy' | 'degraded' | 'failing';
  statusDistribution: {
    s2xx: number;
    s3xx: number;
    s4xx: number;
    s5xx: number;
  };
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  operator: '>' | '<' | '==' | '>=';
  threshold: number;
  windowMin: number;
  severity: 'FATAL' | 'ERROR' | 'WARN';
  channels: ('Email' | 'Slack' | 'Telegram' | 'Webhook')[];
  enabled: boolean;
  cooldownMin: number;
  lastTriggered?: string;
}

export interface IncidentItem {
  id: string;
  title: string;
  impact: 'Critical' | 'Major' | 'Minor';
  status: 'Investigating' | 'Identified' | 'Monitoring' | 'Resolved';
  components: string[];
  startedAt: string;
  resolvedAt?: string;
  updates: Array<{
    timestamp: string;
    message: string;
    status: string;
  }>;
}

export interface FeatureFlagItem {
  key: string;
  description: string;
  type: 'boolean' | 'string' | 'number' | 'json';
  value: any;
  rolloutPercent: number;
  environments: ('production' | 'staging' | 'dev')[];
  updatedBy: string;
  updatedAt: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  image?: string;
  ctaText?: string;
  ctaLink?: string;
  targetVersion?: string;
  startAt: string;
  endAt: string;
  impressions: number;
  clicks: number;
  dismissRatePercent: number;
  status: 'active' | 'scheduled' | 'expired';
}

export interface PushNotificationItem {
  id: string;
  title: string;
  body: string;
  targetAudience: string;
  sentAt: string;
  sentCount: number;
  deliveredCount: number;
  openedCount: number;
  failedCount: number;
}

export interface CloudFunctionItem {
  id: string;
  name: string;
  triggerType: 'Callable' | 'HTTP' | 'Firestore' | 'Schedule';
  region: string;
  runtime: string;
  invocations: number;
  errors: number;
  avgDurationMs: number;
  memoryMb: number;
  lastRun: string;
  status: 'Active' | 'Idle' | 'Failing';
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  before?: any;
  after?: any;
  ip: string;
  userAgent: string;
  timestamp: string;
}

export interface AdminMemberItem {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: string[];
  lastActive: string;
}
