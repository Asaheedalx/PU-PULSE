'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Lock,
  LogOut,
  RefreshCw,
  Upload,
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
  const { theme, toggleTheme } = useConsoleTheme();
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authView, setAuthView] = useState<'login' | 'forgot'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');

  const [activeTab, setActiveTab] = useState<
    'overview' | 'breakdown' | 'officers' | 'data' | 'manual' | 'audit'
  >('overview');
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
      <main className="authpage console" data-theme={theme}>
        <div className="authcard">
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
                  ? 'Independent #AI4Elections prototype. Sign in as National, State, or LGA Admin.'
                  : 'Enter your demo email to receive a password reset link.'}
              </p>
            </div>

            {authView === 'login' ? (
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
                <div className="form-row">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      setLoginEmail('admin@pupulse.demo');
                      setLoginPassword('Admin2027!');
                    }}
                  >
                    Fill Demo National Admin
                  </button>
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

  const commandNav: Array<{ id: typeof activeTab; label: string; count: number; show: boolean }> = [
    { id: 'overview', label: 'Overview', count: scopedPus.length, show: true },
    { id: 'breakdown', label: `${hierarchyLevel} Directory`, count: breakdownRows.length, show: true },
  ];

  const adminNavItems: Array<{ id: typeof activeTab; label: string; count: number; show: boolean }> = [
    { id: 'manual', label: 'INEC Guidelines', count: manualCount, show: isSuper },
    { id: 'data', label: 'Polling Units', count: scopedPus.length, show: isSuper },
    { id: 'officers', label: 'ICT Officers', count: subAdmins.length, show: canCreateSubAdmins },
    { id: 'audit', label: 'Activity Log', count: cleanActivityLogs.length, show: true },
  ];
  const adminNav = adminNavItems.filter((n) => n.show);

  const allNav = [...commandNav, ...adminNav];

  return (
    <main className="console" data-theme={theme}>
      <div className="shell">
        <aside className="side" aria-label="Command navigation">
          <Brand />
          <div className="nav-h">Command Hub</div>
          <ul className="nav nav-main">
            {commandNav.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={activeTab === item.id ? 'on' : ''}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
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
                  onClick={() => setActiveTab(item.id)}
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
                onClick={handleLogout}
                style={{ width: '100%', textAlign: 'left', color: 'var(--red)' }}
              >
                <LogOut size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />
                Sign out
              </button>
            </li>
          </ul>
        </aside>

        <div className="main">
          <div className="topbar">
            <div className="crumb">
              <span>
                {adminUser.role === 'SUPER_ADMIN'
                  ? 'National Command'
                  : adminUser.role === 'STATE_ICT'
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
                              <td style={{ fontWeight: 600 }}>{row.name}</td>
                              <td className="n">{row.totalPus}</td>
                              <td className="n">{row.noNetworkPus}</td>
                              <td className="n">{row.alerts}</td>
                              <td className="n ok-text">{row.responded}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="panel-body" style={{ borderTop: '1px solid var(--rule)' }}>
                    <div className="form-row">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setActiveTab('breakdown')}
                      >
                        Full {hierarchyLevel} Directory
                      </button>
                      {isSuper && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setActiveTab('manual')}
                          >
                            Upload INEC Guidelines
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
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
                    <h2>Readiness &amp; Public Portal Reach</h2>
                    <span className="sub">Anonymized counts · zero voter PII</span>
                  </div>
                  <div className="panel-body">
                    <dl className="kv">
                      <dt>INEC Guidelines</dt>
                      <dd>{manualCount} live sections synced</dd>
                      <dt>Voter Guide Signups</dt>
                      <dd>{voterSignups.toLocaleString()}</dd>
                      <dt>Ad-Hoc Trainee Signups</dt>
                      <dd>{traineeSignups.toLocaleString()}</dd>
                      <dt>RATECH / SPO Split</dt>
                      <dd>
                        {ratechAlerts} RATECH · {spoAlerts} SPO ({pendingCount} pending)
                      </dd>
                      <dt>ICT Officers</dt>
                      <dd>{subAdmins.length} active accounts</dd>
                    </dl>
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

          {/* TAB 3: INEC GUIDELINES */}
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

          {/* TAB 4: POLLING UNITS CSV */}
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

          {/* TAB 5: ICT OFFICERS */}
          {activeTab === 'officers' && canCreateSubAdmins && (
            <div className="formsplit">
              <form onSubmit={handleCreateSubAdmin} className="panel">
                <div className="panel-head">
                  <h2>Create ICT Officer Account</h2>
                  <span className="sub">Hierarchical State / LGA access</span>
                </div>
                <div className="panel-body">
                  <div>
                    <label htmlFor="off-role" className="field-label">Role</label>
                    <select
                      id="off-role"
                      className="select"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as 'STATE_ICT' | 'LGA_ICT')}
                      disabled={adminUser.role === 'STATE_ICT'}
                    >
                      {adminUser.role === 'SUPER_ADMIN' && (
                        <option value="STATE_ICT">State ICT Officer</option>
                      )}
                      <option value="LGA_ICT">LGA ICT Officer</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="off-name" className="field-label">Full name</label>
                    <input
                      id="off-name"
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Benue State ICT Lead"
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
                  <div className="form-row">
                    <div>
                      <label htmlFor="off-state" className="field-label">Assigned State</label>
                      <select
                        id="off-state"
                        className="select"
                        value={newState}
                        disabled={Boolean(adminUser.assigned_state)}
                        onChange={(e) => {
                          setNewState(e.target.value);
                          setNewLga('');
                        }}
                      >
                        <option value="">Select state…</option>
                        {states.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    {newRole === 'LGA_ICT' && (
                      <div>
                        <label htmlFor="off-lga" className="field-label">Assigned LGA</label>
                        <select
                          id="off-lga"
                          className="select"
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
                  </div>
                  <button type="submit" className="btn btn-green">
                    Create ICT officer
                  </button>
                </div>
              </form>

              <section className="panel">
                <div className="panel-head">
                  <h2>ICT Officers Directory</h2>
                  <span className="sub">{subAdmins.length} accounts</span>
                </div>
                {subAdmins.length === 0 ? (
                  <p className="empty">No ICT officer accounts yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Officer</th>
                          <th>Role</th>
                          <th>Scope</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subAdmins.map((u) => (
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

          {/* TAB 6: ACTIVITY LOG */}
          {activeTab === 'audit' && (
            <section className="panel">
              <div className="panel-head">
                <h2>Operational Activity Log</h2>
                <span className="sub">{cleanActivityLogs.length} high-signal events</span>
              </div>
              {cleanActivityLogs.length === 0 ? (
                <p className="empty">No operational activity recorded yet.</p>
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
                          <td>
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
