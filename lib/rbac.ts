import { AdminRole } from '@/types';

export const ROLE_PERMISSIONS: Record<AdminRole, string[]> = {
  Owner: [
    'analytics:read',
    'users:read',
    'users:write',
    'data:read',
    'data:write',
    'errors:read',
    'errors:write',
    'flags:read',
    'flags:write',
    'control:read',
    'control:write',
    'complaints:read',
    'complaints:write',
    'waitlist:read',
    'waitlist:write',
    'alerts:read',
    'alerts:write',
    'notifications:send',
    'team:manage',
    'settings:manage',
    'pii:read',
  ],
  Admin: [
    'analytics:read',
    'users:read',
    'users:write',
    'data:read',
    'data:write',
    'errors:read',
    'errors:write',
    'flags:read',
    'flags:write',
    'control:read',
    'control:write',
    'complaints:read',
    'complaints:write',
    'waitlist:read',
    'waitlist:write',
    'alerts:read',
    'alerts:write',
    'notifications:send',
    'team:manage',
    'settings:manage',
    'pii:read',
  ],
  Developer: [
    'analytics:read',
    'users:read',
    'data:read',
    'errors:read',
    'errors:write',
    'flags:read',
    'flags:write',
    'control:read',
    'control:write',
    'waitlist:read',
    'alerts:read',
    'alerts:write',
  ],
  Support: [
    'analytics:read',
    'users:read',
    'users:write',
    'errors:read',
    'control:read',
    'complaints:read',
    'complaints:write',
    'waitlist:read',
    'alerts:read',
  ],
  Viewer: [
    'analytics:read',
    'users:read',
    'errors:read',
    'data:read',
    'flags:read',
    'control:read',
    'complaints:read',
    'waitlist:read',
    'alerts:read',
  ],
};

export function hasPermission(role: AdminRole, permission: string): boolean {
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}

export function maskPii(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const name = parts[0];
  const maskedName = name.length > 2 ? `${name.slice(0, 2)}***${name.slice(-1)}` : `${name}***`;
  return `${maskedName}@${parts[1]}`;
}
