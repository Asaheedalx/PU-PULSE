'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, LogOut } from 'lucide-react';
import { Brand } from '@/components/Logo';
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

export default function AdminConsolePage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<'invites' | 'users' | 'codes'>('invites');

  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [codes, setCodes] = useState<ActivationCodeRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('RATECH');
  const [invWard, setInvWard] = useState('Benue L1-W1');
  const [invPu, setInvPu] = useState('');
  const [lastInviteLink, setLastInviteLink] = useState('');

  // Activation code form
  const [codePuId, setCodePuId] = useState('SIM-00002');
  const [codeWard, setCodeWard] = useState('Benue L1-W1');
  const [codeLabel, setCodeLabel] = useState('');
  const [codeEmail, setCodeEmail] = useState('');
  const [lastPlainCode, setLastPlainCode] = useState('');
  const [copiedText, setCopiedText] = useState('');

  async function refreshAll() {
    try {
      const [invList, userList, codeList] = await Promise.all([
        listInvites(),
        listUsers(),
        listActivationCodes(),
      ]);
      setInvites(invList);
      setUsers(userList);
      setCodes(codeList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    }
  }

  useEffect(() => {
    const stored = getStoredSession();
    setSession(stored);
    setReady(true);
    if (stored?.role === 'ADMIN') {
      refreshAll();
    }
  }, []);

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
                Only the ADMIN role can invite officials, change roles and issue polling unit
                activation codes.
              </p>
            </div>
            <Link href="/login" className="btn btn-block btn-green">
              Sign in as admin
            </Link>
            {isDemoMode() && (
              <button type="button" onClick={handleDemoAdmin} className="btn btn-block btn-outline">
                Use demo admin
              </button>
            )}
          </div>
          <div className="foot">
            <Link href="/" className="link">
              All workspaces
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const TABS = [
    { id: 'invites' as const, label: 'Invitations', count: invites.length },
    { id: 'users' as const, label: 'Users and roles', count: users.length },
    { id: 'codes' as const, label: 'Activation codes', count: codes.length },
  ];
  const activeUsers = users.filter((u) => u.status === 'ACTIVE').length;
  const liveCodes = codes.filter((c) => c.status === 'ACTIVE').length;
  const pendingInvites = invites.filter((i) => i.status === 'PENDING').length;

  return (
    <main className="console">
      <div className="shell">
        <aside className="side" aria-label="Admin navigation">
          <Brand />
          <div className="nav-h">Admin</div>
          <ul className="nav nav-main">
            {TABS.map((t) => (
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
          </ul>
        </aside>

        <div className="main">
          <div className="topbar">
            <div className="crumb">
              <span>Admin / </span>
              {TABS.find((t) => t.id === activeTab)?.label}
            </div>
            <div className="meta">
              <span>
                <i className={`dot ${isDemoMode() ? 'dot-warn' : ''}`} />
                {isDemoMode() ? 'Demo mode' : 'Live MongoDB'}
              </span>
              <span>
                Signed in as <b>{session.user?.email || 'Admin'}</b>
              </span>
              <button type="button" onClick={handleLogout} className="btn btn-quiet btn-sm">
                <LogOut size={16} aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>

          <div className="kpis kpis-3">
            <div className="kpi kpi-lead">
              <div className="l">Active officials</div>
              <div className="v">{activeUsers}</div>
              <div className="d">of {users.length} accounts</div>
            </div>
            <div className={`kpi ${pendingInvites > 0 ? 'kpi-warn' : ''}`}>
              <div className="l">Pending invitations</div>
              <div className="v">{pendingInvites}</div>
              <div className="d">not yet accepted</div>
            </div>
            <div className="kpi">
              <div className="l">Unused activation codes</div>
              <div className="v">{liveCodes}</div>
              <div className="d">of {codes.length} issued</div>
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
        </div>
      </div>
    </main>
  );
}
