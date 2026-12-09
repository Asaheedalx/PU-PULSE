'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { Brand } from '@/components/pu-pulse-logo';
import { ConsoleThemeToggle, useConsoleTheme } from '@/components/console-theme-toggle';
import { GuideItem } from '@/lib/offline-guide';

interface WardSession {
  role: 'RATECH' | 'SPO';
  code: string;
  ward: string;
}

interface FieldAlert {
  id: string;
  pu_id: string;
  state?: string | null;
  lga?: string | null;
  ward?: string | null;
  channel: string;
  severity: string;
  issue_code: string;
  issue_title: string;
  explanation: string;
  pu_context?: {
    state?: string;
    lga?: string;
    ward?: string;
    settlement?: string;
    registered_voters?: number;
    network_coverage?: string;
    distance_to_lga_hq_km?: number;
  } | null;
  raw_sms: string;
  status: 'OPEN' | 'DISPATCHED';
  claimed_by?: string | null;
  claimed_at?: string | null;
  timestamp_utc: string;
}

interface PriorityUnit {
  pu_id: string;
  state: string;
  lga: string;
  ward: string;
  registered_voters: number;
  distance_to_lga_hq_km: number;
  network_coverage: string;
  risk_probability: number;
  risk_tier: 'HIGH' | 'MEDIUM' | 'LOW';
  top_drivers: string[];
}

interface PollingUnit {
  pu_id: string;
  state: string;
  lga: string;
  ward: string;
  registered_voters: number;
}

const WARD_SESSION_KEY = 'populse_ward_officer_v1';

const QUICK_SMS_REPLIES = [
  'Hold BVAS power button 10s to hard-reboot, then retry.',
  'Switch BVAS to Facial Accreditation mode under shade.',
  'Officer en route to your Polling Unit — ETA 20 mins.',
];

function formatTime(iso?: string | null) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  const datePart = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${datePart}, ${timePart}`;
}

function severityClass(severity: string): string {
  const value = severity.trim().toLowerCase();
  if (value === 'critical') return 'sev sev-critical';
  if (value === 'high') return 'sev sev-high';
  return 'sev';
}

function severityLabel(severity: string) {
  return severity.charAt(0).toUpperCase() + severity.slice(1).toLowerCase();
}

function AlertStatusText({ alert }: { alert: FieldAlert }) {
  if (alert.status !== 'DISPATCHED') {
    return (
      <span className="warn-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <AlertTriangle size={13} aria-hidden="true" /> Pending
      </span>
    );
  }
  const isSiteVisit = alert.claimed_by?.includes('Site Visit');
  return (
    <span className="ok-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <CheckCircle2 size={13} aria-hidden="true" />
      {isSiteVisit ? 'Resolved' : 'Responded'} {formatTime(alert.claimed_at)}
    </span>
  );
}

export default function WardSupportDesk() {
  const { theme, toggleTheme } = useConsoleTheme();
  const [session, setSession] = useState<WardSession | null>(null);
  const [wardCodeInput, setWardCodeInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<'alerts' | 'priority' | 'codes' | 'manual'>('alerts');
  const [refreshing, setRefreshing] = useState(false);

  const [spoFilter, setSpoFilter] = useState<'ALL' | 'SPO' | 'RATECH'>('ALL');
  const [alerts, setAlerts] = useState<FieldAlert[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [priorityUnits, setPriorityUnits] = useState<PriorityUnit[]>([]);
  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [manual, setManual] = useState<GuideItem[]>([]);
  const [manualSearch, setManualSearch] = useState('');

  const [replyText, setReplyText] = useState('');
  const [handlingId, setHandlingId] = useState<string | null>(null);

  const [selectedPuForCode, setSelectedPuForCode] = useState('');
  const [issuedCodeMsg, setIssuedCodeMsg] = useState('');

  const [showDemoSms, setShowDemoSms] = useState(false);
  const [smsInput, setSmsInput] = useState('');
  const [smsError, setSmsError] = useState('');
  const [savingSms, setSavingSms] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(WARD_SESSION_KEY);
    if (saved) {
      try {
        setSession(JSON.parse(saved));
      } catch {}
    }
  }, []);

  async function loadData() {
    setRefreshing(true);
    try {
      const [aRes, lRes, pRes, mRes] = await Promise.all([
        fetch('/v1/alerts').then((r) => r.json()).catch(() => ({ alerts: [] })),
        fetch('/v1/logistics/predict?limit=10').then((r) => r.json()).catch(() => ({})),
        fetch('/v1/polling-units').then((r) => r.json()).catch(() => ({ units: [] })),
        fetch('/v1/manual').then((r) => r.json()).catch(() => ({ items: [] })),
      ]);

      if (Array.isArray(aRes.alerts)) setAlerts(aRes.alerts);
      if (Array.isArray(lRes.predictions)) setPriorityUnits(lRes.predictions);
      if (Array.isArray(pRes.units)) setPus(pRes.units);
      if (Array.isArray(mRes.items)) setManual(mRes.items);
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!session) return;
    loadData();
    const timer = setInterval(() => {
      fetch('/v1/alerts')
        .then((r) => r.json())
        .then((aRes) => {
          if (Array.isArray(aRes.alerts)) setAlerts(aRes.alerts);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [session]);

  const visibleAlerts = useMemo(() => {
    if (!session) return [];
    if (session.role === 'RATECH') {
      return alerts.filter((a) => a.channel?.toUpperCase() === 'RATECH');
    }
    if (spoFilter === 'ALL') return alerts;
    return alerts.filter((a) => a.channel?.toUpperCase() === spoFilter);
  }, [alerts, session, spoFilter]);

  const selectedAlert = useMemo(
    () => visibleAlerts.find((a) => a.id === selectedId) || visibleAlerts[0] || null,
    [visibleAlerts, selectedId]
  );

  const pendingCount = useMemo(
    () => visibleAlerts.filter((a) => a.status === 'OPEN').length,
    [visibleAlerts]
  );
  const handledCount = visibleAlerts.length - pendingCount;
  const responseRate = visibleAlerts.length
    ? Math.round((handledCount / visibleAlerts.length) * 100)
    : 100;

  const wardPus = useMemo(() => {
    if (!session) return [];
    const exact = pus.filter((u) => u.ward.toLowerCase() === session.ward.toLowerCase());
    return exact.length > 0 ? exact : pus.slice(0, 30);
  }, [pus, session]);

  const filteredManual = useMemo(() => {
    const q = manualSearch.toLowerCase();
    return manual.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.self_fix_steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [manual, manualSearch]);

  const maxPriorityVoters = Math.max(1, ...priorityUnits.map((u) => u.registered_voters || 1));

  async function handleCodeLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    if (!wardCodeInput.trim()) {
      setLoginError('Enter your Ward Access Code issued by INEC ICT.');
      return;
    }
    try {
      const res = await fetch('/v1/field/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: wardCodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data?.error?.message || 'Invalid or revoked access code.');
        return;
      }
      const role = data.activation.role;
      if (role !== 'RATECH' && role !== 'SPO') {
        setLoginError('This code is for a Polling Unit Officer. Please use PU-Pulse Officer.');
        return;
      }
      const nextSession: WardSession = {
        role,
        code: data.activation.code,
        ward: data.activation.scope_id,
      };
      setSession(nextSession);
      localStorage.setItem(WARD_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      setLoginError('Unable to verify code. Try the Demo Sign-In buttons below.');
    }
  }

  function handleDemoSignIn(role: 'RATECH' | 'SPO') {
    const nextSession: WardSession = {
      role,
      code: role === 'RATECH' ? 'RAT-BENUE-2027' : 'SPO-BENUE-2027',
      ward: 'Benue L1-W1',
    };
    setSession(nextSession);
    localStorage.setItem(WARD_SESSION_KEY, JSON.stringify(nextSession));
    setActiveTab('alerts');
  }

  function handleSignOut() {
    setSession(null);
    localStorage.removeItem(WARD_SESSION_KEY);
  }

  function handleSelectAlert(id: string) {
    setSelectedId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        document
          .getElementById('ward-alert-detail')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  /* ---------------- WARD OFFICER SIGN-IN SCREEN ---------------- */
  if (!session) {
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
                <Lock size={13} aria-hidden="true" /> PU-Pulse Ward · Support Desk
              </div>
              <h1>RATECH &amp; SPO Sign In</h1>
              <p className="lede" style={{ marginTop: 6 }}>
                Sign in with your Ward Access Code to manage Polling Unit support in your Ward.
              </p>
            </div>

            <form onSubmit={handleCodeLogin} className="form-grid">
              <div>
                <label htmlFor="ward-access-code" className="field-label">
                  Ward Access Code
                </label>
                <input
                  id="ward-access-code"
                  type="text"
                  value={wardCodeInput}
                  onChange={(e) => setWardCodeInput(e.target.value)}
                  placeholder="e.g. RAT-BENUE-A1B2"
                  className="input input-code"
                  autoComplete="off"
                />
                <p className="field-hint">Issued by INEC ICT for your ward.</p>
              </div>

              {loginError && (
                <div className="callout callout-err" role="alert">
                  {loginError}
                </div>
              )}

              <button type="submit" className="btn btn-block btn-green">
                Sign in to ward desk
              </button>
            </form>

            <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
              <div className="mute" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'center' }}>
                Quick Demo Access (Benue L1-W1)
              </div>
              <div className="form-row">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => handleDemoSignIn('RATECH')}
                >
                  <Wrench size={14} aria-hidden="true" /> Sign in as RATECH
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => handleDemoSignIn('SPO')}
                >
                  <ClipboardCheck size={14} aria-hidden="true" /> Sign in as SPO
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- ACTION HANDLERS ---------------- */
  async function handleResolve(alertId: string, method: 'SITE_VISIT' | 'SMS_REPLY') {
    if (!session) return;
    setHandlingId(alertId);
    const note =
      method === 'SITE_VISIT'
        ? `${session.role} • Resolved on Site Visit`
        : `${session.role} • SMS Sent: "${replyText.trim() || 'Support dispatched'}"`;

    try {
      const res = await fetch(`/v1/alerts/${alertId}/claim`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimed_by: note }),
      });
      if (res.ok) {
        const data = await res.json();
        setAlerts((prev) =>
          prev.map((a) =>
            a.id === alertId
              ? {
                  ...a,
                  status: 'DISPATCHED',
                  claimed_by: data.claimed_by || note,
                  claimed_at: data.claimed_at || new Date().toISOString(),
                }
              : a
          )
        );
        setReplyText('');
      }
    } finally {
      setHandlingId(null);
    }
  }

  async function handleIssuePuCode(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPuForCode || !session) return;
    const pu = pus.find((u) => u.pu_id === selectedPuForCode);
    const res = await fetch('/v1/admin/codes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'PO',
        scope_id: selectedPuForCode,
        state: pu?.state || '',
        lga: pu?.lga || '',
        issued_by: `RATECH (${session.ward})`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setIssuedCodeMsg(`Access Code for ${selectedPuForCode}: ${data.code}`);
      setSelectedPuForCode('');
    }
  }

  async function handleDemoSmsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!smsInput.trim()) return;
    setSavingSms(true);
    setSmsError('');
    try {
      const res = await fetch('/v1/sms/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sms: smsInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSmsError(data?.error?.message || 'Could not verify this SMS.');
      } else {
        setSmsInput('');
        setShowDemoSms(false);
        await loadData();
        if (data?.decoded?.id) setSelectedId(data.decoded.id);
      }
    } catch {
      setSmsError('Network error.');
    } finally {
      setSavingSms(false);
    }
  }

  const allNavItems: Array<{
    id: typeof activeTab;
    label: string;
    badge: number | null;
    show: boolean;
  }> = [
    {
      id: 'alerts',
      label: session.role === 'RATECH' ? 'BVAS & Tech Alerts' : 'Ward Alerts',
      badge: pendingCount,
      show: true,
    },
    {
      id: 'codes',
      label: 'Issue PU Code',
      badge: null,
      show: session.role === 'RATECH',
    },
    {
      id: 'priority',
      label: 'Priority Units',
      badge: priorityUnits.length,
      show: true,
    },
    {
      id: 'manual',
      label: 'INEC Manual',
      badge: manual.length,
      show: true,
    },
  ];
  const navItems = allNavItems.filter((n) => n.show);

  return (
    <main className="console" data-theme={theme}>
      <div className="shell">
        <aside className="side" aria-label="Ward desk navigation">
          <Brand />
          <div className="nav-h">{session.role} Operations</div>
          <ul className="nav nav-main">
            {navItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={activeTab === item.id ? 'on' : ''}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                >
                  {item.label}
                  {item.badge !== null && <b>{item.badge}</b>}
                </button>
              </li>
            ))}
          </ul>
          <div className="nav-h">Session</div>
          <ul className="nav nav-extra">
            <li>
              <button
                type="button"
                onClick={handleSignOut}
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
              <span>{session.role === 'RATECH' ? 'RATECH Desk' : 'SPO Supervision'} / </span>
              {session.ward}
            </div>
            <div className="meta">
              <span>
                <i className="dot" />
                SMS Gateway Connected
              </span>
              <ConsoleThemeToggle theme={theme} onToggle={toggleTheme} />
              <button
                type="button"
                onClick={loadData}
                disabled={refreshing}
                className="btn btn-outline btn-sm"
                aria-label="Refresh alerts"
              >
                <RefreshCw size={14} aria-hidden="true" />
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => setShowDemoSms((v) => !v)}
                aria-expanded={showDemoSms}
                className="btn btn-green btn-sm"
              >
                <Radio size={14} aria-hidden="true" /> Simulate SMS
              </button>
            </div>
          </div>

          {/* DEMO SMS SIMULATOR DRAWER */}
          {showDemoSms && (
            <section id="demo-sms-simulator" className="panel">
              <div className="panel-head">
                <h2>Demo SMS simulator</h2>
                <button
                  type="button"
                  onClick={() => setShowDemoSms(false)}
                  className="btn btn-quiet btn-sm"
                  aria-label="Close demo SMS simulator"
                >
                  <X size={15} aria-hidden="true" /> Close
                </button>
              </div>
              <form onSubmit={handleDemoSmsSubmit} className="panel-body">
                <p className="field-hint" style={{ marginTop: 0 }}>
                  Paste an SMS copied from PU-Pulse Officer. Live 2G SMS alerts also appear here
                  automatically every 5 seconds.
                </p>
                <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                  <input
                    id="demo-sms-text"
                    type="text"
                    value={smsInput}
                    onChange={(e) => setSmsInput(e.target.value)}
                    placeholder="POP|SIM-00002|RATECH|C|BVAS_HANG_LAG|…"
                    className="input mono"
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    disabled={savingSms || !smsInput.trim()}
                    className="btn btn-green"
                  >
                    {savingSms ? 'Verifying…' : 'Deliver'}
                  </button>
                </div>
                {smsError && (
                  <div className="callout callout-err" role="alert">
                    {smsError}
                  </div>
                )}
              </form>
            </section>
          )}

          {/* TAB 1: ALERTS */}
          {activeTab === 'alerts' && (
            <>
              <div className="kpis kpis-3">
                <div className="kpi kpi-lead">
                  <div className="l">{session.role === 'SPO' ? 'Ward Alerts' : 'RATECH Alerts'}</div>
                  <div className="v">{visibleAlerts.length}</div>
                  <div className="d">live polling every 5s</div>
                </div>
                <div className={`kpi ${pendingCount > 0 ? 'kpi-warn' : ''}`}>
                  <div className="l">Pending</div>
                  <div className="v">{pendingCount}</div>
                  <div className="d">{pendingCount === 0 ? 'all answered' : 'awaiting response'}</div>
                </div>
                <div className="kpi">
                  <div className="l">Responded</div>
                  <div className="v">{handledCount}</div>
                  <div className="d">{responseRate}% response rate</div>
                </div>
              </div>

              <div className="split">
                <section className="panel">
                  <div className="panel-head">
                    <h2>
                      {session.role === 'SPO'
                        ? 'Ward Field Alerts (SPO Oversight)'
                        : 'Incoming RATECH Alerts'}
                    </h2>
                    {session.role === 'SPO' && (
                      <div className="seg" role="group" aria-label="Filter alerts by desk" style={{ width: 'auto' }}>
                        {(['ALL', 'SPO', 'RATECH'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            aria-pressed={spoFilter === f}
                            onClick={() => setSpoFilter(f)}
                            style={{ padding: '4px 10px', fontSize: 12 }}
                          >
                            {f === 'ALL' ? 'All Ward' : f}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {visibleAlerts.length === 0 ? (
                    <p className="empty">No alerts right now.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="dtable stack" aria-label="Ward field alerts">
                        <thead>
                          <tr>
                            <th>Time</th>
                            <th>Unit</th>
                            <th>Reported Problem</th>
                            <th>Desk</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleAlerts.map((a) => {
                            const isSelected = selectedAlert?.id === a.id;
                            return (
                              <tr
                                key={a.id}
                                onClick={() => handleSelectAlert(a.id)}
                                className={`clickable ${isSelected ? 'sel' : ''}`}
                              >
                                <td className="num nowrap">{formatTime(a.timestamp_utc)}</td>
                                <td className="num nowrap" style={{ fontWeight: 600 }}>
                                  {a.pu_id}
                                </td>
                                <td className="full">{a.issue_title || a.issue_code}</td>
                                <td>
                                  <span className="tag">{a.channel}</span>
                                </td>
                                <td className="nowrap">
                                  <AlertStatusText alert={a} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section id="ward-alert-detail" className="panel" aria-live="polite">
                  {!selectedAlert ? (
                    <>
                      <div className="panel-head">
                        <h2>Alert detail</h2>
                      </div>
                      <p className="empty">Select an alert to read the PO&apos;s message and respond.</p>
                    </>
                  ) : (
                    <>
                      <div className="panel-head">
                        <h2 className="num">{selectedAlert.pu_id}</h2>
                        <span className="sub">Received {formatTime(selectedAlert.timestamp_utc)}</span>
                      </div>
                      <div className="panel-body">
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 15 }}>
                            {selectedAlert.issue_title || selectedAlert.issue_code}
                          </strong>
                          <AlertStatusText alert={selectedAlert} />
                        </div>

                        <dl className="kv">
                          <dt>Desk</dt>
                          <dd>
                            {selectedAlert.channel}
                            {selectedAlert.severity && (
                              <>
                                {' '}·{' '}
                                <span className={severityClass(selectedAlert.severity)}>
                                  {severityLabel(selectedAlert.severity)}
                                </span>
                              </>
                            )}
                          </dd>
                          <dt>Unit context</dt>
                          <dd>
                            {selectedAlert.pu_context?.registered_voters?.toLocaleString() || '—'} voters ·{' '}
                            {selectedAlert.pu_context?.network_coverage || 'no'} network ·{' '}
                            {selectedAlert.pu_context?.distance_to_lga_hq_km ?? '—'} km to LGA
                          </dd>
                        </dl>

                        <p className="ok-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                          <ShieldCheck size={16} aria-hidden="true" /> Verified Official Polling Unit SMS
                        </p>

                        <div
                          style={{
                            padding: '10px 12px',
                            borderRadius: 6,
                            border: '1px solid var(--rule)',
                            background: 'var(--soft)',
                            fontSize: 14,
                          }}
                        >
                          {selectedAlert.explanation}
                        </div>

                        {selectedAlert.status === 'DISPATCHED' ? (
                          <div className="callout callout-ok" style={{ fontSize: 13 }}>
                            <strong>
                              {selectedAlert.claimed_by?.includes('Site Visit')
                                ? 'Resolved'
                                : 'Responded'}{' '}
                              at {formatTime(selectedAlert.claimed_at)}
                            </strong>
                            <div>{selectedAlert.claimed_by || 'Response recorded.'}</div>
                          </div>
                        ) : (
                          <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--rule)', paddingTop: 12 }}>
                            <div className="field-label" style={{ margin: 0 }}>
                              Option 1: Reply by SMS (Remote Fix)
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {QUICK_SMS_REPLIES.map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => setReplyText(q)}
                                  className="btn btn-outline btn-sm"
                                  style={{ fontSize: 12, textAlign: 'left' }}
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                            <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                              <input
                                id="alert-sms-reply"
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Type a short SMS reply to the PO…"
                                className="input"
                              />
                              <button
                                type="button"
                                onClick={() => handleResolve(selectedAlert.id, 'SMS_REPLY')}
                                disabled={handlingId === selectedAlert.id}
                                className="btn btn-green btn-sm"
                              >
                                <Send size={14} aria-hidden="true" /> Send
                              </button>
                            </div>

                            <div style={{ borderTop: '1px solid var(--rule)', paddingTop: 10 }}>
                              <button
                                type="button"
                                onClick={() => handleResolve(selectedAlert.id, 'SITE_VISIT')}
                                disabled={handlingId === selectedAlert.id}
                                className="btn btn-outline btn-block"
                              >
                                <MapPin size={15} aria-hidden="true" />
                                Option 2: Mark Resolved (Site Visit Completed)
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </section>
              </div>
            </>
          )}

          {/* TAB 2: RATECH ISSUES PU ACCESS CODES */}
          {activeTab === 'codes' && session.role === 'RATECH' && (
            <section className="panel" style={{ maxWidth: 640 }}>
              <div className="panel-head">
                <h2>
                  <KeyRound size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />
                  Issue Polling Unit Access Code ({session.ward})
                </h2>
                <span className="sub">{wardPus.length} ward units</span>
              </div>
              <form onSubmit={handleIssuePuCode} className="panel-body">
                <div>
                  <label htmlFor="pu-code-select" className="field-label">
                    Polling Unit
                  </label>
                  <select
                    id="pu-code-select"
                    className="select"
                    value={selectedPuForCode}
                    onChange={(e) => setSelectedPuForCode(e.target.value)}
                  >
                    <option value="">Select Polling Unit in {session.ward}…</option>
                    {wardPus.map((u) => (
                      <option key={u.pu_id} value={u.pu_id}>
                        {u.pu_id} — {u.ward} ({u.registered_voters} voters)
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" disabled={!selectedPuForCode} className="btn btn-green">
                  Generate PU Access Code
                </button>
                {issuedCodeMsg && (
                  <div className="callout callout-ok" role="status">
                    <strong>Access code issued:</strong>{' '}
                    <span className="mono" style={{ fontWeight: 700 }}>{issuedCodeMsg}</span>
                  </div>
                )}
              </form>
            </section>
          )}

          {/* TAB 3: PRIORITY UNITS */}
          {activeTab === 'priority' && (
            <section className="panel">
              <div className="panel-head">
                <h2>Hard-to-Reach Polling Units (Deployment Priority)</h2>
                <span className="sub">Top {priorityUnits.length} logistics risk units</span>
              </div>
              <div className="panel-body" style={{ paddingBottom: 4 }}>
                <p className="mute" style={{ fontSize: 13 }}>
                  Units with poor network, long distance, or no grid power — prioritize backup
                  batteries and early check-ins here.
                </p>
              </div>
              {priorityUnits.map((u) => (
                <div key={u.pu_id} className="rank">
                  <span className="num" style={{ fontWeight: 600 }}>
                    {u.pu_id}
                  </span>
                  <i
                    className={`bar ${u.risk_probability >= 0.7 ? 'bar-hi' : ''}`}
                    style={{ width: `${(u.registered_voters / maxPriorityVoters) * 100}%` }}
                  />
                  <span className="r voters">{u.distance_to_lga_hq_km} km</span>
                  <span className="r">{Math.round(u.risk_probability * 100)}%</span>
                </div>
              ))}
              <div className="table-wrap" style={{ marginTop: 12, borderTop: '1px solid var(--rule)' }}>
                <table className="dtable stack">
                  <thead>
                    <tr>
                      <th>Unit</th>
                      <th>Location</th>
                      <th>Distance</th>
                      <th>Risk Drivers</th>
                      <th className="n">Delay Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priorityUnits.map((u) => (
                      <tr key={u.pu_id}>
                        <td className="num nowrap" style={{ fontWeight: 600 }}>{u.pu_id}</td>
                        <td className="mute nowrap">{u.state} · {u.ward}</td>
                        <td className="num nowrap">{u.distance_to_lga_hq_km} km</td>
                        <td className="full mute">{u.top_drivers.join(' · ')}</td>
                        <td className="n">
                          <span className="sev sev-critical">
                            {Math.round(u.risk_probability * 100)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 4: INEC MANUAL */}
          {activeTab === 'manual' && (
            <section className="panel">
              <div className="panel-head">
                <h2>
                  <BookOpen size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />
                  Official INEC Guidelines &amp; Reference Manual
                </h2>
                <span className="sub">{filteredManual.length} topics</span>
              </div>
              <div className="panel-body">
                <input
                  id="manual-search"
                  type="search"
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  placeholder="Search title or self-fix step…"
                  className="input"
                />
                {filteredManual.length === 0 ? (
                  <p className="empty">No guidelines match your search.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {filteredManual.slice(0, 30).map((item) => (
                      <details
                        key={item.id}
                        style={{
                          border: '1px solid var(--rule)',
                          borderRadius: 6,
                          padding: '10px 14px',
                          background: 'var(--soft)',
                        }}
                      >
                        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
                          {item.title}{' '}
                          <span className="tag" style={{ marginLeft: 6 }}>
                            {item.category}
                          </span>
                        </summary>
                        <ol style={{ margin: '10px 0 4px', paddingLeft: 20, fontSize: 14 }}>
                          {item.self_fix_steps.map((s, i) => (
                            <li key={i} style={{ marginBottom: 4 }}>
                              {s}
                            </li>
                          ))}
                        </ol>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
