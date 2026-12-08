'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, FileText, LogOut, RefreshCw, Upload } from 'lucide-react';
import { Brand } from '@/components/Logo';
import type { PollingUnit } from '@/lib/types';
import {
  ActivationCodeRecord,
  AuthSession,
  AuthUser,
  clearStoredSession,
  createActivationCode,
  createInvite,
  demoQuickLogin,
  getStoredSession,
  InviteRecord,
  isDemoMode,
  listActivationCodes,
  listInvites,
  listUsers,
  revokeActivationCode,
  revokeInvite,
  updateUserRole,
  updateUserStatus,
  UserRole,
} from '@/lib/api-client';

type AdminTab =
  | 'overview'
  | 'breakdown'
  | 'invites'
  | 'users'
  | 'codes'
  | 'officers'
  | 'manual'
  | 'data'
  | 'audit';

interface IctOfficer {
  id: string;
  email: string;
  username: string;
  role: 'SUPER_ADMIN' | 'STATE_ICT' | 'LGA_ICT';
  assigned_state: string | null;
  assigned_lga: string | null;
  created_at?: string;
}

interface AuditLogEntry {
  id?: string;
  _id?: string;
  actor_role: string;
  action: string;
  target: string;
  details: string;
  created_at?: string;
  createdAt?: string;
}

interface AnalyticsSummary {
  total_alerts: number;
  dispatched_count: number;
  open_count: number;
  ratech_count: number;
  spo_count: number;
  trainee_signups: number;
  voter_signups: number;
}

interface ServerAlert {
  pu_id: string;
  state?: string;
  lga?: string;
  ward?: string;
  channel: string;
  status: string;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function AdminConsolePage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [refreshing, setRefreshing] = useState(false);

  // Version A Identity state
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [codes, setCodes] = useState<ActivationCodeRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Version B Operations state
  const [pollingUnits, setPollingUnits] = useState<PollingUnit[]>([]);
  const [serverAlerts, setServerAlerts] = useState<ServerAlert[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary>({
    total_alerts: 0,
    dispatched_count: 0,
    open_count: 0,
    ratech_count: 0,
    spo_count: 0,
    trainee_signups: 0,
    voter_signups: 0,
  });
  const [ictOfficers, setIctOfficers] = useState<IctOfficer[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [manualCount, setManualCount] = useState<number>(0);
  const [directorySearch, setDirectorySearch] = useState('');

  // Inline Admin Login (Version B MongoDB auth + Forgot Password)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');

  // Invite form (Version A)
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('RATECH');
  const [invWard, setInvWard] = useState('Benue L1-W1');
  const [invPu, setInvPu] = useState('');
  const [lastInviteLink, setLastInviteLink] = useState('');

  // Activation code form (Version A)
  const [codePuId, setCodePuId] = useState('SIM-00002');
  const [codeWard, setCodeWard] = useState('Benue L1-W1');
  const [codeLabel, setCodeLabel] = useState('');
  const [codeEmail, setCodeEmail] = useState('');
  const [lastPlainCode, setLastPlainCode] = useState('');
  const [copiedText, setCopiedText] = useState('');

  // ICT Officers form (Version B)
  const [offEmail, setOffEmail] = useState('');
  const [offUsername, setOffUsername] = useState('');
  const [offPassword, setOffPassword] = useState('');
  const [offRole, setOffRole] = useState<'STATE_ICT' | 'LGA_ICT'>('STATE_ICT');
  const [offState, setOffState] = useState('');
  const [offLga, setOffLga] = useState('');

  // File upload states (Version B)
  const [uploadingManual, setUploadingManual] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [invList, userList, codeList] = await Promise.all([
        listInvites().catch(() => []),
        listUsers().catch(() => []),
        listActivationCodes().catch(() => []),
      ]);
      setInvites(invList);
      setUsers(userList);
      setCodes(codeList);

      await Promise.all([
        fetch('/v1/polling-units')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && Array.isArray(d.units)) setPollingUnits(d.units);
          })
          .catch(() => {}),
        fetch('/v1/alerts')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && Array.isArray(d.alerts)) setServerAlerts(d.alerts);
          })
          .catch(() => {}),
        fetch('/v1/admin/analytics')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.summary) setAnalytics(d.summary);
          })
          .catch(() => {}),
        fetch('/v1/admin/users')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && Array.isArray(d.users)) setIctOfficers(d.users);
          })
          .catch(() => {}),
        fetch('/v1/admin/audit-logs')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && Array.isArray(d.logs)) setAuditLogs(d.logs);
          })
          .catch(() => {}),
        fetch('/v1/manual')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && typeof d.count === 'number') setManualCount(d.count);
          })
          .catch(() => {}),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const stored = getStoredSession();
    setSession(stored);
    setReady(true);
    if (stored?.role === 'ADMIN') {
      refreshAll();
    }
  }, [refreshAll]);

  const statesList = useMemo(
    () => Array.from(new Set(pollingUnits.map((u) => u.state))).sort(),
    [pollingUnits]
  );

  const lgasForOffState = useMemo(
    () =>
      Array.from(
        new Set(pollingUnits.filter((u) => !offState || u.state === offState).map((u) => u.lga))
      ).sort(),
    [pollingUnits, offState]
  );

  const stateBreakdown = useMemo(() => {
    const map: Record<
      string,
      { name: string; totalPus: number; noNetworkPus: number; alerts: number; responded: number }
    > = {};

    for (const u of pollingUnits) {
      const key = u.state || 'Unknown';
      if (!map[key]) {
        map[key] = { name: key, totalPus: 0, noNetworkPus: 0, alerts: 0, responded: 0 };
      }
      map[key].totalPus += 1;
      if (u.network_coverage === 'none' || u.network_coverage === '2G') {
        map[key].noNetworkPus += 1;
      }
    }

    for (const a of serverAlerts) {
      const key = a.state || 'Unknown';
      if (!map[key]) {
        map[key] = { name: key, totalPus: 0, noNetworkPus: 0, alerts: 0, responded: 0 };
      }
      map[key].alerts += 1;
      if (String(a.status).toUpperCase() === 'DISPATCHED') {
        map[key].responded += 1;
      }
    }

    return Object.values(map).sort((a, b) => b.totalPus - a.totalPus);
  }, [pollingUnits, serverAlerts]);

  const filteredBreakdown = useMemo(
    () =>
      stateBreakdown.filter(
        (s) => !directorySearch.trim() || s.name.toLowerCase().includes(directorySearch.toLowerCase())
      ),
    [stateBreakdown, directorySearch]
  );

  async function handleMongoAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setForgotMsg('');
    setLoginBusy(true);
    try {
      const res = await fetch('/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(extractErrorMessage(data?.error, 'Invalid admin credentials.'));
        return;
      }
      const allowedRoles = ['SUPER_ADMIN', 'STATE_ICT', 'LGA_ICT', 'ADMIN'];
      if (!allowedRoles.includes(String(data.user?.role || '').toUpperCase())) {
        setLoginError('This account does not have admin privileges.');
        return;
      }
      const nextSession = demoQuickLogin('ADMIN');
      if (nextSession.user) {
        nextSession.user.email = data.user.email;
        nextSession.user.fullName = data.user.username || data.user.name || 'National Admin';
      }
      setSession({ ...nextSession });
      refreshAll();
    } catch {
      setLoginError('Network error signing in.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleAdminForgotPassword() {
    if (!loginEmail.trim()) {
      setLoginError('Enter your admin email first to send a password reset link.');
      return;
    }
    setLoginError('');
    setForgotMsg('');
    try {
      const res = await fetch('/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(extractErrorMessage(data?.error, 'Could not request password reset.'));
      } else {
        setForgotMsg(data.reset_url ? `Reset link: ${data.reset_url}` : data.message || 'Reset email sent.');
      }
    } catch {
      setLoginError('Network error requesting reset.');
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLastInviteLink('');
    try {
      const res = await createInvite({
        email: invEmail,
        fullName: invName || undefined,
        role: invRole,
        wardCode: invWard || undefined,
        assignedPuId: invPu || undefined,
      });
      setNotice(`Invitation issued for ${res.invitation.email} (${res.emailProvider}).`);
      if (res.inviteLink) setLastInviteLink(res.inviteLink);
      setInvEmail('');
      setInvName('');
      setInvPu('');
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invitation.');
    }
  }

  async function handleCreateCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLastPlainCode('');
    try {
      const res = await createActivationCode({
        puId: codePuId,
        wardCode: codeWard,
        agentLabel: codeLabel || undefined,
        recipientEmail: codeEmail || undefined,
      });
      setLastPlainCode(res.activationCode);
      setNotice(`One-time Election Day code created for ${res.record.puId}. Copy it now. It is shown only once.`);
      setCodeLabel('');
      setCodeEmail('');
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate activation code.');
    }
  }

  async function handleCreateIctOfficer(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await fetch('/v1/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorRole: 'SUPER_ADMIN',
          email: offEmail.trim(),
          username: offUsername.trim(),
          password: offPassword,
          role: offRole,
          assigned_state: offState || null,
          assigned_lga: offRole === 'LGA_ICT' ? offLga || null : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(extractErrorMessage(data?.error, 'Failed to create ICT officer.'));
        return;
      }
      setNotice(`Created ${offRole} account for ${data.user.email}.`);
      setOffEmail('');
      setOffUsername('');
      setOffPassword('');
      await refreshAll();
    } catch {
      setError('Network error creating ICT officer.');
    }
  }

  async function handleManualUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    setUploadingManual(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('actorRole', 'SUPER_ADMIN');
      const res = await fetch('/v1/manual', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        setError(extractErrorMessage(data?.error, 'Manual upload failed.'));
      } else {
        setNotice(`Uploaded "${file.name}" — ${data.count || data.imported || 0} guideline sections synced to field & ward apps.`);
        await refreshAll();
      }
    } catch {
      setError('Network error uploading INEC guidelines.');
    } finally {
      setUploadingManual(false);
      e.target.value = '';
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    setUploadingCsv(true);
    try {
      const csvText = await file.text();
      const res = await fetch('/v1/polling-units', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText, actorRole: 'SUPER_ADMIN' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(extractErrorMessage(data?.error, 'Polling units CSV upload failed.'));
      } else {
        setNotice(`Ingested "${file.name}" — ${data.imported || 0} polling units updated.`);
        await refreshAll();
      }
    } catch {
      setError('Network error uploading CSV.');
    } finally {
      setUploadingCsv(false);
      e.target.value = '';
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(''), 2000);
  }

  function handleLogout() {
    clearStoredSession();
    setSession(null);
  }

  function handleDemoAdmin() {
    const s = demoQuickLogin('ADMIN');
    setSession(s);
    refreshAll();
  }

  if (!ready) {
    return (
      <main className="authpage console">
        <p className="mute">Loading admin console…</p>
      </main>
    );
  }

  if (!session || session.role !== 'ADMIN') {
    return (
      <main className="authpage console">
        <div className="authcard">
          <div className="head">
            <Brand />
            <span className="status-chip">Admins only</span>
          </div>
          <div className="body">
            <div>
              <h1>Admin sign-in required</h1>
              <p className="lede">
                Sign in with your National / State / LGA ICT admin credentials, or use demo mode.
              </p>
            </div>

            <form onSubmit={handleMongoAdminLogin} className="form-grid">
              <div>
                <label htmlFor="adm-email" className="field-label">
                  Admin email
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@pupulse.demo"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="adm-pass" className="field-label">
                  Password
                </label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Admin2027!"
                  className="input"
                />
              </div>
              {loginError && <div className="callout callout-err">{loginError}</div>}
              {forgotMsg && (
                <div className="callout callout-info" style={{ wordBreak: 'break-all', fontSize: 13 }}>
                  {forgotMsg}
                </div>
              )}
              <button type="submit" disabled={loginBusy} className="btn btn-block btn-green">
                {loginBusy ? 'Signing in…' : 'Sign in as admin'}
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
                  onClick={handleAdminForgotPassword}
                >
                  Forgot password?
                </button>
              </div>
            </form>

            <div style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
              <button type="button" onClick={handleDemoAdmin} className="btn btn-block btn-outline">
                1-click Demo Admin
              </button>
              <Link href="/login" className="btn btn-block btn-quiet">
                Sign in via Training portal (/login)
              </Link>
            </div>
          </div>
          <div className="foot">
            <Link href="/reset-password" className="link">
              Reset password
            </Link>
            <Link href="/" className="link">
              All workspaces
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const totalPus = pollingUnits.length;
  const noNetPus = pollingUnits.filter(
    (u) => u.network_coverage === 'none' || u.network_coverage === '2G'
  ).length;
  const noNetPct = totalPus > 0 ? Math.round((noNetPus / totalPus) * 100) : 0;
  const responseRate =
    analytics.total_alerts > 0
      ? Math.round((analytics.dispatched_count / analytics.total_alerts) * 100)
      : 100;

  const manualHistory = auditLogs.filter((l) => l.action === 'MANUAL_UPDATED');
  const csvHistory = auditLogs.filter((l) => l.action === 'CSV_UPLOAD_PUS');

  const OPS_TABS: Array<{ id: AdminTab; label: string; count: number }> = [
    { id: 'overview', label: 'Overview', count: totalPus },
    { id: 'breakdown', label: 'Directory', count: stateBreakdown.length },
    { id: 'manual', label: 'INEC guidelines', count: manualCount },
    { id: 'data', label: 'Polling units CSV', count: totalPus },
    { id: 'audit', label: 'Activity log', count: auditLogs.length },
  ];

  const ID_TABS: Array<{ id: AdminTab; label: string; count: number }> = [
    { id: 'invites', label: 'Invitations', count: invites.length },
    { id: 'users', label: 'Users and roles', count: users.length },
    { id: 'codes', label: 'Activation codes', count: codes.length },
    { id: 'officers', label: 'ICT officers', count: ictOfficers.length },
  ];

  const ALL_TABS = [...OPS_TABS, ...ID_TABS];

  return (
    <main className="console">
      <div className="shell">
        <aside className="side" aria-label="Admin navigation">
          <Brand />
          <div className="nav-h">Operations</div>
          <ul className="nav nav-main">
            {OPS_TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={activeTab === t.id ? 'on' : ''}
                  aria-current={activeTab === t.id ? 'page' : undefined}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.label} <b>{t.count}</b>
                </button>
              </li>
            ))}
          </ul>
          <div className="nav-h">Identity &amp; Access</div>
          <ul className="nav nav-main">
            {ID_TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={activeTab === t.id ? 'on' : ''}
                  aria-current={activeTab === t.id ? 'page' : undefined}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.label} <b>{t.count}</b>
                </button>
              </li>
            ))}
          </ul>
          <div className="nav-h">Elsewhere</div>
          <ul className="nav nav-extra">
            <li>
              <Link href="/dashboard">Ward desk</Link>
            </li>
            <li>
              <Link href="/field">Field app</Link>
            </li>
            <li>
              <Link href="/election-day">Election day portal</Link>
            </li>
          </ul>
        </aside>

        <div className="main">
          <div className="topbar">
            <div className="crumb">
              <span>Admin / </span>
              {ALL_TABS.find((t) => t.id === activeTab)?.label}
            </div>
            <div className="meta">
              <span>
                <i className={`dot ${isDemoMode() ? 'dot-warn' : ''}`} />
                {isDemoMode() ? 'Demo mode' : 'Live MongoDB'}
              </span>
              <button
                type="button"
                onClick={refreshAll}
                disabled={refreshing}
                className="btn btn-outline btn-sm"
              >
                <RefreshCw size={14} aria-hidden="true" /> {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
              <span>
                Signed in as <b>{session.user?.email || 'Admin'}</b>
              </span>
              <button type="button" onClick={handleLogout} className="btn btn-quiet btn-sm">
                <LogOut size={16} aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>

          <div className="kpis">
            <div className="kpi kpi-lead">
              <div className="l">Total polling units</div>
              <div className="v">{totalPus.toLocaleString()}</div>
              <div className="d">
                {totalPus - noNetPus} 3G/4G · {noNetPus} offline/2G
              </div>
            </div>
            <div className="kpi">
              <div className="l">Field alerts</div>
              <div className="v">{analytics.total_alerts}</div>
              <div className="d">
                {analytics.ratech_count} RATECH · {analytics.spo_count} SPO
              </div>
            </div>
            <div className={`kpi ${analytics.open_count > 0 ? 'kpi-warn' : ''}`}>
              <div className="l">Response rate</div>
              <div className="v">{responseRate}%</div>
              <div className="d">
                {analytics.dispatched_count} of {analytics.total_alerts} resolved
              </div>
            </div>
            <div className="kpi">
              <div className="l">No-network / 2G units</div>
              <div className="v">{noNetPct}%</div>
              <div className="d">{noNetPus} units rely on 2G SMS</div>
            </div>
          </div>

          {error && (
            <div className="callout callout-err" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="callout callout-ok" role="status" style={{ display: 'grid', gap: 10 }}>
              <div>{notice}</div>
              {lastInviteLink && (
                <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                  <code className="packet" style={{ flex: 1 }}>
                    {lastInviteLink}
                  </code>
                  <button type="button" onClick={() => handleCopy(lastInviteLink)} className="btn btn-outline btn-sm">
                    {copiedText === lastInviteLink ? <Check size={16} /> : <Copy size={16} />}
                    Copy link
                  </button>
                </div>
              )}
              {lastPlainCode && (
                <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                  <span className="packet" style={{ flex: 1, fontSize: 20, fontWeight: 600, letterSpacing: '0.08em' }}>
                    {lastPlainCode}
                  </span>
                  <button type="button" onClick={() => handleCopy(lastPlainCode)} className="btn btn-sm">
                    {copiedText === lastPlainCode ? <Check size={16} /> : <Copy size={16} />}
                    Copy code
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 1. OVERVIEW TAB (Version B) */}
          {activeTab === 'overview' && (
            <div className="split">
              <section className="panel">
                <div className="panel-head">
                  <h2>Field support breakdown</h2>
                  <span className="sub">Top states by polling unit coverage</span>
                </div>
                {stateBreakdown.length === 0 ? (
                  <p className="empty">No polling units loaded yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>State</th>
                          <th className="n">PUs</th>
                          <th className="n">No-Net / 2G</th>
                          <th className="n">Alerts</th>
                          <th className="n">Responded</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stateBreakdown.slice(0, 6).map((row) => (
                          <tr key={row.name}>
                            <td style={{ fontWeight: 600 }}>{row.name}</td>
                            <td className="n">{row.totalPus}</td>
                            <td className="n">{row.noNetworkPus}</td>
                            <td className="n">{row.alerts}</td>
                            <td className="n">{row.responded}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="panel-body" style={{ borderTop: '1px solid var(--rule)' }}>
                  <div className="form-row">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setActiveTab('breakdown')}>
                      Open full directory
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setActiveTab('manual')}>
                      Upload INEC guidelines
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setActiveTab('data')}>
                      Upload PU CSV
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setActiveTab('codes')}>
                      Issue activation code
                    </button>
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <h2>Readiness &amp; public portal reach</h2>
                  <span className="sub">Anonymized counts · zero voter PII</span>
                </div>
                <div className="panel-body">
                  <dl className="kv">
                    <dt>INEC manual synced</dt>
                    <dd>{manualCount} live guideline topics</dd>
                    <dt>Voter guide signups</dt>
                    <dd>{analytics.voter_signups.toLocaleString()}</dd>
                    <dt>Ad-hoc trainee signups</dt>
                    <dd>{analytics.trainee_signups.toLocaleString()}</dd>
                    <dt>Active officials</dt>
                    <dd>
                      {users.filter((u) => u.status === 'ACTIVE').length} accounts · {ictOfficers.length} ICT officers
                    </dd>
                    <dt>Activation codes</dt>
                    <dd>
                      {codes.filter((c) => c.status === 'ACTIVE').length} unused of {codes.length} issued
                    </dd>
                    <dt>Pending invitations</dt>
                    <dd>{invites.filter((i) => i.status === 'PENDING').length}</dd>
                  </dl>
                </div>
              </section>
            </div>
          )}

          {/* 2. DIRECTORY TAB (Version B) */}
          {activeTab === 'breakdown' && (
            <section className="panel">
              <div className="panel-head">
                <h2>State &amp; jurisdiction directory</h2>
                <span className="sub">{filteredBreakdown.length} jurisdictions</span>
              </div>
              <div className="panel-body">
                <input
                  type="search"
                  className="input"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Filter by state name…"
                />
                {filteredBreakdown.length === 0 ? (
                  <p className="empty">No jurisdictions match that search.</p>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: 12,
                    }}
                  >
                    {filteredBreakdown.map((item) => (
                      <div
                        key={item.name}
                        style={{
                          border: '1px solid var(--rule)',
                          borderRadius: 6,
                          padding: 14,
                          display: 'grid',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{item.name}</div>
                        <div className="mute" style={{ fontSize: 13 }}>
                          {item.totalPus} PUs · {item.noNetworkPus} offline/2G
                        </div>
                        <div style={{ fontSize: 13 }}>
                          Alerts: <b>{item.alerts}</b> · Responded: <b>{item.responded}</b>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 3. INEC GUIDELINES UPLOAD TAB (Version B) */}
          {activeTab === 'manual' && (
            <div className="formsplit">
              <section className="panel">
                <div className="panel-head">
                  <h2>Upload INEC guidelines</h2>
                  <span className="sub">.pdf, .txt, .md, or .json</span>
                </div>
                <div className="panel-body">
                  <p className="mute" style={{ fontSize: 14, marginTop: 0 }}>
                    Uploaded documents are chunked and synced to the Field App, Election Day Portal,
                    Voter Guide AI Chat, and Ward Desk manual.
                  </p>
                  <label className="btn btn-green" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Upload size={16} aria-hidden="true" />
                    {uploadingManual ? 'Uploading & indexing…' : 'Choose guideline file'}
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,.json"
                      onChange={handleManualUpload}
                      disabled={uploadingManual}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <div className="mute" style={{ fontSize: 13 }}>
                    Currently live: <b>{manualCount}</b> manual sections.
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <h2>Uploaded guideline history</h2>
                  <span className="sub">{manualHistory.length} uploads</span>
                </div>
                {manualHistory.length === 0 ? (
                  <p className="empty">Built-in INEC 2026 quick-reference manual is active. No custom uploads yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>File / Target</th>
                          <th>Details</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {manualHistory.map((h, i) => (
                          <tr key={h.id || h._id || i}>
                            <td style={{ fontWeight: 600 }}>
                              <FileText size={14} style={{ display: 'inline', verticalAlign: -2 }} /> {h.target}
                            </td>
                            <td className="mute">{h.details}</td>
                            <td className="num nowrap">{formatDateTime(h.created_at || h.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 4. POLLING UNITS CSV UPLOAD TAB (Version B) */}
          {activeTab === 'data' && (
            <div className="formsplit">
              <section className="panel">
                <div className="panel-head">
                  <h2>Upload Polling Units CSV</h2>
                  <span className="sub">Replaces / updates active PU register</span>
                </div>
                <div className="panel-body">
                  <p className="mute" style={{ fontSize: 14, marginTop: 0 }}>
                    Active register: <b>{totalPus.toLocaleString()}</b> polling units across{' '}
                    <b>{statesList.length}</b> states.
                  </p>
                  <label className="btn btn-green" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Upload size={16} aria-hidden="true" />
                    {uploadingCsv ? 'Ingesting CSV…' : 'Choose .csv file'}
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvUpload}
                      disabled={uploadingCsv}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <h2>Dataset upload history</h2>
                  <span className="sub">{csvHistory.length} imports</span>
                </div>
                {csvHistory.length === 0 ? (
                  <p className="empty">Running on seeded synthetic polling unit dataset. No custom CSV uploads yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Actor</th>
                          <th>Details</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {csvHistory.map((h, i) => (
                          <tr key={h.id || h._id || i}>
                            <td style={{ fontWeight: 600 }}>{h.actor_role}</td>
                            <td className="mute">{h.details}</td>
                            <td className="num nowrap">{formatDateTime(h.created_at || h.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 5. ACTIVITY LOG TAB (Version B) */}
          {activeTab === 'audit' && (
            <section className="panel">
              <div className="panel-head">
                <h2>Operational activity log</h2>
                <span className="sub">High-signal audit events ({auditLogs.length})</span>
              </div>
              {auditLogs.length === 0 ? (
                <p className="empty">No operational audit events recorded yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="dtable stack">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Role</th>
                        <th>Event</th>
                        <th>Target</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log, i) => (
                        <tr key={log.id || log._id || i}>
                          <td className="num nowrap">{formatDateTime(log.created_at || log.createdAt)}</td>
                          <td>
                            <span className="tag">{log.actor_role}</span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{log.action.replace(/_/g, ' ')}</td>
                          <td className="mono">{log.target}</td>
                          <td className="mute full">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 6. INVITATIONS TAB (Version A) */}
          {activeTab === 'invites' && (
            <div className="formsplit">
              <form onSubmit={handleCreateInvite} className="panel">
                <div className="panel-head">
                  <h2>Invite an official</h2>
                  <span className="sub">Sent by email through Brevo</span>
                </div>
                <div className="panel-body">
                  <div>
                    <label htmlFor="inv-email" className="field-label">
                      Email
                    </label>
                    <input
                      id="inv-email"
                      type="email"
                      required
                      value={invEmail}
                      onChange={(e) => setInvEmail(e.target.value)}
                      placeholder="official@inec.demo"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-name" className="field-label">
                      Full name
                    </label>
                    <input
                      id="inv-name"
                      type="text"
                      value={invName}
                      onChange={(e) => setInvName(e.target.value)}
                      placeholder="e.g. Musa Ibrahim"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-role" className="field-label">
                      Role
                    </label>
                    <select
                      id="inv-role"
                      value={invRole}
                      onChange={(e) => setInvRole(e.target.value as UserRole)}
                      className="select"
                    >
                      <option value="RATECH">RATECH</option>
                      <option value="SUPERVISOR">Supervisor (SPO)</option>
                      <option value="POLLING_AGENT">Polling officer (PO / APO)</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>
                  <div className="form-row">
                    <div>
                      <label htmlFor="inv-ward" className="field-label">
                        Ward code
                      </label>
                      <input
                        id="inv-ward"
                        type="text"
                        value={invWard}
                        onChange={(e) => setInvWard(e.target.value)}
                        placeholder="Benue L1-W1"
                        className="input"
                      />
                    </div>
                    <div>
                      <label htmlFor="inv-pu" className="field-label">
                        Polling unit
                      </label>
                      <input
                        id="inv-pu"
                        type="text"
                        value={invPu}
                        onChange={(e) => setInvPu(e.target.value)}
                        placeholder="SIM-00002"
                        className="input"
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-green">
                    Send invitation
                  </button>
                </div>
              </form>

              <section className="panel">
                <div className="panel-head">
                  <h2>Recent invitations</h2>
                  <span className="sub">{invites.length} sent</span>
                </div>
                {invites.length === 0 ? (
                  <p className="empty">No invitations sent yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Email</th>
                          <th>Role</th>
                          <th>Ward</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {invites.map((inv) => (
                          <tr key={inv.id}>
                            <td className="full" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                              {inv.email}
                            </td>
                            <td>
                              <span className="tag">{inv.role.replace('_', ' ')}</span>
                            </td>
                            <td className="mute">{inv.wardCode || '—'}</td>
                            <td>
                              <span className={inv.status === 'PENDING' ? 'warn-text' : 'ok-text'}>
                                {inv.status.charAt(0) + inv.status.slice(1).toLowerCase()}
                              </span>
                            </td>
                            <td className="n">
                              {inv.status === 'PENDING' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await revokeInvite(inv.id);
                                    await refreshAll();
                                  }}
                                  className="btn btn-danger btn-sm"
                                >
                                  Revoke
                                </button>
                              )}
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

          {/* 7. USERS & ROLES TAB (Version A) */}
          {activeTab === 'users' && (
            <section className="panel">
              <div className="panel-head">
                <h2>Users and roles</h2>
                <span className="sub">Role changes apply on next sign-in</span>
              </div>
              {users.length === 0 ? (
                <p className="empty">No users yet. Send an invitation first.</p>
              ) : (
                <div className="table-wrap">
                  <table className="dtable stack">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Role</th>
                        <th>Ward / unit</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="full">
                            <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                            <div className="mute" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>
                              {u.email}
                            </div>
                          </td>
                          <td>
                            <label htmlFor={`role-${u.id}`} className="sr-only">
                              Role for {u.fullName}
                            </label>
                            <select
                              id={`role-${u.id}`}
                              value={u.role}
                              onChange={async (e) => {
                                await updateUserRole(u.id, e.target.value as UserRole, u.wardCode);
                                await refreshAll();
                              }}
                              className="select"
                              style={{ minHeight: 36, padding: '4px 8px', fontSize: 14 }}
                            >
                              <option value="ADMIN">Admin</option>
                              <option value="SUPERVISOR">Supervisor</option>
                              <option value="RATECH">RATECH</option>
                              <option value="POLLING_AGENT">Polling officer</option>
                            </select>
                          </td>
                          <td className="mute">
                            {u.wardCode || '—'} {u.assignedPuId ? `/ ${u.assignedPuId}` : ''}
                          </td>
                          <td>
                            <span className={u.status === 'ACTIVE' ? 'sev sev-ok' : 'sev sev-critical'}>
                              {u.status === 'ACTIVE' ? 'Active' : 'Suspended'}
                            </span>
                          </td>
                          <td className="n">
                            <button
                              type="button"
                              onClick={async () => {
                                await updateUserStatus(u.id, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE');
                                await refreshAll();
                              }}
                              className={`btn btn-sm ${u.status === 'ACTIVE' ? 'btn-danger' : 'btn-outline'}`}
                            >
                              {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 8. ACTIVATION CODES TAB (Version A) */}
          {activeTab === 'codes' && (
            <div className="formsplit">
              <form onSubmit={handleCreateCode} className="panel">
                <div className="panel-head">
                  <h2>Issue an activation code</h2>
                  <span className="sub">Single use, locks one phone to one unit</span>
                </div>
                <div className="panel-body">
                  <div>
                    <label htmlFor="code-pu" className="field-label">
                      Polling unit
                    </label>
                    <input
                      id="code-pu"
                      type="text"
                      required
                      value={codePuId}
                      onChange={(e) => setCodePuId(e.target.value)}
                      placeholder="SIM-00002"
                      className="input input-code"
                    />
                  </div>
                  <div>
                    <label htmlFor="code-ward" className="field-label">
                      Ward code
                    </label>
                    <input
                      id="code-ward"
                      type="text"
                      required
                      value={codeWard}
                      onChange={(e) => setCodeWard(e.target.value)}
                      placeholder="Benue L1-W1"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="code-label" className="field-label">
                      Officer label
                    </label>
                    <input
                      id="code-label"
                      type="text"
                      value={codeLabel}
                      onChange={(e) => setCodeLabel(e.target.value)}
                      placeholder="e.g. PO Chinedu"
                      className="input"
                    />
                    <p className="field-hint">Optional.</p>
                  </div>
                  <div>
                    <label htmlFor="code-email" className="field-label">
                      Email the code to
                    </label>
                    <input
                      id="code-email"
                      type="email"
                      value={codeEmail}
                      onChange={(e) => setCodeEmail(e.target.value)}
                      placeholder="agent@inec.demo"
                      className="input"
                    />
                    <p className="field-hint">Optional. Sent through Brevo.</p>
                  </div>
                  <button type="submit" className="btn btn-green">
                    Generate code
                  </button>
                </div>
              </form>

              <section className="panel">
                <div className="panel-head">
                  <h2>Issued codes</h2>
                  <span className="sub">Only the last characters are stored</span>
                </div>
                {codes.length === 0 ? (
                  <p className="empty">No codes issued yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Unit</th>
                          <th>Ward</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {codes.map((c) => (
                          <tr key={c.id}>
                            <td className="mono nowrap">{c.codeHint}</td>
                            <td className="num" style={{ fontWeight: 600 }}>
                              {c.puId}
                            </td>
                            <td className="mute full">
                              {c.wardCode}
                              {c.agentLabel ? ` · ${c.agentLabel}` : ''}
                            </td>
                            <td>
                              <span className={c.status === 'ACTIVE' ? 'sev sev-ok' : 'sev'}>
                                {c.status.charAt(0) + c.status.slice(1).toLowerCase()}
                              </span>
                            </td>
                            <td className="n">
                              {c.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await revokeActivationCode(c.id);
                                    await refreshAll();
                                  }}
                                  className="btn btn-danger btn-sm"
                                >
                                  Revoke
                                </button>
                              )}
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

          {/* 9. ICT OFFICERS TAB (Version B) */}
          {activeTab === 'officers' && (
            <div className="formsplit">
              <form onSubmit={handleCreateIctOfficer} className="panel">
                <div className="panel-head">
                  <h2>Create State / LGA ICT officer</h2>
                  <span className="sub">Hierarchical MongoDB admin accounts</span>
                </div>
                <div className="panel-body">
                  <div>
                    <label htmlFor="off-role" className="field-label">
                      Role
                    </label>
                    <select
                      id="off-role"
                      className="select"
                      value={offRole}
                      onChange={(e) => setOffRole(e.target.value as 'STATE_ICT' | 'LGA_ICT')}
                    >
                      <option value="STATE_ICT">State ICT Officer</option>
                      <option value="LGA_ICT">LGA ICT Officer</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="off-user" className="field-label">
                      Full name / Username
                    </label>
                    <input
                      id="off-user"
                      type="text"
                      required
                      className="input"
                      value={offUsername}
                      onChange={(e) => setOffUsername(e.target.value)}
                      placeholder="e.g. Benue State ICT Lead"
                    />
                  </div>
                  <div>
                    <label htmlFor="off-email" className="field-label">
                      Email
                    </label>
                    <input
                      id="off-email"
                      type="email"
                      required
                      className="input"
                      value={offEmail}
                      onChange={(e) => setOffEmail(e.target.value)}
                      placeholder="benue.ict@pupulse.demo"
                    />
                  </div>
                  <div>
                    <label htmlFor="off-pass" className="field-label">
                      Temporary password (6+ chars)
                    </label>
                    <input
                      id="off-pass"
                      type="password"
                      required
                      minLength={6}
                      className="input"
                      value={offPassword}
                      onChange={(e) => setOffPassword(e.target.value)}
                    />
                  </div>
                  <div className="form-row">
                    <div>
                      <label htmlFor="off-state" className="field-label">
                        Assigned State
                      </label>
                      <select
                        id="off-state"
                        className="select"
                        value={offState}
                        onChange={(e) => {
                          setOffState(e.target.value);
                          setOffLga('');
                        }}
                      >
                        <option value="">All States</option>
                        {statesList.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    {offRole === 'LGA_ICT' && (
                      <div>
                        <label htmlFor="off-lga" className="field-label">
                          Assigned LGA
                        </label>
                        <select
                          id="off-lga"
                          className="select"
                          value={offLga}
                          onChange={(e) => setOffLga(e.target.value)}
                        >
                          <option value="">All LGAs</option>
                          {lgasForOffState.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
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
                  <h2>Hierarchical ICT officers</h2>
                  <span className="sub">{ictOfficers.length} accounts</span>
                </div>
                {ictOfficers.length === 0 ? (
                  <p className="empty">No ICT officers loaded from MongoDB yet.</p>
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
                        {ictOfficers.map((o) => (
                          <tr key={o.id}>
                            <td className="full">
                              <div style={{ fontWeight: 600 }}>{o.username}</div>
                              <div className="mute" style={{ fontSize: 13 }}>
                                {o.email}
                              </div>
                            </td>
                            <td>
                              <span className="tag">{o.role}</span>
                            </td>
                            <td className="mute">
                              {o.assigned_state || 'National'}
                              {o.assigned_lga ? ` / ${o.assigned_lga}` : ''}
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
        </div>
      </div>
    </main>
  );
}
