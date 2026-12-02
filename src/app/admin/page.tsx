'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Upload,
  BookOpen,
  ClipboardList,
  CheckCircle2,
  Users,
  BarChart3,
  LogOut,
  Lock,
  WifiOff,
  FileText,
  ArrowRight,
  Menu,
  X,
  MapPin,
  Radio,
  Search,
  RefreshCw,
} from 'lucide-react';
import { PollingUnit } from '@/lib/types';
import { PuPulseLogo } from '@/components/pu-pulse-logo';
import {
  Alert,
  Button,
  Card,
  FormField,
  getFieldDescribedBy,
  Input,
  Select,
} from '@/components/ui';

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

const ADMIN_SESSION_KEY = 'populse_admin_user_v1';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'National ICT Director',
  STATE_ICT: 'State ICT Officer',
  LGA_ICT: 'LGA ICT Officer',
  GATEWAY: 'SMS Gateway',
  RATECH: 'Ward RATECH',
  SPO: 'Ward SPO',
};

const ACTIVITY_LABELS: Record<string, string> = {
  SMS_INGESTED: 'Urgent Field Alert Received',
  ALERT_CLAIMED_DISPATCHED: 'Field Support Responded',
  MANUAL_UPDATED: 'INEC Guideline Uploaded',
  CSV_UPLOAD_PUS: 'Polling Units Register Uploaded',
  ADMIN_CREATED: 'ICT Officer Account Created',
  CODE_GENERATED: 'Access Code Issued',
  CODE_REVOKED: 'Access Code Revoked',
  CODE_ACTIVATED: 'Polling Unit Activated',
};

export default function AdminPortalPage() {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authView, setAuthView] = useState<'login' | 'forgot'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');

  const [activeTab, setActiveTab] = useState<
    'overview' | 'breakdown' | 'officers' | 'data' | 'manual' | 'audit'
  >('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [alerts, setAlerts] = useState<FieldAlert[]>([]);
  const [manualCount, setManualCount] = useState<number>(0);
  const [voterSignups, setVoterSignups] = useState<number>(0);
  const [traineeSignups, setTraineeSignups] = useState<number>(0);
  const [subAdmins, setSubAdmins] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [toast, setToast] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newRole, setNewRole] = useState<'STATE_ICT' | 'LGA_ICT'>('STATE_ICT');
  const [newState, setNewState] = useState('');
  const [newLga, setNewLga] = useState('');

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
      const [pRes, aRes, mRes, uRes, lRes, anRes] = await Promise.all([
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
      ]);

      if (Array.isArray(pRes.units)) setPus(pRes.units);
      if (Array.isArray(aRes.alerts)) setAlerts(aRes.alerts);
      if (typeof mRes.count === 'number') setManualCount(mRes.count);
      if (Array.isArray(uRes.users)) setSubAdmins(uRes.users);
      if (Array.isArray(lRes.logs)) setLogs(lRes.logs);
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
      if (adminUser.assigned_state) setNewState(adminUser.assigned_state);
      if (adminUser.role === 'STATE_ICT') setNewRole('LGA_ICT');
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

  const scopedAlerts = useMemo(() => {
    if (!adminUser) return [];
    return alerts.filter((a) => {
      if (adminUser.assigned_state && a.state && a.state !== adminUser.assigned_state) return false;
      if (adminUser.assigned_lga && a.lga && a.lga !== adminUser.assigned_lga) return false;
      return true;
    });
  }, [alerts, adminUser]);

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
      const key = getKey(a.state, a.lga, a.ward);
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
  }, [scopedPus, scopedAlerts, hierarchyLevel, searchQuery]);

  // Exact list of uploaded INEC Manual files (deduplicated by filename)
  const uploadedManualFiles = useMemo(() => {
    const seen = new Map<string, { fileName: string; uploadedAt: string; uploadedBy: string }>();
    for (const l of logs) {
      if (l.action === 'MANUAL_UPDATED' && l.target_id && !seen.has(l.target_id)) {
        seen.set(l.target_id, {
          fileName: l.target_id,
          uploadedAt: l.timestamp_utc.replace('T', ' ').slice(0, 16),
          uploadedBy: ROLE_LABELS[l.actor_role] || l.actor_role,
        });
      }
    }
    return Array.from(seen.values());
  }, [logs]);

  // Exact list of uploaded Polling Unit CSV files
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

  // Clean operational activity log (hides system noise & low-value entries)
  const cleanActivityLogs = useMemo(() => {
    const allowed = new Set([
      'SMS_INGESTED',
      'ALERT_CLAIMED_DISPATCHED',
      'MANUAL_UPDATED',
      'CSV_UPLOAD_PUS',
      'ADMIN_CREATED',
      'CODE_REVOKED',
    ]);
    return logs
      .filter((l) => allowed.has(l.action))
      .filter((l) => !l.details.startsWith('Loaded 1 sections'))
      .map((l) => ({
        ...l,
        officerLabel: ROLE_LABELS[l.actor_role] || l.actor_role,
        activityLabel: ACTIVITY_LABELS[l.action] || l.action,
        cleanDetails:
          l.action === 'MANUAL_UPDATED'
            ? `Uploaded file: ${l.target_id}`
            : l.action === 'ALERT_CLAIMED_DISPATCHED'
            ? `Response logged for alert #${l.target_id.slice(-6)}`
            : l.action === 'SMS_INGESTED'
            ? l.details
                .replace('-> RATECH (MANUAL_TECH)', 'requested RATECH technical support')
                .replace('-> SPO (MANUAL_OPS)', 'requested SPO operational support')
            : l.details,
      }));
  }, [logs]);

  const states = useMemo(() => Array.from(new Set(scopedPus.map((u) => u.state))).sort(), [scopedPus]);
  const newAdminLgas = useMemo(
    () =>
      newState
        ? Array.from(new Set(scopedPus.filter((u) => u.state === newState).map((u) => u.lga))).sort()
        : [],
    [scopedPus, newState]
  );

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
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
      <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink sm:p-6">
        <Card className="w-full max-w-md space-y-5 p-6 sm:p-7">
          <div className="flex items-center gap-2.5">
            <PuPulseLogo className="h-9 w-9 shrink-0 shadow-sm" />
            <div className="flex items-center gap-1.5 text-brand">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-wider">
                PU-Pulse Command
              </span>
            </div>
          </div>
          <div>
            <h1 className="text-xl font-bold text-ink">
              {authView === 'login' ? 'PU-Pulse Command Sign In' : 'Reset Password'}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              {authView === 'login'
                ? 'Independent #AI4Elections prototype. Sign in as National, State, or LGA Admin.'
                : 'Enter your demo email to receive a password reset link.'}
            </p>
          </div>

          {authView === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <FormField id="admin-email" label="Official email" required>
                <Input
                  id="admin-email"
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@pupulse.demo"
                  autoComplete="username"
                  aria-required="true"
                />
              </FormField>
              <FormField id="admin-password" label="Password" required>
                <Input
                  id="admin-password"
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  aria-required="true"
                />
              </FormField>
              {authMsg && <Alert tone="info">{authMsg}</Alert>}
              {authErr && (
                <Alert tone="error" heading="Sign in failed">
                  {authErr}
                </Alert>
              )}
              <Button
                type="submit"
                isLoading={authMsg === 'Signing in...'}
                className="w-full"
              >
                Sign In
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLoginEmail('admin@pupulse.demo');
                    setLoginPassword('Admin2027!');
                  }}
                >
                  Fill Demo National Admin
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setAuthView('forgot');
                    setAuthErr('');
                    setAuthMsg('');
                  }}
                >
                  Forgot Password?
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgot} className="space-y-4">
              <FormField id="forgot-email" label="Official email" required>
                <Input
                  id="forgot-email"
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@pupulse.demo"
                  autoComplete="email"
                  aria-required="true"
                />
              </FormField>
              {authMsg && <Alert tone="success">{authMsg}</Alert>}
              {authErr && (
                <Alert tone="error" heading="Reset link failed">
                  {authErr}
                </Alert>
              )}
              <Button type="submit" className="w-full">
                Send Reset Link
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => setAuthView('login')}
              >
                Back to Sign In
              </Button>
            </form>
          )}
        </Card>
      </main>
    );
  }

  /* ---------------- ACTION HANDLERS ---------------- */
  async function handleCreateSubAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!adminUser) return;
    const res = await fetch('/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorRole: adminUser.role,
        email: newEmail,
        username: newName,
        password: newPass,
        role: newRole,
        assigned_state: newState || adminUser.assigned_state,
        assigned_lga: newRole === 'LGA_ICT' ? newLga : null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Created ${ROLE_LABELS[newRole]} account for ${newEmail}.`);
      setNewEmail('');
      setNewName('');
      setNewPass('');
      refreshAll(adminUser);
    } else {
      notify(data?.error?.message || 'Could not create account.');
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

  const isSuper = adminUser.role === 'SUPER_ADMIN';
  const canCreateSubAdmins = adminUser.role === 'SUPER_ADMIN' || adminUser.role === 'STATE_ICT';

  const navItems = [
    { id: 'overview', label: 'Overview', icon: BarChart3, show: true },
    { id: 'breakdown', label: `${hierarchyLevel} Directory`, icon: MapPin, show: true },
    { id: 'manual', label: 'INEC Guidelines', icon: BookOpen, show: isSuper },
    { id: 'data', label: 'Polling Units', icon: Upload, show: isSuper },
    { id: 'officers', label: 'ICT Officers', icon: Users, show: canCreateSubAdmins },
    { id: 'audit', label: 'Activity Log', icon: ClipboardList, show: true },
  ].filter((n) => n.show);

  return (
    <div className="h-screen overflow-hidden bg-[#F4F6F8] text-[#111827] flex">
      {/* MOBILE OVERLAY */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}

      {/* DARK EXECUTIVE SIDEBAR */}
      <aside
        id="admin-sidebar"
        className={`fixed lg:static inset-y-0 left-0 z-40 w-60 bg-[#0F172A] text-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <PuPulseLogo className="h-8 w-8 shrink-0 shadow-sm" />
              <span className="font-bold tracking-wide text-sm text-white">PU-Pulse Command</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden rounded-control p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="p-4 space-y-6">
            <div>
              <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Command Hub
              </div>
              <nav className="space-y-1">
                {navItems.slice(0, 2).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id as any);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition ${
                        active
                          ? 'bg-[#14532D] text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" /> {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div>
              <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Administration
              </div>
              <nav className="space-y-1">
                {navItems.slice(2).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id as any);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition ${
                        active
                          ? 'bg-[#14532D] text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" /> {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-900/60 text-xs font-semibold py-2.5 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* TOP HEADER (LOCKED) */}
        <header className="h-16 shrink-0 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-control p-1.5 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-sidebar"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-[#111827]">
                {navItems.find((n) => n.id === activeTab)?.label || 'Dashboard Overview'}
              </h1>
              <p className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                {adminUser.role === 'SUPER_ADMIN'
                  ? 'National Command Metrics'
                  : adminUser.role === 'STATE_ICT'
                  ? `${adminUser.assigned_state} State Operations`
                  : `${adminUser.assigned_lga} LGA Operations`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:block">
              <label
                htmlFor="admin-search"
                className="mb-1 block text-[11px] font-semibold leading-none text-ink-muted"
              >
                Search {hierarchyLevel.toLowerCase()}
              </label>
              <div className="flex w-60 items-center gap-2 rounded-control border border-line bg-surface-subtle px-3 py-1.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
                <Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <input
                  id="admin-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${hierarchyLevel.toLowerCase()}...`}
                  className="w-full bg-transparent text-sm text-slate-700 placeholder:text-ink-faint focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => refreshAll(adminUser)}
              title="Refresh data"
              aria-label="Refresh data"
              aria-busy={refreshing || undefined}
              className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={refreshing}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="text-right">
                <div className="text-xs font-bold text-[#111827]">{adminUser.username}</div>
                <div className="text-[10px] font-bold uppercase text-[#14532D]">
                  {ROLE_LABELS[adminUser.role]}
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#14532D] text-white flex items-center justify-center font-bold text-xs">
                {adminUser.username.slice(0, 2).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 lg:px-8 pb-6">
          <div className="max-w-7xl w-full mx-auto space-y-4">
          {toast && (
            <Alert tone="success" className="font-semibold">
              {toast}
            </Alert>
          )}

          {/* TAB 1: EXECUTIVE OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {/* COMPACT KPI CARDS */}
              <section className="pt-2 pb-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-[#14532D] px-4 py-3 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Polling Units</span>
                    <MapPin className="w-3.5 h-3.5 text-[#14532D]" />
                  </div>
                  <div className="text-xl font-bold text-[#111827] mt-1">
                    {scopedPus.length.toLocaleString()}
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden flex">
                    <div
                      className="bg-[#14532D] h-full"
                      style={{ width: `${100 - noNetworkPct}%` }}
                    />
                    <div className="bg-amber-500 h-full" style={{ width: `${noNetworkPct}%` }} />
                  </div>
                  <div className="flex justify-between text-[10px] font-semibold mt-1">
                    <span className="text-[#14532D]">{onlineCapableCount} 3G/4G</span>
                    <span className="text-amber-600">{noNetworkCount} Offline/2G</span>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-blue-600 px-4 py-3 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Field Alerts</span>
                    <Radio className="w-3.5 h-3.5 text-blue-600" />
                  </div>
                  <div className="text-xl font-bold text-[#111827] mt-1">{scopedAlerts.length}</div>
                  <div className="text-[11px] text-slate-500 mt-1.5 font-medium">
                    {ratechAlerts} RATECH • {spoAlerts} SPO
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-emerald-500 px-4 py-3 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Response Rate</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="text-xl font-bold text-emerald-700 mt-1">{responseRate}%</div>
                  <div className="text-[11px] text-slate-500 mt-1.5 font-medium">
                    {respondedCount} of {scopedAlerts.length} responded
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-amber-500 px-4 py-3 shadow-sm">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span>No-Network Units</span>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                  </div>
                  <div className="text-xl font-bold text-amber-700 mt-1">{noNetworkPct}%</div>
                  <div className="text-[11px] text-slate-500 mt-1.5 font-medium">
                    {noNetworkCount} PUs need 2G SMS / prep
                  </div>
                </div>
              </section>

              {/* 2-COLUMN EXECUTIVE GRID */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* LEFT: OPERATIONS BREAKDOWN CARD */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-[#111827] uppercase tracking-wide">
                        Field Support Breakdown
                      </h2>
                      <p className="text-xs text-slate-400">
                        Top active {hierarchyLevel.toLowerCase()}s & live response status
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Resolution Rate
                      </div>
                      <div className="text-sm font-bold text-[#14532D]">{responseRate}%</div>
                    </div>
                  </div>

                  {/* Compact Top 4 Rows */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                        <tr>
                          <th className="py-2">{hierarchyLevel}</th>
                          <th className="py-2 text-right">PUs</th>
                          <th className="py-2 text-right">No-Net</th>
                          <th className="py-2 text-right">Alerts</th>
                          <th className="py-2 text-right">Responded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {breakdownRows.slice(0, 4).map((row) => (
                          <tr key={row.name}>
                            <td className="py-3 font-semibold text-[#111827]">{row.name}</td>
                            <td className="py-3 text-right font-mono text-slate-600">{row.totalPus}</td>
                            <td className="py-3 text-right font-mono text-amber-600">
                              {row.noNetworkPus}
                            </td>
                            <td className="py-3 text-right font-mono font-bold">{row.alerts}</td>
                            <td className="py-3 text-right font-mono text-emerald-700 font-semibold">
                              {row.responded}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-emerald-700">RESPONDED ({respondedCount})</span>
                      <span className="text-rose-600">PENDING ({pendingCount})</span>
                    </div>
                    <div className="w-full h-2 bg-rose-100 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-600 h-full transition-all"
                        style={{ width: `${responseRate}%` }}
                      />
                    </div>
                  </div>

                  {/* Highlight Action Banner */}
                  <div className="bg-[#F4F6F3] border border-[#D1D9D3] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14532D]">
                      Monitoring {breakdownRows.length} {hierarchyLevel.toLowerCase()}s across your jurisdiction
                    </span>
                    <button
                      onClick={() => setActiveTab('breakdown')}
                      className="text-xs font-bold text-[#14532D] hover:underline flex items-center gap-1"
                    >
                      View Full {hierarchyLevel} List <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* 3 Mini Sub-Cards */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-blue-50/60 border border-blue-100 rounded-lg p-3">
                      <div className="text-[10px] font-bold uppercase text-blue-600">RATECH Tech</div>
                      <div className="text-lg font-bold text-[#111827] mt-0.5">{ratechAlerts}</div>
                    </div>
                    <div className="bg-emerald-50/60 border border-emerald-100 rounded-lg p-3">
                      <div className="text-[10px] font-bold uppercase text-emerald-700">SPO Ops</div>
                      <div className="text-lg font-bold text-[#111827] mt-0.5">{spoAlerts}</div>
                    </div>
                    <div className="bg-amber-50/60 border border-amber-100 rounded-lg p-3">
                      <div className="text-[10px] font-bold uppercase text-amber-700">Manuals Live</div>
                      <div className="text-lg font-bold text-[#111827] mt-0.5">
                        {uploadedManualFiles.length || 1}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: READINESS & QUICK ACTIONS */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <h2 className="text-sm font-bold text-[#111827] uppercase tracking-wide">
                      Network & Telecom Readiness
                    </h2>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-600">Network Coverage Split</span>
                        <span className="text-slate-500">
                          {onlineCapableCount} Online | {noNetworkCount} No-Net/2G
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-amber-400 rounded-full overflow-hidden">
                        <div
                          className="bg-[#14532D] h-full"
                          style={{ width: `${100 - noNetworkPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-600">INEC Guidelines Synced</span>
                        <span className="text-[#14532D] font-bold">
                          {manualCount > 0 ? 'Active' : 'Pending'}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="bg-emerald-600 h-full w-full" />
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Public Portal Reach
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Anonymized counts • Zero PII
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-[#F4F6F8] border border-slate-200 rounded-lg p-3">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Voter Guide
                          </div>
                          <div className="text-lg font-bold text-[#14532D] mt-0.5">
                            {voterSignups.toLocaleString()}
                          </div>
                        </div>
                        <div className="bg-[#F4F6F8] border border-slate-200 rounded-lg p-3">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Ad-Hoc Trainees
                          </div>
                          <div className="text-lg font-bold text-blue-700 mt-0.5">
                            {traineeSignups.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* QUICK ACTIONS GRID */}
                  <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <h2 className="text-sm font-bold text-[#111827] uppercase tracking-wide">
                      Quick Actions
                    </h2>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setActiveTab('breakdown')}
                        className="flex items-center gap-2 p-3 rounded-lg border border-slate-200 hover:border-[#14532D] hover:bg-[#F4F6F3] text-xs font-semibold text-slate-700 transition text-left"
                      >
                        <MapPin className="w-4 h-4 text-[#14532D] shrink-0" />
                        {hierarchyLevel} Directory
                      </button>

                      {isSuper && (
                        <button
                          onClick={() => setActiveTab('manual')}
                          className="flex items-center gap-2 p-3 rounded-lg border border-slate-200 hover:border-[#14532D] hover:bg-[#F4F6F3] text-xs font-semibold text-slate-700 transition text-left"
                        >
                          <BookOpen className="w-4 h-4 text-[#14532D] shrink-0" />
                          INEC Guidelines
                        </button>
                      )}

                      {isSuper && (
                        <button
                          onClick={() => setActiveTab('data')}
                          className="flex items-center gap-2 p-3 rounded-lg border border-slate-200 hover:border-[#14532D] hover:bg-[#F4F6F3] text-xs font-semibold text-slate-700 transition text-left"
                        >
                          <Upload className="w-4 h-4 text-[#14532D] shrink-0" />
                          Polling Units
                        </button>
                      )}

                      {canCreateSubAdmins && (
                        <button
                          onClick={() => setActiveTab('officers')}
                          className="flex items-center gap-2 p-3 rounded-lg border border-slate-200 hover:border-[#14532D] hover:bg-[#F4F6F3] text-xs font-semibold text-slate-700 transition text-left"
                        >
                          <Users className="w-4 h-4 text-[#14532D] shrink-0" />
                          ICT Officers
                        </button>
                      )}

                      <button
                        onClick={() => setActiveTab('audit')}
                        className="flex items-center gap-2 p-3 rounded-lg border border-slate-200 hover:border-[#14532D] hover:bg-[#F4F6F3] text-xs font-semibold text-slate-700 transition text-left"
                      >
                        <ClipboardList className="w-4 h-4 text-[#14532D] shrink-0" />
                        Activity Log
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: FULL STATE / LGA / WARD DIRECTORY (CARD GRID + TABLE) */}
          {activeTab === 'breakdown' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#111827]">
                  All {hierarchyLevel}s ({breakdownRows.length})
                </h2>
                <button
                  onClick={() => setActiveTab('overview')}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  ← Back to Overview
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {breakdownRows.map((row) => (
                  <div
                    key={row.name}
                    className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#111827]">{row.name}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#E9EFEA] text-[#14532D]">
                        {row.totalPus} PUs
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#F4F6F8] rounded-lg p-2.5 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-400">No-Net</div>
                        <div className="font-bold text-amber-600">{row.noNetworkPus}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Alerts</div>
                        <div className="font-bold text-[#111827]">{row.alerts}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Responded</div>
                        <div className="font-bold text-emerald-700">{row.responded}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB 3: INEC GUIDELINES (WITH EXACT LIST OF UPLOADED FILES) */}
          {activeTab === 'manual' && isSuper && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Official INEC Regulations & Guidelines
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Upload official INEC documents (.pdf or .txt). All uploaded files are automatically synced to PU-Pulse Guide, PU-Pulse Officer, and PU-Pulse Ward.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="manual-file" className="block text-sm font-semibold text-ink">
                  Upload INEC guideline file
                </label>
                <input
                  id="manual-file"
                  type="file"
                  accept=".pdf,.txt,.md,.json"
                  onChange={handleManualFileUpload}
                  aria-describedby="manual-file-hint"
                  className="block w-full text-sm text-ink-secondary file:mr-4 file:rounded-control file:border-0 file:bg-brand file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <p id="manual-file-hint" className="text-xs text-ink-muted">
                  Accepted formats: PDF, TXT, MD, or JSON. Uploads sync to all field apps.
                </p>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Uploaded Documents ({uploadedManualFiles.length + 1})
                </div>

                {uploadedManualFiles.map((f) => (
                  <div
                    key={f.fileName}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#F4F6F8] border border-slate-200 rounded-lg px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#14532D] shrink-0" />
                      <span className="font-semibold text-[#111827] truncate">{f.fileName}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] text-slate-500">
                        Uploaded {f.uploadedAt} by {f.uploadedBy}
                      </span>
                      <span className="text-[11px] text-emerald-700 font-semibold">Active</span>
                    </div>
                  </div>
                ))}

                <div className="flex items-center justify-between bg-[#F4F6F8] border border-slate-200 rounded-lg px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="font-semibold text-slate-700">
                      INEC Core Election Day Quick-Reference (Built-in)
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-700 font-semibold">Active</span>
                </div>
              </div>
            </section>
          )}

          {/* TAB 4: POLLING UNITS (WITH UPLOADED REGISTER HISTORY) */}
          {activeTab === 'data' && isSuper && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">Polling Units Register (.csv)</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Active Polling Units loaded: <strong>{pus.length.toLocaleString()}</strong> across{' '}
                  <strong>{states.length}</strong> states.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="csv-file" className="block text-sm font-semibold text-ink">
                  Upload polling units register
                </label>
                <input
                  id="csv-file"
                  type="file"
                  accept=".csv"
                  onChange={handleCsvUpload}
                  aria-describedby="csv-file-hint"
                  className="block w-full text-sm text-ink-secondary file:mr-4 file:rounded-control file:border-0 file:bg-brand file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <p id="csv-file-hint" className="text-xs text-ink-muted">
                  CSV upload replaces the active polling unit register for this prototype dataset.
                </p>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Active Polling Unit Datasets
                </div>
                {uploadedPuFiles.map((f, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#F4F6F8] border border-slate-200 rounded-lg px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-[#14532D]" />
                      <span className="font-semibold text-[#111827]">{f.fileName}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {f.details} • {f.uploadedAt}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between bg-[#F4F6F8] border border-slate-200 rounded-lg px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span className="font-semibold text-slate-700">
                      polling_units_synthetic.csv (Prototype Dataset)
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    {pus.length} units active
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* TAB 5: ICT OFFICERS */}
          {activeTab === 'officers' && canCreateSubAdmins && (
            <section className="space-y-4">
              <form
                onSubmit={handleCreateSubAdmin}
                className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4"
              >
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Add State or LGA ICT Officer
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Create a scoped command account for a state or local government area.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <FormField id="new-officer-name" label="Officer full name" required>
                    <Input
                      id="new-officer-name"
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Amina Bello"
                      autoComplete="name"
                      aria-required="true"
                    />
                  </FormField>
                  <FormField id="new-officer-email" label="Official email" required>
                    <Input
                      id="new-officer-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="officer@pupulse.demo"
                      autoComplete="email"
                      aria-required="true"
                    />
                  </FormField>
                  <FormField
                    id="new-officer-password"
                    label="Temporary password"
                    hint="At least 6 characters."
                    required
                  >
                    <Input
                      id="new-officer-password"
                      type="password"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      placeholder="Enter a temporary password"
                      autoComplete="new-password"
                      aria-required="true"
                      aria-describedby={getFieldDescribedBy('new-officer-password', {
                        hint: true,
                      })}
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FormField id="new-officer-role" label="Officer role" required>
                    <Select
                      id="new-officer-role"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as 'STATE_ICT' | 'LGA_ICT')}
                      aria-required="true"
                    >
                      {isSuper && <option value="STATE_ICT">State ICT Officer</option>}
                      <option value="LGA_ICT">LGA ICT Officer</option>
                    </Select>
                  </FormField>
                  <FormField id="new-officer-state" label="Assigned state" required>
                    <Select
                      id="new-officer-state"
                      value={newState}
                      disabled={Boolean(adminUser.assigned_state)}
                      onChange={(e) => {
                        setNewState(e.target.value);
                        setNewLga('');
                      }}
                      aria-required="true"
                    >
                      <option value="">Assign state...</option>
                      {states.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  {newRole === 'LGA_ICT' && (
                    <FormField id="new-officer-lga" label="Assigned LGA" required>
                      <Select
                        id="new-officer-lga"
                        value={newLga}
                        disabled={!newState}
                        onChange={(e) => setNewLga(e.target.value)}
                        aria-required="true"
                      >
                        <option value="">Assign LGA...</option>
                        {newAdminLgas.map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  )}
                  <div className="flex items-end">
                    <Button type="submit" className="w-full">
                      Create Officer
                    </Button>
                  </div>
                </div>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">Officer Name</th>
                      <th className="p-3.5">Email</th>
                      <th className="p-3.5">Role</th>
                      <th className="p-3.5">Jurisdiction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subAdmins.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3.5 font-semibold text-[#111827]">{u.username}</td>
                        <td className="p-3.5 font-mono text-slate-600">{u.email}</td>
                        <td className="p-3.5 text-[#14532D] font-semibold">
                          {ROLE_LABELS[u.role] || u.role}
                        </td>
                        <td className="p-3.5 text-slate-500">
                          {u.assigned_state || 'National'}{' '}
                          {u.assigned_lga ? `• ${u.assigned_lga}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 6: CLEAN OPERATIONAL ACTIVITY LOG */}
          {activeTab === 'audit' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-bold text-[#111827]">Operational Activity Log</h2>
                <p className="text-xs text-slate-400">
                  Tracks urgent field escalations, officer responses, and official INEC updates
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">Date & Time</th>
                      <th className="p-3.5">Role</th>
                      <th className="p-3.5">Event</th>
                      <th className="p-3.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cleanActivityLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400">
                          No operational events logged yet.
                        </td>
                      </tr>
                    ) : (
                      cleanActivityLogs.map((l) => (
                        <tr key={l.id} className="hover:bg-slate-50">
                          <td className="p-3.5 font-mono text-slate-500 whitespace-nowrap">
                            {l.timestamp_utc.replace('T', ' ').slice(0, 16)}
                          </td>
                          <td className="p-3.5 font-semibold text-[#14532D] whitespace-nowrap">
                            {l.officerLabel}
                          </td>
                          <td className="p-3.5 font-medium text-[#111827] whitespace-nowrap">
                            {l.activityLabel}
                          </td>
                          <td className="p-3.5 text-slate-600">{l.cleanDetails}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          </div>
        </main>
      </div>
    </div>
  );
}