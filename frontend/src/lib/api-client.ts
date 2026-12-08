export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'RATECH' | 'POLLING_AGENT';
export type AuthMode = 'TRAINING' | 'ELECTION_DAY';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  wardCode?: string;
  assignedPuId?: string;
  createdAt?: string;
}

export interface AuthSession {
  accessToken: string;
  mode: AuthMode;
  role: UserRole;
  user?: AuthUser;
  mapping?: {
    puId: string;
    wardCode: string;
    role: UserRole;
    agentLabel?: string | null;
    boundDeviceId?: string | null;
    activatedAt?: string | null;
  };
  isDemo: boolean;
}

export interface InviteRecord {
  id: string;
  email: string;
  fullName?: string;
  role: UserRole;
  wardCode?: string;
  assignedPuId?: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
}

export interface ActivationCodeRecord {
  id: string;
  codeHint: string;
  puId: string;
  wardCode: string;
  role: UserRole;
  agentLabel?: string;
  status: 'ACTIVE' | 'USED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
  usedAt?: string | null;
  boundDeviceId?: string | null;
  createdAt: string;
}

const SESSION_KEY = 'populse_auth_session_v2';
const RUNTIME_API_URL_KEY = 'populse_runtime_api_url_v1';
const DEMO_USERS_KEY = 'populse_demo_users_v1';
const DEMO_INVITES_KEY = 'populse_demo_invites_v1';
const DEMO_CODES_KEY = 'populse_demo_codes_v1';

const ENV_API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const override = localStorage.getItem(RUNTIME_API_URL_KEY)?.trim();
    if (override) return override.replace(/\/$/, '');
  }
  return ENV_API_BASE_URL;
}

export function setRuntimeApiBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = url.trim().replace(/\/$/, '');
  if (!cleaned) {
    localStorage.removeItem(RUNTIME_API_URL_KEY);
  } else {
    localStorage.setItem(RUNTIME_API_URL_KEY, cleaned);
  }
  // Clear session when switching between Demo Mode and a Live Backend
  localStorage.removeItem(SESSION_KEY);
}

export function getRuntimeApiOverride(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(RUNTIME_API_URL_KEY) || '';
}

export function isDemoMode(): boolean {
  return !getApiBaseUrl();
}

// Backwards-compatible static snapshot (use isDemoMode() for live runtime checks)
export const IS_DEMO_MODE = !ENV_API_BASE_URL;

export async function testBackendHealth(baseUrl: string): Promise<{ ok: boolean; status?: string; error?: string }> {
  const cleaned = baseUrl.trim().replace(/\/$/, '');
  if (!cleaned) return { ok: false, error: 'Please enter a valid URL.' };
  try {
    const res = await fetch(`${cleaned}/api/v1/health`, {
      headers: { 'ngrok-skip-browser-warning': 'true' },
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as { status?: string };
    return { ok: data.status === 'ok', status: data.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach backend.',
    };
  }
}

/* ---------- Session Storage Helpers ---------- */

export function getStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_KEY);
}

/* ---------- Live HTTP Helper ---------- */

async function liveRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = getStoredSession();
  const baseUrl = getApiBaseUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...(init.headers as Record<string, string> | undefined),
  };

  if (session?.accessToken && !session.isDemo) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (data as { error?: { message?: string } | string })?.error &&
      typeof (data as { error?: unknown }).error === 'object'
        ? ((data as { error: { message?: string } }).error.message ?? 'Request failed')
        : typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

/* ---------- Demo Mode Local State Seeders ---------- */

interface DemoInviteInternal extends InviteRecord {
  rawToken: string;
}

interface DemoCodeInternal extends ActivationCodeRecord {
  plainCode: string;
}

function getDemoUsers(): AuthUser[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(DEMO_USERS_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as AuthUser[];
    } catch {}
  }
  const initial: AuthUser[] = [
    {
      id: 'demo-admin-1',
      fullName: 'System Admin (Demo)',
      email: 'admin@populse.local',
      role: 'ADMIN',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-spo-1',
      fullName: 'Amina Bello (SPO)',
      email: 'spo@populse.local',
      role: 'SUPERVISOR',
      status: 'ACTIVE',
      wardCode: 'Benue L1-W1',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-ratech-1',
      fullName: 'Tunde Adeyemi (RATECH)',
      email: 'ratech@populse.local',
      role: 'RATECH',
      status: 'ACTIVE',
      wardCode: 'Benue L1-W1',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-agent-1',
      fullName: 'Chinedu Okafor (PO)',
      email: 'agent@populse.local',
      role: 'POLLING_AGENT',
      status: 'ACTIVE',
      wardCode: 'Benue L1-W1',
      assignedPuId: 'SIM-00002',
      createdAt: new Date().toISOString(),
    },
  ];
  localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoUsers(users: AuthUser[]): void {
  localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(users));
}

function getDemoInvites(): DemoInviteInternal[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(DEMO_INVITES_KEY) || '[]') as DemoInviteInternal[];
  } catch {
    return [];
  }
}

function saveDemoInvites(invites: DemoInviteInternal[]): void {
  localStorage.setItem(DEMO_INVITES_KEY, JSON.stringify(invites));
}

function getDemoCodes(): DemoCodeInternal[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(DEMO_CODES_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as DemoCodeInternal[];
    } catch {}
  }
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const initial: DemoCodeInternal[] = [
    {
      id: 'demo-code-1',
      plainCode: 'PU-DEMO-0002',
      codeHint: 'PU-DEMO-****',
      puId: 'SIM-00002',
      wardCode: 'Benue L1-W1',
      role: 'POLLING_AGENT',
      agentLabel: 'Demo Presiding Officer',
      status: 'ACTIVE',
      expiresAt,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-code-2',
      plainCode: 'PU-DEMO-0005',
      codeHint: 'PU-DEMO-****',
      puId: 'SIM-00005',
      wardCode: 'Benue L1-W1',
      role: 'POLLING_AGENT',
      agentLabel: 'Demo APO I',
      status: 'ACTIVE',
      expiresAt,
      createdAt: new Date().toISOString(),
    },
  ];
  localStorage.setItem(DEMO_CODES_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoCodes(codes: DemoCodeInternal[]): void {
  localStorage.setItem(DEMO_CODES_KEY, JSON.stringify(codes));
}

function randomDemoCode(): { plainCode: string; codeHint: string } {
  const chars = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const chunk = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  const p1 = chunk();
  const p2 = chunk();
  return { plainCode: `PU-${p1}-${p2}`, codeHint: `PU-${p1}-****` };
}

/* ---------- Auth API ---------- */

export async function loginTraining(email: string, password: string): Promise<AuthSession> {
  if (!isDemoMode()) {
    const res = await liveRequest<{
      accessToken: string;
      mode: AuthMode;
      user: AuthUser;
    }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    const session: AuthSession = {
      accessToken: res.accessToken,
      mode: res.mode,
      role: res.user.role,
      user: res.user,
      isDemo: false,
    };
    saveStoredSession(session);
    return session;
  }

  // Demo Mode: match any seeded/accepted demo user by email (any password >= 4 chars)
  const users = getDemoUsers();
  const found = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!found) {
    throw new Error('Demo user not found. Use admin@populse.local, spo@populse.local, ratech@populse.local, or a 1-tap Demo Role button.');
  }
  if (found.status !== 'ACTIVE') {
    throw new Error('This demo account is suspended.');
  }
  if (password.length < 4) {
    throw new Error('Enter any password (4+ chars) in Demo Mode.');
  }

  const session: AuthSession = {
    accessToken: `demo-jwt-${found.id}`,
    mode: 'TRAINING',
    role: found.role,
    user: found,
    isDemo: true,
  };
  saveStoredSession(session);
  return session;
}

export function demoQuickLogin(role: UserRole): AuthSession {
  const users = getDemoUsers();
  const user =
    users.find((u) => u.role === role && u.status === 'ACTIVE') || users[0];
  const session: AuthSession = {
    accessToken: `demo-jwt-${user.id}`,
    mode: 'TRAINING',
    role: user.role,
    user,
    isDemo: true,
  };
  saveStoredSession(session);
  return session;
}

export async function acceptInvite(payload: {
  token: string;
  fullName?: string;
  password: string;
}): Promise<AuthSession> {
  if (!isDemoMode()) {
    const res = await liveRequest<{
      accessToken: string;
      mode: AuthMode;
      user: AuthUser;
    }>('/api/v1/auth/accept-invite', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const session: AuthSession = {
      accessToken: res.accessToken,
      mode: res.mode,
      role: res.user.role,
      user: res.user,
      isDemo: false,
    };
    saveStoredSession(session);
    return session;
  }

  const invites = getDemoInvites();
  const idx = invites.findIndex((i) => i.rawToken === payload.token.trim());
  if (idx === -1) throw new Error('Invalid demo invite token.');
  const inv = invites[idx];
  if (inv.status !== 'PENDING') throw new Error(`Invitation is already ${inv.status.toLowerCase()}.`);

  const newUser: AuthUser = {
    id: `demo-user-${Date.now()}`,
    fullName: payload.fullName?.trim() || inv.fullName || inv.email.split('@')[0],
    email: inv.email,
    role: inv.role,
    status: 'ACTIVE',
    wardCode: inv.wardCode,
    assignedPuId: inv.assignedPuId,
    createdAt: new Date().toISOString(),
  };

  const users = getDemoUsers();
  saveDemoUsers([newUser, ...users]);
  invites[idx] = { ...inv, status: 'ACCEPTED' };
  saveDemoInvites(invites);

  const session: AuthSession = {
    accessToken: `demo-jwt-${newUser.id}`,
    mode: 'TRAINING',
    role: newUser.role,
    user: newUser,
    isDemo: true,
  };
  saveStoredSession(session);
  return session;
}

/* ---------- Admin Invites & Users API ---------- */

export async function createInvite(payload: {
  email: string;
  fullName?: string;
  role: UserRole;
  wardCode?: string;
  assignedPuId?: string;
}): Promise<{ invitation: InviteRecord; inviteLink?: string; emailProvider: string }> {
  if (!isDemoMode()) {
    const res = await liveRequest<{
      invitation: InviteRecord;
      devInviteToken?: string;
      emailDelivery?: { provider: string };
    }>('/api/v1/admin/invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return {
      invitation: { ...res.invitation, status: 'PENDING' },
      inviteLink: res.devInviteToken
        ? `${origin}/accept-invite?token=${res.devInviteToken}`
        : undefined,
      emailProvider: res.emailDelivery?.provider || 'brevo',
    };
  }

  const users = getDemoUsers();
  if (users.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
    throw new Error('A user with this email already exists.');
  }

  const rawToken = `demo_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const record: DemoInviteInternal = {
    id: `inv-${Date.now()}`,
    email: payload.email.toLowerCase().trim(),
    fullName: payload.fullName?.trim(),
    role: payload.role,
    wardCode: payload.wardCode?.trim() || undefined,
    assignedPuId: payload.assignedPuId?.trim().toUpperCase() || undefined,
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    rawToken,
  };

  saveDemoInvites([record, ...getDemoInvites()]);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    invitation: record,
    inviteLink: `${origin}/accept-invite?token=${rawToken}`,
    emailProvider: 'demo-local',
  };
}

export async function listInvites(): Promise<InviteRecord[]> {
  if (!isDemoMode()) {
    const res = await liveRequest<{ invitations: InviteRecord[] }>('/api/v1/admin/invites');
    return res.invitations;
  }
  return getDemoInvites();
}

export async function revokeInvite(id: string): Promise<void> {
  if (!isDemoMode()) {
    await liveRequest(`/api/v1/admin/invites/${id}`, { method: 'DELETE' });
    return;
  }
  const updated = getDemoInvites().map((i) =>
    i.id === id ? { ...i, status: 'REVOKED' as const } : i
  );
  saveDemoInvites(updated);
}

export async function listUsers(): Promise<AuthUser[]> {
  if (!isDemoMode()) {
    const res = await liveRequest<{ users: AuthUser[] }>('/api/v1/admin/users');
    return res.users;
  }
  return getDemoUsers();
}

export async function updateUserRole(
  id: string,
  role: UserRole,
  wardCode?: string
): Promise<AuthUser> {
  if (!isDemoMode()) {
    const res = await liveRequest<{ user: AuthUser }>(`/api/v1/admin/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role, wardCode }),
    });
    return res.user;
  }
  const users = getDemoUsers();
  let updatedUser: AuthUser | null = null;
  const next = users.map((u) => {
    if (u.id === id) {
      updatedUser = { ...u, role, wardCode: wardCode || u.wardCode };
      return updatedUser;
    }
    return u;
  });
  saveDemoUsers(next);
  if (!updatedUser) throw new Error('User not found');
  return updatedUser;
}

export async function updateUserStatus(
  id: string,
  status: 'ACTIVE' | 'SUSPENDED'
): Promise<AuthUser> {
  if (!isDemoMode()) {
    const res = await liveRequest<{ user: AuthUser }>(`/api/v1/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.user;
  }
  const users = getDemoUsers();
  let updatedUser: AuthUser | null = null;
  const next = users.map((u) => {
    if (u.id === id) {
      updatedUser = { ...u, status };
      return updatedUser;
    }
    return u;
  });
  saveDemoUsers(next);
  if (!updatedUser) throw new Error('User not found');
  return updatedUser;
}

/* ---------- Election Day Activation Codes API ---------- */

export async function createActivationCode(payload: {
  puId: string;
  wardCode: string;
  agentLabel?: string;
  recipientEmail?: string;
}): Promise<{ activationCode: string; record: ActivationCodeRecord }> {
  if (!isDemoMode()) {
    const res = await liveRequest<{
      activationCode: string;
      record: ActivationCodeRecord;
    }>('/api/v1/activation-codes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return {
      activationCode: res.activationCode,
      record: { ...res.record, status: 'ACTIVE' },
    };
  }

  const { plainCode, codeHint } = randomDemoCode();
  const rec: DemoCodeInternal = {
    id: `code-${Date.now()}`,
    plainCode,
    codeHint,
    puId: payload.puId.trim().toUpperCase(),
    wardCode: payload.wardCode.trim(),
    role: 'POLLING_AGENT',
    agentLabel: payload.agentLabel?.trim() || undefined,
    status: 'ACTIVE',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  saveDemoCodes([rec, ...getDemoCodes()]);
  return { activationCode: plainCode, record: rec };
}

export async function listActivationCodes(): Promise<ActivationCodeRecord[]> {
  if (!isDemoMode()) {
    const res = await liveRequest<{ activationCodes: ActivationCodeRecord[] }>(
      '/api/v1/activation-codes'
    );
    return res.activationCodes;
  }
  return getDemoCodes();
}

export async function revokeActivationCode(id: string): Promise<void> {
  if (!isDemoMode()) {
    await liveRequest(`/api/v1/activation-codes/${id}`, { method: 'DELETE' });
    return;
  }
  const updated = getDemoCodes().map((c) =>
    c.id === id && c.status === 'ACTIVE' ? { ...c, status: 'REVOKED' as const } : c
  );
  saveDemoCodes(updated);
}

export async function redeemActivationCode(
  code: string,
  deviceId?: string
): Promise<AuthSession> {
  const normalized = code.trim().toUpperCase().replace(/\s+/g, '');

  if (!isDemoMode()) {
    const res = await liveRequest<{
      accessToken: string;
      mode: AuthMode;
      mapping: NonNullable<AuthSession['mapping']>;
    }>('/api/v1/activation-codes/redeem', {
      method: 'POST',
      body: JSON.stringify({ code: normalized, deviceId }),
    });
    const session: AuthSession = {
      accessToken: res.accessToken,
      mode: res.mode,
      role: res.mapping.role,
      mapping: res.mapping,
      isDemo: false,
    };
    saveStoredSession(session);
    return session;
  }

  const codes = getDemoCodes();
  const idx = codes.findIndex((c) => c.plainCode === normalized);
  if (idx === -1) {
    throw new Error('Invalid code. In Demo Mode try PU-DEMO-0002 or generate one on /admin.');
  }
  const target = codes[idx];
  if (target.status === 'USED') {
    throw new Error('This one-time activation code has already been used.');
  }
  if (target.status !== 'ACTIVE') {
    throw new Error(`This activation code is ${target.status.toLowerCase()}.`);
  }

  const now = new Date().toISOString();
  codes[idx] = { ...target, status: 'USED', usedAt: now, boundDeviceId: deviceId || 'demo-device' };
  saveDemoCodes(codes);

  const session: AuthSession = {
    accessToken: `demo-election-jwt-${target.id}`,
    mode: 'ELECTION_DAY',
    role: 'POLLING_AGENT',
    mapping: {
      puId: target.puId,
      wardCode: target.wardCode,
      role: 'POLLING_AGENT',
      agentLabel: target.agentLabel ?? null,
      boundDeviceId: deviceId || 'demo-device',
      activatedAt: now,
    },
    isDemo: true,
  };
  saveStoredSession(session);
  return session;
}

/* ---------- Operations / Track 2 Unified Endpoints ---------- */

export function getOperationsEndpoint(path: string): string {
  // path e.g. '/polling-units', '/logistics/predict', '/anomalies/explain', '/sms/ingest', '/triage'
  const baseUrl = getApiBaseUrl();
  return !baseUrl ? `/v1${path}` : `${baseUrl}/api/v1${path}`;
}

export function getAuthHeaders(): Record<string, string> {
  const session = getStoredSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  };
  if (session?.accessToken && !session.isDemo) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }
  return headers;
}
