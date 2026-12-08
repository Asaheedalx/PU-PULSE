export const ROLES = {
  ADMIN: 'ADMIN',
  SUPERVISOR: 'SUPERVISOR',
  RATECH: 'RATECH',
  POLLING_AGENT: 'POLLING_AGENT',
} as const;

export type UserRole = (typeof ROLES)[keyof typeof ROLES];

export const ALL_ROLES: UserRole[] = Object.values(ROLES);

export const AUTH_MODES = {
  TRAINING: 'TRAINING',
  ELECTION_DAY: 'ELECTION_DAY',
} as const;

export type AuthMode = (typeof AUTH_MODES)[keyof typeof AUTH_MODES];

export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  INVITES_CREATE: 'invites:create',
  INVITES_READ: 'invites:read',
  INVITES_REVOKE: 'invites:revoke',
  ACTIVATION_CODES_CREATE: 'activation_codes:create',
  ACTIVATION_CODES_READ: 'activation_codes:read',
  ACTIVATION_CODES_REVOKE: 'activation_codes:revoke',
  FIELD_OPERATIONS: 'field:operations',
  WARD_DASHBOARD_VIEW: 'ward_dashboard:view',
  TECH_ESCALATIONS_MANAGE: 'tech_escalations:manage',
  LOGISTICS_MANAGE: 'logistics:manage',
  ANOMALIES_REVIEW: 'anomalies:review',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  [ROLES.ADMIN]: [
    PERMISSIONS.USERS_READ,
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.INVITES_CREATE,
    PERMISSIONS.INVITES_READ,
    PERMISSIONS.INVITES_REVOKE,
    PERMISSIONS.ACTIVATION_CODES_CREATE,
    PERMISSIONS.ACTIVATION_CODES_READ,
    PERMISSIONS.ACTIVATION_CODES_REVOKE,
    PERMISSIONS.FIELD_OPERATIONS,
    PERMISSIONS.WARD_DASHBOARD_VIEW,
    PERMISSIONS.TECH_ESCALATIONS_MANAGE,
    PERMISSIONS.LOGISTICS_MANAGE,
    PERMISSIONS.ANOMALIES_REVIEW,
  ],
  [ROLES.SUPERVISOR]: [
    PERMISSIONS.ACTIVATION_CODES_CREATE,
    PERMISSIONS.ACTIVATION_CODES_READ,
    PERMISSIONS.ACTIVATION_CODES_REVOKE,
    PERMISSIONS.WARD_DASHBOARD_VIEW,
    PERMISSIONS.LOGISTICS_MANAGE,
    PERMISSIONS.ANOMALIES_REVIEW,
  ],
  [ROLES.RATECH]: [
    PERMISSIONS.WARD_DASHBOARD_VIEW,
    PERMISSIONS.TECH_ESCALATIONS_MANAGE,
  ],
  [ROLES.POLLING_AGENT]: [
    PERMISSIONS.FIELD_OPERATIONS,
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

