'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Copy,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { PollingUnit } from '@/lib/types';
import { Brand } from '@/components/pu-pulse-logo';
import { ConsoleThemeToggle, useConsoleTheme } from '@/components/console-theme-toggle';

interface AdminUser {
  id: string;
  email: string;
  username: string;
  role: 'SUPER_ADMIN' | 'STATE_ICT' | 'LGA_ICT';
  assigned_state: string | null;
  assigned_lga: string | null;
}

interface FieldAlert {
  id: string;
  pu_id: string;
  state?: string | null;
  lga?: string | null;
  ward?: string | null;
  channel: string;
  status: 'OPEN' | 'DISPATCHED';
}

interface AuditLog {
  id: string;
  actor_role: string;
  action: string;
  target_id: string;
  details: string;
  timestamp_utc: string;
}

interface ProvisioningCode {
  id?: string;
  _id?: string;
  code: string;
  role: 'PO' | 'SPO' | 'RATECH';
  scope_id: string;
  state?: string;
  lga?: string;
  cluster_pu_ids?: string[];
  status?: string;
  active?: boolean;
  revoked?: boolean;
  issued_by?: string;
  created_at?: string;
}

const ADMIN_SESSION_KEY = 'populse_admin_user_v1';

const DEMO_ADMIN_ACCOUNTS: Record<'SUPER_ADMIN' | 'STATE_ICT' | 'LGA_ICT', AdminUser> = {
  SUPER_ADMIN: {
    id: 'demo-national-ict',
    email: 'admin@pupulse.demo',
    username: 'National ICT Super Admin',
    role: 'SUPER_ADMIN',
    assigned_state: null,
    assigned_lga: null,
  },
  STATE_ICT: {
    id: 'demo-state-benue',
    email: 'state.benue@pupulse.demo',
    username: 'Benue State ICT Officer',
    role: 'STATE_ICT',
    assigned_state: 'Benue',
    assigned_lga: null,
  },
  LGA_ICT: {
    id: 'demo-lga-benue-1',
    email: 'lga.benue1@pupulse.demo',
    username: 'Benue LGA-1 ICT Officer',
    role: 'LGA_ICT',
    assigned_state: 'Benue',
    assigned_lga: 'Benue LGA-1',
  },
};

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'National ICT Director',
  STATE_ICT: 'State ICT Officer',
  LGA_ICT: 'LGA ICT Officer',
  GATEWAY: 'SMS Gateway',
  RATECH: 'Ward RATECH',
  SPO: 'Ward SPO',
};

const ACTIVITY_LABELS: Record<string, string> = {
  SMS_INGESTED: 'Ward Alert Received',
  ALERT_CLAIMED_DISPATCHED: 'Ward Officer Responded',
  MANUAL_UPDATED: 'INEC Guideline Uploaded',
  CSV_UPLOAD_PUS: 'Polling Units Register Uploaded',
  ADMIN_CREATED: 'ICT Account Provisioned',
  CODE_GENERATED: 'Access Code Issued',
  CODE_REVOKED: 'Access Code Revoked',
  CODE_ACTIVATED: 'Polling Unit Activated',
  GATEWAY_UPDATED: 'SMS Gateway Number Updated',
};

function isCodeRevoked(c: ProvisioningCode): boolean {
  return (
    c.revoked === true ||
    c.active === false ||
    String(c.status || '').toUpperCase() === 'REVOKED'
  );
}

function formatOfficerBadge(rawActor: string): string {
  const trimmed = (rawActor || '').trim();
  if (ROLE_LABELS[trimmed]) return ROLE_LABELS[trimmed];
  const upper = trimmed.toUpperCase();
  if (upper.startsWith('RATECH')) return 'Ward RATECH';
  if (upper.startsWith('SPO')) return 'Ward SPO';
  if (upper.startsWith('LGA_ICT')) return 'LGA ICT Officer';
  if (upper.startsWith('STATE_ICT')) return 'State ICT Officer';
  if (upper.startsWith('SUPER_ADMIN')) return 'National ICT Director';
  return trimmed || 'System';
}

export default function AdminPortalPage() {
  const { theme, toggleTheme } = useConsoleTheme();
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authView, setAuthView] = useState<'login' | 'forgot'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');

  const [activeTab, setActiveTab] = useState<
    'overview' | 'breakdown' | 'codes' | 'officers' | 'data' | 'manual' | 'audit'
  >('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [alerts, setAlerts] = useState<FieldAlert[]>([]);
  const [manualCount, setManualCount] = useState<number>(0);
  const [voterSignups, setVoterSignups] = useState<number>(0);
  const [traineeSignups, setTraineeSignups] = useState<number>(0);
  const [subAdmins, setSubAdmins] = useState<AdminUser[]>([]);
  const [allCodes, setAllCodes] = useState<ProvisioningCode[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [toast, setToast] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [gatewayNumber, setGatewayNumber] = useState('');
  const [outboundConfigured, setOutboundConfigured] = useState(false);
  const [savingGateway, setSavingGateway] = useState(false);

  // ICT Officer creation state (National -> STATE_ICT only; State -> LGA_ICT only)
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newState, setNewState] = useState('');
  const [newLga, setNewLga] = useState('');

  // Ward Access Code (LGA_ICT only -> RATECH & SPO)
  const [codeRole, setCodeRole] = useState<'RATECH' | 'SPO'>('RATECH');
  const [codeWard, setCodeWard] = useState('');
  const [codeScopeMode, setCodeScopeMode] = useState<'ALL' | 'CLUSTER'>('ALL');
  const [selectedClusterPus, setSelectedClusterPus] = useState<string[]>([]);
  const [issuingCode, setIssuingCode] = useState(false);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);
  const [latestWardCode, setLatestWardCode] = useState<{ code: string; role: string; ward: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(ADMIN_SESSION_KEY);
    if (saved) {
      try {
        setAdminUser(JSON.parse(saved));
      } catch {}
    }
  }, []);

  async function refreshAll(user: AdminUser) {
    setRefreshing(true);
    try {
      const codeParams = new URLSearchParams();
      if (user.assigned_state) codeParams.set('state', user.assigned_state);
      if (user.assigned_lga) codeParams.set('lga', user.assigned_lga);
      const codeQuery = codeParams.toString() ? `?${codeParams.toString()}` : '';

      const [pRes, aRes, mRes, uRes, lRes, anRes, cRes, gRes] = await Promise.all([
        fetch('/v1/polling-units').then((r) => r.json()).catch(() => ({ units: [] })),
        fetch('/v1/alerts').then((r) => r.json()).catch(() => ({ alerts: [] })),
        fetch('/v1/manual').then((r) => r.json()).catch(() => ({ count: 0 })),
        fetch(
          `/v1/admin/users${
            user.assigned_state ? `?state=${encodeURIComponent(user.assigned_state)}` : ''
          }`
        )
          .then((r) => r.json())
          .catch(() => ({ users: [] })),
        fetch('/v1/admin/audit-logs').then((r) => r.json()).catch(() => ({ logs: [] })),
        fetch('/v1/admin/analytics').then((r) => r.json()).catch(() => ({ summary: {} })),
        fetch(`/v1/admin/codes${codeQuery}`).then((r) => r.json()).catch(() => ({ codes: [] })),
        fetch('/v1/config/gateway').then((r) => r.json()).catch(() => ({})),
      ]);
      if (typeof gRes?.gateway_number === 'string') setGatewayNumber(gRes.gateway_number);
      if (typeof gRes?.outbound_sms_configured === 'boolean') {
        setOutboundConfigured(gRes.outbound_sms_configured);
      }

      if (Array.isArray(pRes.units)) setPus(pRes.units);
      if (Array.isArray(aRes.alerts)) setAlerts(aRes.alerts);
      if (typeof mRes.count === 'number') setManualCount(mRes.count);
      if (Array.isArray(uRes.users)) setSubAdmins(uRes.users);
      if (Array.isArray(lRes.logs)) setLogs(lRes.logs);
      if (Array.isArray(cRes.codes)) setAllCodes(cRes.codes);
      if (typeof anRes?.summary?.voter_signups === 'number') {
        setVoterSignups(anRes.summary.voter_signups);
      }
      if (typeof anRes?.summary?.trainee_signups === 'number') {
        setTraineeSignups(anRes.summary.trainee_signups);
      }
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (adminUser) {
      setActiveTab('overview');
      setSearchQuery('');
      setNewState(adminUser.assigned_state || '');
      setNewLga('');
      setCodeWard('');
      setCodeScopeMode('ALL');
      setSelectedClusterPus([]);
      setLatestWardCode(null);
      refreshAll(adminUser);
    }
  }, [adminUser]);

  const scopedPus = useMemo(() => {
    if (!adminUser) return [];
    return pus.filter((u) => {
      if (adminUser.assigned_state && u.state !== adminUser.assigned_state) return false;
      if (adminUser.assigned_lga && u.lga !== adminUser.assigned_lga) return false;
      return true;
    });
  }, [pus, adminUser]);

  const scopedPuMap = useMemo(() => {
    const map = new Map<string, PollingUnit>();
    for (const u of scopedPus) {
      map.set(u.pu_id.toUpperCase(), u);
    }
    return map;
  }, [scopedPus]);

  const scopedAlerts = useMemo(() => {
    if (!adminUser) return [];
    return alerts.filter((a) => {
      const puObj = scopedPuMap.get((a.pu_id || '').toUpperCase());
      const st = a.state || puObj?.state || '';
      const lg = a.lga || puObj?.lga || '';
      if (adminUser.assigned_state && st !== adminUser.assigned_state) return false;
      if (adminUser.assigned_lga && lg !== adminUser.assigned_lga) return false;
      return true;
    });
  }, [alerts, adminUser, scopedPuMap]);

  // Direct-report ICT officers only (National sees State ICT; State sees LGA ICT in their state)
  const visibleSubAdmins = useMemo(() => {
    if (!adminUser) return [];
    if (adminUser.role === 'SUPER_ADMIN') {
      return subAdmins.filter((u) => u.role === 'STATE_ICT');
    }
    if (adminUser.role === 'STATE_ICT') {
      return subAdmins.filter(
        (u) => u.role === 'LGA_ICT' && u.assigned_state === adminUser.assigned_state
      );
    }
    return [];
  }, [subAdmins, adminUser]);

  // LGA-scoped Ward Access Codes (RATECH & SPO)
  const wardAccessCodes = useMemo(() => {
    if (!adminUser || adminUser.role !== 'LGA_ICT') return [];
    const lgaWards = new Set(scopedPus.map((u) => u.ward.trim().toLowerCase()));
    return allCodes.filter((c) => {
      if (c.role !== 'RATECH' && c.role !== 'SPO') return false;
      if (adminUser.assigned_lga && c.lga && c.lga !== adminUser.assigned_lga) return false;
      return lgaWards.size === 0 || lgaWards.has((c.scope_id || '').trim().toLowerCase());
    });
  }, [allCodes, adminUser, scopedPus]);

  const noNetworkCount = useMemo(
    () =>
      scopedPus.filter((u) =>
        ['none', '2g'].includes((u.network_coverage || '').toLowerCase())
      ).length,
    [scopedPus]
  );

  const onlineCapableCount = Math.max(0, scopedPus.length - noNetworkCount);
  const noNetworkPct = scopedPus.length ? Math.round((noNetworkCount / scopedPus.length) * 100) : 0;

  const ratechAlerts = useMemo(
    () => scopedAlerts.filter((a) => a.channel?.toUpperCase() === 'RATECH').length,
    [scopedAlerts]
  );
  const spoAlerts = useMemo(
    () => scopedAlerts.filter((a) => a.channel?.toUpperCase() === 'SPO').length,
    [scopedAlerts]
  );
  const respondedCount = useMemo(
    () => scopedAlerts.filter((a) => a.status === 'DISPATCHED').length,
    [scopedAlerts]
  );
  const pendingCount = scopedAlerts.length - respondedCount;
  const responseRate = scopedAlerts.length
    ? Math.round((respondedCount / scopedAlerts.length) * 100)
    : 100;

  const hierarchyLevel =
    adminUser?.role === 'SUPER_ADMIN'
      ? 'State'
      : adminUser?.role === 'STATE_ICT'
      ? 'LGA'
      : 'Ward';

  const breakdownRows = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        totalPus: number;
        noNetworkPus: number;
        alerts: number;
        responded: number;
        pending: number;
      }
    >();

    const getKey = (state?: string | null, lga?: string | null, ward?: string | null) => {
      if (hierarchyLevel === 'State') return state || 'Unassigned';
      if (hierarchyLevel === 'LGA') return lga || 'Unassigned';
      return ward || 'Unassigned';
    };

    for (const pu of scopedPus) {
      const key = getKey(pu.state, pu.lga, pu.ward);
      const row = map.get(key) || {
        name: key,
        totalPus: 0,
        noNetworkPus: 0,
        alerts: 0,
        responded: 0,
        pending: 0,
      };
      row.totalPus += 1;
      if (['none', '2g'].includes((pu.network_coverage || '').toLowerCase())) {
        row.noNetworkPus += 1;
      }
      map.set(key, row);
    }

    for (const a of scopedAlerts) {
      const puObj = scopedPuMap.get((a.pu_id || '').toUpperCase());
      const key = getKey(a.state || puObj?.state, a.lga || puObj?.lga, a.ward || puObj?.ward);
      const row = map.get(key) || {
        name: key,
        totalPus: 0,
        noNetworkPus: 0,
        alerts: 0,
        responded: 0,
        pending: 0,
      };
      row.alerts += 1;
      if (a.status === 'DISPATCHED') row.responded += 1;
      else row.pending += 1;
      map.set(key, row);
    }

    return Array.from(map.values())
      .filter((r) => !searchQuery.trim() || r.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .sort((a, b) => b.alerts - a.alerts || a.name.localeCompare(b.name));
  }, [scopedPus, scopedAlerts, scopedPuMap, hierarchyLevel, searchQuery]);

  const uploadedManualFiles = useMemo(() => {
    const seen = new Map<string, { fileName: string; uploadedAt: string; uploadedBy: string }>();
    for (const l of logs) {
      if (l.action === 'MANUAL_UPDATED' && l.target_id && !seen.has(l.target_id)) {
        seen.set(l.target_id, {
          fileName: l.target_id,
          uploadedAt: l.timestamp_utc.replace('T', ' ').slice(0, 16),
          uploadedBy: formatOfficerBadge(l.actor_role),
        });
      }
    }
    return Array.from(seen.values());
  }, [logs]);

  const uploadedPuFiles = useMemo(() => {
    const list: Array<{ fileName: string; uploadedAt: string; details: string }> = [];
    for (const l of logs) {
      if (l.action === 'CSV_UPLOAD_PUS') {
        list.push({
          fileName: l.target_id === 'polling_units' ? 'Polling Units Register (.csv)' : l.target_id,
          uploadedAt: l.timestamp_utc.replace('T', ' ').slice(0, 16),
          details: l.details,
        });
      }
    }
    return list;
  }, [logs]);

  // Strict Tier-Scoped Activity Log
  const cleanActivityLogs = useMemo(() => {
    if (!adminUser) return [];

    const scopedAlertMap = new Map(scopedAlerts.map((a) => [a.id, a]));
    const scopedCodeSet = new Set(allCodes.map((c) => c.code.toUpperCase()));
    const scopedWardList = Array.from(new Set(scopedPus.map((u) => u.ward.toUpperCase())));
    const scopedSubAdminEmails = new Set(
      visibleSubAdmins.map((u) => (u.email || '').toLowerCase())
    );

    const filtered = logs
      .filter((l) => !l.details.startsWith('Loaded 1 sections'))
      .filter((l) => {
        if (adminUser.role === 'SUPER_ADMIN') {
          if (
            l.action === 'MANUAL_UPDATED' ||
            l.action === 'CSV_UPLOAD_PUS' ||
            l.action === 'GATEWAY_UPDATED'
          ) {
            return true;
          }
          if (l.action === 'ADMIN_CREATED') {
            return (
              l.actor_role === 'SUPER_ADMIN' ||
              l.details.toUpperCase().includes('STATE_ICT')
            );
          }
          return false;
        }

        if (adminUser.role === 'STATE_ICT') {
          const st = (adminUser.assigned_state || '').toLowerCase();
          if (l.action === 'ADMIN_CREATED') {
            return (
              scopedSubAdminEmails.has((l.target_id || '').toLowerCase()) ||
              (Boolean(st) && l.details.toLowerCase().includes(st)) ||
              l.actor_role === 'STATE_ICT'
            );
          }
          if (l.action === 'CODE_REVOKED') {
            return (
              scopedCodeSet.has((l.target_id || '').toUpperCase()) ||
              (Boolean(st) && l.details.toLowerCase().includes(st))
            );
          }
          return false;
        }

        // LGA_ICT: Ward-level operations strictly inside this LGA
        if (l.action === 'SMS_INGESTED') {
          const puMatch = l.details.match(/SIM-\d+/i)?.[0]?.toUpperCase() || '';
          return (
            (puMatch && scopedPuMap.has(puMatch)) ||
            scopedPuMap.has((l.target_id || '').toUpperCase())
          );
        }
        if (l.action === 'ALERT_CLAIMED_DISPATCHED') {
          return scopedAlertMap.has(l.target_id);
        }
        if (l.action === 'CODE_GENERATED' || l.action === 'CODE_REVOKED') {
          const targetUpper = (l.target_id || '').toUpperCase();
          const detailsUpper = (l.details || '').toUpperCase();
          const lgaUpper = (adminUser.assigned_lga || '').toUpperCase();
          return (
            scopedCodeSet.has(targetUpper) ||
            (Boolean(lgaUpper) && detailsUpper.includes(lgaUpper)) ||
            scopedWardList.some((w) => detailsUpper.includes(w))
          );
        }
        return false;
      });

    return filtered.map((l) => {
      const officerLabel = formatOfficerBadge(l.actor_role);
      const activityLabel = ACTIVITY_LABELS[l.action] || l.action;

      let cleanDetails = l.details;
      if (l.action === 'MANUAL_UPDATED') {
        cleanDetails = `Uploaded guideline file: ${l.target_id}`;
      } else if (l.action === 'ALERT_CLAIMED_DISPATCHED') {
        const alertObj = scopedAlertMap.get(l.target_id);
        const puObj = alertObj ? scopedPuMap.get((alertObj.pu_id || '').toUpperCase()) : undefined;
        const wardLabel = alertObj?.ward || puObj?.ward || '';
        const method = l.actor_role.includes('Site Visit')
          ? 'Resolved on site visit'
          : 'Responded via SMS';
        cleanDetails = alertObj
          ? `${alertObj.pu_id}${wardLabel ? ` (${wardLabel})` : ''} · ${method}`
          : `${method} (Alert #${l.target_id.slice(-6)})`;
      } else if (l.action === 'SMS_INGESTED') {
        const puMatch = l.details.match(/SIM-\d+/i)?.[0]?.toUpperCase() || '';
        const puObj = puMatch ? scopedPuMap.get(puMatch) : undefined;
        const wardSuffix = puObj?.ward ? ` (${puObj.ward})` : '';
        cleanDetails = l.details
          .replace(puMatch, `${puMatch}${wardSuffix}`)
          .replace('-> RATECH (MANUAL_TECH)', '→ RATECH technical support')
          .replace('-> SPO (MANUAL_OPS)', '→ SPO operational support');
      } else if (l.action === 'CODE_GENERATED' || l.action === 'CODE_REVOKED') {
        cleanDetails = `Code ${l.target_id} · ${l.details}`;
      }

      return {
        ...l,
        officerLabel,
        activityLabel,
        cleanDetails,
      };
    });
  }, [adminUser, logs, scopedAlerts, scopedPus, scopedPuMap, allCodes, visibleSubAdmins]);

  const states = useMemo(() => Array.from(new Set(scopedPus.map((u) => u.state))).sort(), [scopedPus]);
  const newAdminLgas = useMemo(
    () =>
      newState
        ? Array.from(new Set(scopedPus.filter((u) => u.state === newState).map((u) => u.lga))).sort()
        : [],
    [scopedPus, newState]
  );

  // LGA ICT's wards & ward PUs for Ward Code issuance
  const lgaWards = useMemo(
    () => Array.from(new Set(scopedPus.map((u) => u.ward))).sort(),
    [scopedPus]
  );
  const codeWardPus = useMemo(
    () => (codeWard ? scopedPus.filter((u) => u.ward === codeWard) : []),
    [scopedPus, codeWard]
  );

  function toggleClusterPu(puId: string) {
    setSelectedClusterPus((prev) =>
      prev.includes(puId) ? prev.filter((id) => id !== puId) : [...prev, puId]
    );
  }

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  }

  function handleCopyCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
  }

  function handleDemoAdminSignIn(tier: 'SUPER_ADMIN' | 'STATE_ICT' | 'LGA_ICT') {
    const demoUser = DEMO_ADMIN_ACCOUNTS[tier];
    setAdminUser(demoUser);
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(demoUser));
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('Signing in...');
    try {
      const res = await fetch('/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      setAuthMsg('');
      if (!res.ok) {
        setAuthErr(data?.error?.message || 'Sign in failed.');
        return;
      }
      if (data.user.role === 'TRAINEE' || data.user.role === 'VOTER') {
        setAuthErr('This is a public Voter/Training account. Please sign in on PU-Pulse Guide.');
        return;
      }
      setAdminUser(data.user);
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(data.user));
    } catch {
      setAuthMsg('');
      setAuthErr('Could not reach the server. Please try again.');
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    const res = await fetch('/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: loginEmail }),
    });
    const data = await res.json();
    if (res.ok) setAuthMsg(data.message);
    else setAuthErr(data?.error?.message || 'Unable to send reset email.');
  }

  function handleLogout() {
    setAdminUser(null);
    localStorage.removeItem(ADMIN_SESSION_KEY);
  }

  /* ---------------- ADMIN SIGN-IN SCREEN ---------------- */
  if (!adminUser) {
    return (
      <main className="authpage console" data-theme={theme}>
        <div className="authcard" style={{ maxWidth: 480 }}>
          <div className="head">
            <Brand />
            <ConsoleThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>

          <div className="body">
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--green)', marginBottom: 4 }}>
                <Lock size={13} aria-hidden="true" /> PU-Pulse Command
              </div>
              <h1>{authView === 'login' ? 'PU-Pulse Command Sign In' : 'Reset Password'}</h1>
              <p className="lede" style={{ marginTop: 6 }}>
                {authView === 'login'
                  ? 'Sign in as National, State, or LGA ICT Officer. Each tier is scoped strictly to its own jurisdiction.'
                  : 'Enter your official email to receive a password reset link.'}
              </p>
            </div>

            {authView === 'login' ? (
              <>
                <form onSubmit={handleLogin} className="form-grid">
                  <div>
                    <label htmlFor="admin-email" className="field-label">Official email</label>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="admin@pupulse.demo"
                      autoComplete="username"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-password" className="field-label">Password</label>
                    <input
                      id="admin-password"
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="input"
                    />
                  </div>
                  {authMsg && <div className="callout callout-info">{authMsg}</div>}
                  {authErr && <div className="callout callout-err" role="alert">{authErr}</div>}
                  <button
                    type="submit"
                    disabled={authMsg === 'Signing in...'}
                    className="btn btn-block btn-green"
                  >
                    {authMsg === 'Signing in...' ? 'Signing in…' : 'Sign in'}
                  </button>
                  <div style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm"
                      onClick={() => {
                        setAuthView('forgot');
                        setAuthErr('');
                        setAuthMsg('');
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                </form>

                <div style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
                  <div className="mute" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'center' }}>
                    Quick Demo Access (All 3 ICT Tiers)
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm btn-block"
                    onClick={() => handleDemoAdminSignIn('SUPER_ADMIN')}
                  >
                    Demo National ICT (Guidelines, CSV, State ICT)
                  </button>
                  <div className="form-row">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleDemoAdminSignIn('STATE_ICT')}
                    >
                      Demo State ICT (Benue)
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleDemoAdminSignIn('LGA_ICT')}
                    >
                      Demo LGA ICT (Benue LGA-1)
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleForgot} className="form-grid">
                <div>
                  <label htmlFor="forgot-email" className="field-label">Official email</label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="admin@pupulse.demo"
                    autoComplete="email"
                    className="input"
                  />
                </div>
                {authMsg && <div className="callout callout-ok">{authMsg}</div>}
                {authErr && <div className="callout callout-err" role="alert">{authErr}</div>}
                <button type="submit" className="btn btn-block btn-green">
                  Send reset link
                </button>
                <button
                  type="button"
                  className="btn btn-block btn-outline"
                  onClick={() => setAuthView('login')}
                >
                  Back to sign in
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- ACTION HANDLERS ---------------- */
  const isSuper = adminUser.role === 'SUPER_ADMIN';
  const isStateIct = adminUser.role === 'STATE_ICT';
  const isLgaIct = adminUser.role === 'LGA_ICT';
  const canCreateSubAdmins = isSuper || isStateIct;
  const targetSubRole: 'STATE_ICT' | 'LGA_ICT' = isSuper ? 'STATE_ICT' : 'LGA_ICT';

  async function handleIssueWardCode(e: React.FormEvent) {
    e.preventDefault();
    if (!adminUser || !isLgaIct || !codeWard) return;
    if (codeScopeMode === 'CLUSTER' && selectedClusterPus.length === 0) {
      notify('Select at least one Polling Unit for this cluster, or switch to All Ward PUs.');
      return;
    }
    setIssuingCode(true);
    try {
      const clusterIds =
        codeScopeMode === 'CLUSTER' && selectedClusterPus.length > 0
          ? selectedClusterPus
          : undefined;
      const res = await fetch('/v1/admin/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: codeRole,
          scope_id: codeWard,
          state: adminUser.assigned_state || '',
          lga: adminUser.assigned_lga || '',
          cluster_pu_ids: clusterIds,
          issued_by: 'LGA_ICT',
        }),
      });
      const data = await res.json();
      if (res.ok && data.code) {
        setLatestWardCode({ code: data.code, role: codeRole, ward: codeWard });
        notify(
          clusterIds
            ? `Issued ${codeRole} code for ${codeWard} (${clusterIds.length} assigned PUs).`
            : `Issued ${codeRole} Ward Access Code for all units in ${codeWard}.`
        );
        setSelectedClusterPus([]);
        setCodeScopeMode('ALL');
        refreshAll(adminUser);
      } else {
        notify(data?.error?.message || 'Could not generate Ward Access Code.');
      }
    } finally {
      setIssuingCode(false);
    }
  }

  async function handleRevokeCode(code: string) {
    if (!adminUser) return;
    setRevokingCode(code);
    try {
      const res = await fetch('/v1/admin/codes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, actorRole: adminUser.role }),
      });
      if (res.ok) {
        notify(`Revoked access code ${code}.`);
        refreshAll(adminUser);
      } else {
        notify('Could not revoke access code.');
      }
    } finally {
      setRevokingCode(null);
    }
  }

  async function handleCreateSubAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!adminUser || !canCreateSubAdmins) return;
    const assignedState = isSuper ? newState : adminUser.assigned_state;
    const assignedLga = isStateIct ? newLga : null;

    if (!assignedState) {
      notify('Please select an assigned State.');
      return;
    }
    if (isStateIct && !assignedLga) {
      notify('Please select an assigned LGA.');
      return;
    }

    const res = await fetch('/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: adminUser.role,
        email: newEmail,
        username: newName,
        password: newPass,
        role: targetSubRole,
        assigned_state: assignedState,
        assigned_lga: assignedLga,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Created ${ROLE_LABELS[targetSubRole]} account for ${newEmail}.`);
      setNewEmail('');
      setNewName('');
      setNewPass('');
      if (isSuper) setNewState('');
      setNewLga('');
      refreshAll(adminUser);
    } else {
      notify(data?.error?.message || 'Could not create account.');
    }
  }

  async function handleSaveGateway(e: React.FormEvent) {
    e.preventDefault();
    if (!adminUser || !isSuper || !gatewayNumber.trim()) return;
    setSavingGateway(true);
    try {
      const res = await fetch('/v1/config/gateway', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gateway_number: gatewayNumber.trim(),
          actorRole: adminUser.role,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setGatewayNumber(data.gateway_number);
        notify(`Official 2G SMS Gateway updated to ${data.gateway_number}.`);
        refreshAll(adminUser);
      } else {
        notify(data?.error?.message || 'Could not update gateway number.');
      }
    } finally {
      setSavingGateway(false);
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !adminUser) return;
    const text = await file.text();
    const res = await fetch('/v1/polling-units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText: text, actorRole: adminUser.role }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Uploaded ${data.imported} Polling Units from ${file.name}.`);
      refreshAll(adminUser);
    }
  }

  async function handleManualFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !adminUser) return;
    notify(`Uploading ${file.name}...`);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('actorRole', adminUser.role);

    const res = await fetch('/v1/manual', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Official INEC guidelines updated from ${file.name}.`);
      refreshAll(adminUser);
    } else {
      notify(data?.error?.message || 'Could not read this file.');
    }
  }

  const commandNav: Array<{ id: typeof activeTab; label: string; count: number; show: boolean }> = [
    { id: 'overview', label: 'Overview', count: scopedPus.length, show: true },
    { id: 'breakdown', label: `${hierarchyLevel} Directory`, count: breakdownRows.length, show: true },
  ];

  const adminNavItems: Array<{ id: typeof activeTab; label: string; count: number; show: boolean }> = [
    {
      id: 'codes',
      label: 'Ward Codes',
      count: wardAccessCodes.filter((c) => !isCodeRevoked(c)).length,
      show: isLgaIct,
    },
    { id: 'manual', label: 'INEC Guidelines', count: manualCount, show: isSuper },
    { id: 'data', label: 'Polling Units', count: scopedPus.length, show: isSuper },
    {
      id: 'officers',
      label: isSuper ? 'State ICT Officers' : 'LGA ICT Officers',
      count: visibleSubAdmins.length,
      show: canCreateSubAdmins,
    },
    { id: 'audit', label: 'Activity Log', count: cleanActivityLogs.length, show: true },
  ];
  const adminNav = adminNavItems.filter((n) => n.show);
  const allNav = [...commandNav, ...adminNav];

  const auditSubtitle = isSuper
    ? 'National governance: INEC guideline uploads, PU registers, and State ICT accounts'
    : isStateIct
    ? `State governance (${adminUser.assigned_state}): LGA ICT accounts and code revocations`
    : `Ward operations (${adminUser.assigned_lga}): Ward codes, field alerts, and SPO/RATECH responses`;

  return (
    <main className="console" data-theme={theme}>
      {mobileNavOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}
      <div className="shell">
        <aside
          className={`side ${mobileNavOpen ? 'open' : ''}`}
          aria-label="Command navigation"
        >
          <div className="side-head-row">
            <Brand />
            <button
              type="button"
              className="btn btn-quiet btn-sm side-close-btn"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="nav-h">Command Hub</div>
          <ul className="nav nav-main">
            {commandNav.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={activeTab === item.id ? 'on' : ''}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                >
                  {item.label} <b>{item.count}</b>
                </button>
              </li>
            ))}
          </ul>

          <div className="nav-h">Administration</div>
          <ul className="nav nav-main">
            {adminNav.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={activeTab === item.id ? 'on' : ''}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                >
                  {item.label} <b>{item.count}</b>
                </button>
              </li>
            ))}
          </ul>

          <div className="nav-h">Session</div>
          <ul className="nav nav-extra">
            <li>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  handleLogout();
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 8,
                  color: 'var(--red)',
                }}
              >
                <LogOut size={14} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </li>
          </ul>
        </aside>

        <div className="main">
          <div className="topbar">
            <div className="crumb" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm mobile-menu-btn"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                style={{ padding: '6px 8px', minHeight: 36 }}
              >
                <Menu size={18} aria-hidden="true" />
              </button>
              <span>
                
                {isSuper
                  ? 'National Command'
                  : isStateIct
                  ? `${adminUser.assigned_state} State`
                  : `${adminUser.assigned_lga} LGA`}{' '}
                /{' '}
              </span>
              {allNav.find((n) => n.id === activeTab)?.label || 'Overview'}
            </div>
            <div className="meta">
              <ConsoleThemeToggle theme={theme} onToggle={toggleTheme} />
              <button
                type="button"
                onClick={() => refreshAll(adminUser)}
                disabled={refreshing}
                className="btn btn-outline btn-sm"
                aria-label="Refresh data"
              >
                <RefreshCw size={14} aria-hidden="true" />
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
              <span>
                <b>{adminUser.username}</b> · {ROLE_LABELS[adminUser.role]}
              </span>
            </div>
          </div>

          {toast && (
            <div className="callout callout-ok" role="status">
              {toast}
            </div>
          )}

          {/* TAB 1: EXECUTIVE OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div className="kpis">
                <div className="kpi kpi-lead">
                  <div className="l">Polling Units</div>
                  <div className="v">{scopedPus.length.toLocaleString()}</div>
                  <div className="d">
                    {onlineCapableCount} 3G/4G · {noNetworkCount} Offline/2G
                  </div>
                </div>
                <div className="kpi">
                  <div className="l">Field Alerts</div>
                  <div className="v">{scopedAlerts.length}</div>
                  <div className="d">
                    {ratechAlerts} RATECH · {spoAlerts} SPO
                  </div>
                </div>
                <div className={`kpi ${pendingCount > 0 ? 'kpi-warn' : ''}`}>
                  <div className="l">Response Rate</div>
                  <div className="v">{responseRate}%</div>
                  <div className="d">
                    {respondedCount} of {scopedAlerts.length} responded
                  </div>
                </div>
                <div className="kpi">
                  <div className="l">No-Network Units</div>
                  <div className="v">{noNetworkPct}%</div>
                  <div className="d">{noNetworkCount} PUs rely on 2G SMS</div>
                </div>
              </div>

              <div className="split">
                <section className="panel">
                  <div className="panel-head">
                    <h2>Field Support Breakdown</h2>
                    <span className="sub">Top active {hierarchyLevel.toLowerCase()}s</span>
                  </div>
                  {breakdownRows.length === 0 ? (
                    <p className="empty">No polling unit data available.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="dtable stack">
                        <thead>
                          <tr>
                            <th>{hierarchyLevel}</th>
                            <th className="n">PUs</th>
                            <th className="n">No-Net</th>
                            <th className="n">Alerts</th>
                            <th className="n">Responded</th>
                          </tr>
                        </thead>
                        <tbody>
                          {breakdownRows.slice(0, 6).map((row) => (
                            <tr key={row.name}>
                              <td className="full" style={{ fontWeight: 700 }}>{row.name}</td>
                              <td className="n" data-l="PUs">{row.totalPus}</td>
                              <td className="n" data-l="No-Net">{row.noNetworkPus}</td>
                              <td className="n" data-l="Alerts">{row.alerts}</td>
                              <td className="n ok-text" data-l="Responded">{row.responded}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="panel-body" style={{ borderTop: '1px solid var(--rule)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ flex: '1 1 150px' }}
                        onClick={() => setActiveTab('breakdown')}
                      >
                        Full {hierarchyLevel} Directory
                      </button>
                      {isLgaIct && (
                        <button
                          type="button"
                          className="btn btn-green btn-sm"
                          style={{ flex: '1 1 150px' }}
                          onClick={() => setActiveTab('codes')}
                        >
                          Issue Ward Codes
                        </button>
                      )}
                      {canCreateSubAdmins && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ flex: '1 1 150px' }}
                          onClick={() => setActiveTab('officers')}
                        >
                          {isSuper ? 'Manage State ICT' : 'Manage LGA ICT'}
                        </button>
                      )}
                      {isSuper && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ flex: '1 1 150px' }}
                            onClick={() => setActiveTab('manual')}
                          >
                            Upload INEC Guidelines
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ flex: '1 1 150px' }}
                            onClick={() => setActiveTab('data')}
                          >
                            Upload PU CSV
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <h2>
                      {isSuper ? 'Readiness & Public Portal Reach' : `${hierarchyLevel}-Level Readiness`}
                    </h2>
                    <span className="sub">
                      {isSuper ? 'Anonymized counts · zero voter PII' : `Scoped to ${adminUser.assigned_lga || adminUser.assigned_state}`}
                    </span>
                  </div>
                  <div className="panel-body">
                    <dl className="kv">
                      <dt>INEC Guidelines</dt>
                      <dd>{manualCount} live sections synced</dd>
                      {isSuper && (
                        <>
                          <dt>Voter Guide Signups</dt>
                          <dd>{voterSignups.toLocaleString()}</dd>
                          <dt>Ad-Hoc Trainee Signups</dt>
                          <dd>{traineeSignups.toLocaleString()}</dd>
                        </>
                      )}
                      <dt>RATECH / SPO Split</dt>
                      <dd>
                        {ratechAlerts} RATECH · {spoAlerts} SPO ({pendingCount} pending)
                      </dd>
                      {canCreateSubAdmins ? (
                        <>
                          <dt>{isSuper ? 'State ICT Officers' : 'LGA ICT Officers'}</dt>
                          <dd>
                            {visibleSubAdmins.length} active{' '}
                            {visibleSubAdmins.length === 1 ? 'account' : 'accounts'}
                          </dd>
                        </>
                      ) : (
                        <>
                          <dt>Active Ward Codes</dt>
                          <dd>
                            {wardAccessCodes.filter((c) => !isCodeRevoked(c)).length} issued in{' '}
                            {adminUser.assigned_lga}
                          </dd>
                        </>
                      )}
                    </dl>
                  {isSuper && (
                    <form
                      onSubmit={handleSaveGateway}
                      style={{
                        marginTop: 14,
                        paddingTop: 14,
                        borderTop: '1px solid var(--rule)',
                        display: 'grid',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <label htmlFor="gateway-number-input" className="field-label" style={{ margin: 0 }}>
                          Official 2G SMS Gateway / Shortcode
                        </label>
                        <span className={outboundConfigured ? 'ok-text' : 'mute'} style={{ fontSize: 12 }}>
                          {outboundConfigured ? 'Two-way SMS active' : 'Inbound / Demo mode'}
                        </span>
                      </div>
                      <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                        <input
                          id="gateway-number-input"
                          type="text"
                          value={gatewayNumber}
                          onChange={(e) => setGatewayNumber(e.target.value)}
                          placeholder="+2348167022896 or 32123"
                          className="input mono"
                          required
                        />
                        <button
                          type="submit"
                          disabled={savingGateway || !gatewayNumber.trim()}
                          className="btn btn-green btn-sm"
                        >
                          {savingGateway ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                      <p className="field-hint" style={{ margin: 0 }}>
                        Synced automatically to all Polling Unit Officer devices while online and
                        cached for offline 2G SMS escalation. Provider API key stays secured in
                        server environment variables.
                      </p>
                    </form>
                  )}
                </div>
              </section>
            </div>
          </>
        )}

          {/* TAB 2: HIERARCHICAL DIRECTORY */}
          {activeTab === 'breakdown' && (
            <section className="panel">
              <div className="panel-head">
                <h2>{hierarchyLevel} Directory</h2>
                <span className="sub">{breakdownRows.length} jurisdictions</span>
              </div>
              <div className="panel-body">
                <input
                  id="admin-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${hierarchyLevel.toLowerCase()}…`}
                  className="input"
                />
                {breakdownRows.length === 0 ? (
                  <p className="empty">No {hierarchyLevel.toLowerCase()}s match that search.</p>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: 12,
                    }}
                  >
                    {breakdownRows.map((row) => (
                      <div
                        key={row.name}
                        style={{
                          border: '1px solid var(--rule)',
                          borderRadius: 6,
                          padding: 14,
                          background: 'var(--soft)',
                          display: 'grid',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{row.name}</div>
                        <div className="mute" style={{ fontSize: 13 }}>
                          {row.totalPus} PUs · {row.noNetworkPus} offline/2G
                        </div>
                        <div style={{ fontSize: 13 }}>
                          Alerts: <b>{row.alerts}</b> · Responded: <b className="ok-text">{row.responded}</b>
                          {row.pending > 0 && <> · <span className="warn-text">{row.pending} pending</span></>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 3: WARD ACCESS CODES (LGA ICT ONLY -> RATECH & SPO) */}
          {activeTab === 'codes' && isLgaIct && (
            <div className="formsplit">
              <form onSubmit={handleIssueWardCode} className="panel">
                <div className="panel-head">
                  <h2>
                    <KeyRound size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />
                    Issue Ward Access Code ({adminUser.assigned_lga})
                  </h2>
                  <span className="sub">LGA ICT provisioning only</span>
                </div>
                <div className="panel-body">
                  <p className="mute" style={{ fontSize: 13, marginTop: 0 }}>
                    Issue a signed Ward Access Code for a <strong>Ward RATECH</strong> or{' '}
                    <strong>Ward SPO</strong> strictly within <strong>{adminUser.assigned_lga}</strong>.
                    Once signed into PU-Pulse Ward, the RATECH issues mandatory PU Access Codes for
                    Polling Units in their Ward.
                  </p>

                  <div>
                    <label htmlFor="code-role" className="field-label">Ward Officer Role</label>
                    <select
                      id="code-role"
                      className="select"
                      value={codeRole}
                      onChange={(e) => setCodeRole(e.target.value as 'RATECH' | 'SPO')}
                    >
                      <option value="RATECH">Ward RATECH (Technical Desk &amp; PU Code Issuer)</option>
                      <option value="SPO">Ward SPO (Ward Supervision Desk)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="code-ward" className="field-label">
                      Assigned Ward ({adminUser.assigned_lga})
                    </label>
                    <select
                      id="code-ward"
                      className="select"
                      required
                      value={codeWard}
                      onChange={(e) => {
                        setCodeWard(e.target.value);
                        setSelectedClusterPus([]);
                      }}
                    >
                      <option value="">Select ward in {adminUser.assigned_lga}…</option>
                      {lgaWards.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                    </select>
                  </div>

                  {codeWard && (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div className="field-label" style={{ margin: 0 }}>
                        Polling Unit Coverage (Optional Split)
                      </div>
                      <div
                        className="seg"
                        role="group"
                        aria-label="Ward code PU scope"
                        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: '100%' }}
                      >
                        <button
                          type="button"
                          aria-pressed={codeScopeMode === 'ALL'}
                          onClick={() => setCodeScopeMode('ALL')}
                          style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                        >
                          All Ward PUs ({codeWardPus.length})
                        </button>
                        <button
                          type="button"
                          aria-pressed={codeScopeMode === 'CLUSTER'}
                          onClick={() => setCodeScopeMode('CLUSTER')}
                          style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                        >
                          Specific PU Cluster
                        </button>
                      </div>
                      <p className="field-hint" style={{ margin: 0 }}>
                        Keep on <strong>All Ward PUs</strong> if one officer or collaborating
                        SPOs/RATECHs share the entire ward, or select specific units to split a
                        large ward.
                      </p>

                      {codeScopeMode === 'CLUSTER' && (
                        <div
                          style={{
                            border: '1px solid var(--rule)',
                            borderRadius: 6,
                            padding: 10,
                            maxHeight: 160,
                            overflowY: 'auto',
                            background: 'var(--soft)',
                            display: 'grid',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                            <span>
                              Selected: <b>{selectedClusterPus.length}</b> of {codeWardPus.length}
                            </span>
                            <button
                              type="button"
                              className="btn btn-quiet btn-sm"
                              style={{ padding: '2px 6px', fontSize: 11 }}
                              onClick={() =>
                                setSelectedClusterPus(
                                  selectedClusterPus.length === codeWardPus.length
                                    ? []
                                    : codeWardPus.map((u) => u.pu_id)
                                )
                              }
                            >
                              {selectedClusterPus.length === codeWardPus.length
                                ? 'Clear all'
                                : 'Select all'}
                            </button>
                          </div>
                          {codeWardPus.map((u) => (
                            <label
                              key={u.pu_id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontSize: 13,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={selectedClusterPus.includes(u.pu_id)}
                                onChange={() => toggleClusterPu(u.pu_id)}
                              />
                              <span className="mono" style={{ fontWeight: 600 }}>{u.pu_id}</span>
                              <span className="mute">({u.registered_voters} voters)</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      issuingCode ||
                      !codeWard ||
                      (codeScopeMode === 'CLUSTER' && selectedClusterPus.length === 0)
                    }
                    className="btn btn-green"
                  >
                    {issuingCode ? 'Generating code…' : `Generate ${codeRole} Ward Access Code`}
                  </button>

                  {latestWardCode && (
                    <div className="callout callout-ok" role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div>
                        <strong>{latestWardCode.role} ({latestWardCode.ward}):</strong>{' '}
                        <span className="mono" style={{ fontWeight: 700 }}>{latestWardCode.code}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(latestWardCode.code)}
                        className="btn btn-outline btn-sm"
                      >
                        <Copy size={13} aria-hidden="true" />
                        {copiedCode === latestWardCode.code ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>
              </form>

              <section className="panel">
                <div className="panel-head">
                  <h2>Issued Ward Codes ({adminUser.assigned_lga})</h2>
                  <span className="sub">{wardAccessCodes.length} codes</span>
                </div>
                {wardAccessCodes.length === 0 ? (
                  <p className="empty">No RATECH or SPO Ward Access Codes issued in {adminUser.assigned_lga} yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Ward</th>
                          <th>Role</th>
                          <th>Access Code</th>
                          <th>Status</th>
                          <th className="n">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wardAccessCodes.map((c) => {
                          const revoked = isCodeRevoked(c);
                          return (
                            <tr key={c.code}>
                              <td>
                                <div style={{ fontWeight: 600 }}>{c.scope_id}</div>
                                <div
                                  className="mute"
                                  style={{ fontSize: 11 }}
                                  title={c.cluster_pu_ids?.join(', ') || 'All ward units'}
                                >
                                  {c.cluster_pu_ids && c.cluster_pu_ids.length > 0
                                    ? `Cluster (${c.cluster_pu_ids.length} PUs)`
                                    : 'All ward PUs'}
                                </div>
                              </td>
                              <td><span className="tag">{c.role}</span></td>
                              <td className="mono nowrap">{c.code}</td>
                              <td>
                                {revoked ? (
                                  <span className="sev sev-critical">Revoked</span>
                                ) : (
                                  <span className="ok-text">Active</span>
                                )}
                              </td>
                              <td className="n nowrap">
                                <div style={{ display: 'inline-flex', gap: 6 }}>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCode(c.code)}
                                    className="btn btn-outline btn-sm"
                                  >
                                    {copiedCode === c.code ? 'Copied' : 'Copy'}
                                  </button>
                                  {!revoked && (
                                    <button
                                      type="button"
                                      onClick={() => handleRevokeCode(c.code)}
                                      disabled={revokingCode === c.code}
                                      className="btn btn-quiet btn-sm"
                                      style={{ color: 'var(--red)' }}
                                    >
                                      <Ban size={13} aria-hidden="true" /> Revoke
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: INEC GUIDELINES (NATIONAL ICT ONLY) */}
          {activeTab === 'manual' && isSuper && (
            <div className="formsplit">
              <section className="panel">
                <div className="panel-head">
                  <h2>Upload Official INEC Guidelines</h2>
                  <span className="sub">.pdf, .txt, .md, or .json</span>
                </div>
                <div className="panel-body">
                  <p className="mute" style={{ fontSize: 14, marginTop: 0 }}>
                    Documents uploaded here sync directly to PU-Pulse Guide, PU-Pulse Officer, and
                    PU-Pulse Ward.
                  </p>
                  <label className="btn btn-green" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Upload size={15} aria-hidden="true" />
                    Choose guideline file
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,.json"
                      onChange={handleManualFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <div className="mute" style={{ fontSize: 13 }}>
                    Currently live: <b>{manualCount}</b> guideline sections.
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <h2>Uploaded Guideline Files</h2>
                  <span className="sub">{uploadedManualFiles.length} files</span>
                </div>
                {uploadedManualFiles.length === 0 ? (
                  <p className="empty">Built-in 2026 quick-reference guidelines are active. No custom uploads yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>File</th>
                          <th>Uploaded By</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadedManualFiles.map((f) => (
                          <tr key={f.fileName}>
                            <td style={{ fontWeight: 600 }}>
                              <FileText size={14} style={{ display: 'inline', verticalAlign: -2 }} /> {f.fileName}
                            </td>
                            <td className="mute">{f.uploadedBy}</td>
                            <td className="num nowrap">{f.uploadedAt}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 5: POLLING UNITS CSV (NATIONAL ICT ONLY) */}
          {activeTab === 'data' && isSuper && (
            <div className="formsplit">
              <section className="panel">
                <div className="panel-head">
                  <h2>Upload Polling Units Register (.csv)</h2>
                  <span className="sub">{scopedPus.length.toLocaleString()} active units</span>
                </div>
                <div className="panel-body">
                  <p className="mute" style={{ fontSize: 14, marginTop: 0 }}>
                    Active register spans <b>{states.length}</b> states. Upload a CSV to update or
                    replace the synthetic dataset.
                  </p>
                  <label className="btn btn-green" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Upload size={15} aria-hidden="true" />
                    Choose CSV file
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <h2>Uploaded Dataset History</h2>
                  <span className="sub">{uploadedPuFiles.length} uploads</span>
                </div>
                {uploadedPuFiles.length === 0 ? (
                  <p className="empty">Running on seeded synthetic polling units. No custom CSV uploads yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Dataset</th>
                          <th>Details</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadedPuFiles.map((f, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{f.fileName}</td>
                            <td className="mute">{f.details}</td>
                            <td className="num nowrap">{f.uploadedAt}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 6: DIRECT-TIER ICT OFFICER PROVISIONING */}
          {activeTab === 'officers' && canCreateSubAdmins && (
            <div className="formsplit">
              <form onSubmit={handleCreateSubAdmin} className="panel">
                <div className="panel-head">
                  <h2>
                    {isSuper ? 'Create State ICT Officer' : `Create LGA ICT Officer (${adminUser.assigned_state})`}
                  </h2>
                  <span className="sub">
                    {isSuper ? 'National → State delegation' : 'State → LGA delegation'}
                  </span>
                </div>
                <div className="panel-body">
                  <p className="mute" style={{ fontSize: 13, marginTop: 0 }}>
                    {isSuper
                      ? 'National ICT provisions State ICT Officers only. Each State ICT Officer then provisions LGA ICT Officers inside their state.'
                      : `Provision an LGA ICT Officer within ${adminUser.assigned_state}. LGA ICT Officers issue Ward Access Codes for RATECHs and SPOs in their LGA.`}
                  </p>
                  <div>
                    <label htmlFor="off-name" className="field-label">Full name</label>
                    <input
                      id="off-name"
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={isSuper ? 'e.g. Benue State ICT Lead' : 'e.g. Benue LGA-1 ICT Officer'}
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="off-email" className="field-label">Official email</label>
                    <input
                      id="off-email"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="officer@pupulse.demo"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="off-pass" className="field-label">Temporary password (6+ chars)</label>
                    <input
                      id="off-pass"
                      type="password"
                      required
                      minLength={6}
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      className="input"
                    />
                  </div>
                  {isSuper ? (
                    <div>
                      <label htmlFor="off-state" className="field-label">Assigned State</label>
                      <select
                        id="off-state"
                        className="select"
                        required
                        value={newState}
                        onChange={(e) => setNewState(e.target.value)}
                      >
                        <option value="">Select state…</option>
                        {states.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="off-lga" className="field-label">
                        Assigned LGA ({adminUser.assigned_state})
                      </label>
                      <select
                        id="off-lga"
                        className="select"
                        required
                        value={newLga}
                        onChange={(e) => setNewLga(e.target.value)}
                      >
                        <option value="">Select LGA…</option>
                        {newAdminLgas.map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button type="submit" className="btn btn-green">
                    {isSuper ? 'Create State ICT Officer' : 'Create LGA ICT Officer'}
                  </button>
                </div>
              </form>

              <section className="panel">
                <div className="panel-head">
                  <h2>{isSuper ? 'State ICT Officers' : `LGA ICT Officers (${adminUser.assigned_state})`}</h2>
                  <span className="sub">
                    {visibleSubAdmins.length} {visibleSubAdmins.length === 1 ? 'account' : 'accounts'}
                  </span>
                </div>
                {visibleSubAdmins.length === 0 ? (
                  <p className="empty">
                    {isSuper
                      ? 'No State ICT officer accounts created yet.'
                      : `No LGA ICT officer accounts created in ${adminUser.assigned_state} yet.`}
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Officer</th>
                          <th>Role</th>
                          <th>Jurisdiction</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleSubAdmins.map((u) => (
                          <tr key={u.id}>
                            <td className="full">
                              <div style={{ fontWeight: 600 }}>{u.username}</div>
                              <div className="mute" style={{ fontSize: 13 }}>{u.email}</div>
                            </td>
                            <td>
                              <span className="tag">{ROLE_LABELS[u.role] || u.role}</span>
                            </td>
                            <td className="mute">
                              {u.assigned_state || 'National'}
                              {u.assigned_lga ? ` / ${u.assigned_lga}` : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 7: TIER-SCOPED ACTIVITY LOG */}
          {activeTab === 'audit' && (
            <section className="panel">
              <div className="panel-head">
                <h2>
                  {isSuper
                    ? 'National Governance Log'
                    : isStateIct
                    ? `${adminUser.assigned_state} State Governance Log`
                    : `${adminUser.assigned_lga} Ward Operations Log`}
                </h2>
                <span className="sub">{cleanActivityLogs.length} events</span>
              </div>
              <div className="panel-body" style={{ paddingBottom: 6 }}>
                <p className="mute" style={{ fontSize: 13, margin: 0 }}>
                  {auditSubtitle}
                </p>
              </div>
              {cleanActivityLogs.length === 0 ? (
                <p className="empty">No events recorded for this jurisdiction yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="dtable stack">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Officer</th>
                        <th>Activity</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cleanActivityLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="num nowrap">
                            {l.timestamp_utc.replace('T', ' ').slice(0, 16)}
                          </td>
                          <td className="nowrap">
                            <span className="tag">{l.officerLabel}</span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{l.activityLabel}</td>
                          <td className="mute full">{l.cleanDetails}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}