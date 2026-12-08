'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, KeyRound, LogOut, RefreshCw, Send, Smartphone } from 'lucide-react';
import { Brand } from '@/components/Logo';
import {
  getAuthHeaders,
  getOperationsEndpoint,
  getStoredSession,
  isDemoMode,
} from '@/lib/api-client';
import { GuideItem, OFFLINE_INEC_GUIDE } from '@/lib/offline-guide';
import type { PollingUnit } from '@/lib/types';

interface LogisticsItem {
  id: string;
  pu_id: string;
  lga: string;
  ward: string;
  settlement: string;
  vehicle: string;
  distance_km: number;
  dispatch_hour: number;
  materials_complete: boolean;
  registered_voters: number;
  network_coverage: string;
  label: string;
  confidence: number;
  priority_index: number;
  explanation: string;
}

interface AnomalyItem {
  id: string;
  pu_id: string;
  label: string;
  confidence: number;
  explanation: string;
  benign_explanations: string[];
  metrics: {
    registered_voters: number;
    accredited_voters: number;
    total_cast: number;
  };
}

interface DecodedSmsAlert {
  id?: string;
  pu_id: string;
  channel: string;
  severity: string;
  issue_code: string;
  issue_title: string;
  explanation: string;
  benign_explanations: string[];
  pu_context: {
    ward: string;
    lga: string;
    state: string;
    settlement: string;
    registered_voters: number;
    network_coverage: string;
    distance_to_lga_hq_km: number;
  } | null;
  timestamp_utc: string;
  ack_sms: string;
  status: 'OPEN' | 'DISPATCHED';
  claimed_by?: string | null;
  claimed_at?: string | null;
}

interface WardSession {
  role: 'SPO' | 'RATECH';
  wardCode: string;
  state?: string;
  lga?: string;
}

const SESSION_KEY = 'populse_ward_session_v1';

const QUICK_SMS_REPLIES = [
  'Hold BVAS power button 10s to force restart, then retry accreditation.',
  'Switch BVAS to Facial Accreditation and log incident on Form EC40H.',
  'Technical support officer en route to your polling unit — ETA 20 mins.',
];

function extractErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function formatTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function sevLabel(sev: string): string {
  const s = (sev || '').toUpperCase();
  if (s === 'C' || s === 'CRITICAL') return 'Critical';
  if (s === 'H' || s === 'HIGH') return 'High';
  if (s === 'M' || s === 'MEDIUM') return 'Medium';
  if (s === 'L' || s === 'LOW') return 'Low';
  return sev || 'Medium';
}

function sevClass(sev: string): string {
  const l = sevLabel(sev);
  if (l === 'Critical') return 'sev sev-critical';
  if (l === 'High') return 'sev sev-high';
  return 'sev';
}

function normalizeLogisticsItem(raw: Record<string, unknown>, idx: number): LogisticsItem {
  const tier = String(raw.risk_tier || '').toUpperCase();
  const rawLabel = String(raw.label || '');
  const label =
    rawLabel ||
    (tier === 'HIGH' ? 'high_delay_risk' : tier === 'MEDIUM' ? 'watch_delay_risk' : 'low_delay_risk');
  const confidence = Number(raw.confidence ?? raw.risk_probability ?? 0);
  const topDrivers = Array.isArray(raw.top_drivers) ? raw.top_drivers.map(String) : [];
  return {
    id: String(raw.id || raw.pu_id || `log-${idx}`),
    pu_id: String(raw.pu_id || '—'),
    lga: String(raw.lga || '—'),
    ward: String(raw.ward || '—'),
    settlement: String(raw.settlement || 'rural'),
    vehicle: String(raw.vehicle || 'van'),
    distance_km: Number(raw.distance_km ?? raw.distance_to_lga_hq_km ?? 0),
    dispatch_hour: Number(raw.dispatch_hour ?? 6),
    materials_complete: raw.materials_complete !== false,
    registered_voters: Number(raw.registered_voters ?? 0),
    network_coverage: String(raw.network_coverage || 'unknown'),
    label,
    confidence,
    priority_index: Number(raw.priority_index ?? confidence),
    explanation:
      String(raw.explanation || '') ||
      (topDrivers.length > 0 ? topDrivers.join(' · ') : 'Predicted by Track 2C logistics model.'),
  };
}

function normalizeServerAlert(raw: Record<string, unknown>): DecodedSmsAlert {
  const puCtx =
    raw.pu_context && typeof raw.pu_context === 'object'
      ? (raw.pu_context as DecodedSmsAlert['pu_context'])
      : null;
  return {
    id: raw.id ? String(raw.id) : raw._id ? String(raw._id) : undefined,
    pu_id: String(raw.pu_id || 'UNKNOWN'),
    channel: String(raw.channel || 'RATECH'),
    severity: String(raw.severity || 'H'),
    issue_code: String(raw.issue_code || 'GENERAL'),
    issue_title: String(raw.issue_title || raw.issue_code || 'Field alert'),
    explanation: String(raw.explanation || 'Verified field SMS escalation.'),
    benign_explanations: Array.isArray(raw.benign_explanations)
      ? raw.benign_explanations.map(String)
      : [],
    pu_context: puCtx,
    timestamp_utc: String(raw.timestamp_utc || raw.created_at || new Date().toISOString()),
    ack_sms: String(raw.ack_sms || `ACK|${raw.pu_id || 'PU'}|RECEIVED`),
    status: String(raw.status || 'OPEN').toUpperCase() === 'DISPATCHED' ? 'DISPATCHED' : 'OPEN',
    claimed_by: raw.claimed_by ? String(raw.claimed_by) : null,
    claimed_at: raw.claimed_at ? String(raw.claimed_at) : null,
  };
}

export default function WardDashboardPage() {
  const [session, setSession] = useState<WardSession | null>(null);
  const [loginRole, setLoginRole] = useState<'SPO' | 'RATECH'>('RATECH');
  const [loginWard, setLoginWard] = useState('Benue L1-W1');
  const [loginPin, setLoginPin] = useState('');
  const [wardAccessCode, setWardAccessCode] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activatingCode, setActivatingCode] = useState(false);

  const [scopeAllWards, setScopeAllWards] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'MY_ROLE' | 'ALL' | 'RATECH' | 'SPO'>('MY_ROLE');
  const [activeTab, setActiveTab] = useState<'sms' | 'logistics' | 'anomalies' | 'codes' | 'manual'>('sms');
  const [smsInput, setSmsInput] = useState('');
  const [smsError, setSmsError] = useState('');
  const [alerts, setAlerts] = useState<DecodedSmsAlert[]>([]);
  const [replyText, setReplyText] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [logistics, setLogistics] = useState<LogisticsItem[]>([]);
  const [highRiskCount, setHighRiskCount] = useState(0);

  const [anomalies, setAnomalies] = useState<AnomalyItem[]>([]);
  const [alertsPer1000, setAlertsPer1000] = useState(0);
  const [puFilter, setPuFilter] = useState('');
  const [selected, setSelected] = useState(0);

  // RATECH Issue PU Code state
  const [wardUnits, setWardUnits] = useState<PollingUnit[]>([]);
  const [codeUnitFilter, setCodeUnitFilter] = useState('');
  const [issuingPuId, setIssuingPuId] = useState<string | null>(null);
  const [issuedCodeBanner, setIssuedCodeBanner] = useState<{ pu_id: string; code: string } | null>(null);
  const [codeError, setCodeError] = useState('');

  // INEC Manual tab state
  const [manualEntries, setManualEntries] = useState<GuideItem[]>(OFFLINE_INEC_GUIDE);
  const [manualSearch, setManualSearch] = useState('');

  const loadData = useCallback(async () => {
    setRefreshing(true);
    const headers = getAuthHeaders();

    const tasks = [
      fetch('/v1/alerts')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.alerts)) {
            setAlerts(d.alerts.map((a: Record<string, unknown>) => normalizeServerAlert(a)));
          }
        })
        .catch(() => {}),

      fetch(getOperationsEndpoint('/logistics/predict'), { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.predictions)) {
            const normalized = d.predictions.map((p: Record<string, unknown>, i: number) =>
              normalizeLogisticsItem(p, i)
            );
            setLogistics(normalized);
            setHighRiskCount(
              Number(
                d.high_delay_risk_count ??
                  d.high_risk_count ??
                  normalized.filter((x: LogisticsItem) => x.label === 'high_delay_risk').length
              )
            );
          }
        })
        .catch(() => {}),

      fetch(getOperationsEndpoint('/anomalies/explain'), { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.flagged)) {
            setAnomalies(d.flagged);
            setAlertsPer1000(d.alerts_per_1000 || 0);
          }
        })
        .catch(() => {}),

      fetch('/v1/polling-units')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.units)) {
            setWardUnits(d.units);
          }
        })
        .catch(() => {}),

      fetch('/v1/manual')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.items) && d.items.length > 0) {
            setManualEntries(d.items);
          }
        })
        .catch(() => {}),
    ];

    await Promise.all(tasks);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const authSession = getStoredSession();
    if (
      authSession &&
      (authSession.role === 'ADMIN' ||
        authSession.role === 'SUPERVISOR' ||
        authSession.role === 'RATECH')
    ) {
      setSession({
        role: authSession.role === 'RATECH' ? 'RATECH' : 'SPO',
        wardCode: authSession.user?.wardCode || 'Benue L1-W1',
      });
    } else {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) {
        try {
          setSession(JSON.parse(saved));
        } catch {}
      }
    }
    loadData();
  }, [loadData]);

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    if (!loginWard.trim()) {
      setLoginError('Please enter your assigned Ward Code (e.g. Benue L1-W1).');
      return;
    }
    if (loginPin.trim() !== '2027') {
      setLoginError('Invalid RAC Provisioning PIN. Use demo PIN: 2027');
      return;
    }
    const nextSession: WardSession = { role: loginRole, wardCode: loginWard.trim() };
    setSession(nextSession);
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
  }

  async function handleWardAccessCodeLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    const code = wardAccessCode.trim().toUpperCase();
    if (!code) {
      setLoginError('Enter a Ward Access Code (e.g. RAT-BENUE-A1B2).');
      return;
    }
    setActivatingCode(true);
    try {
      const res = await fetch('/v1/field/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok || !data.activation) {
        setLoginError(extractErrorMessage(data?.error, 'Invalid or revoked Ward Access Code.'));
        return;
      }
      const role = data.activation.role === 'SPO' ? 'SPO' : 'RATECH';
      const nextSession: WardSession = {
        role,
        wardCode: data.activation.scope_id || 'Benue L1-W1',
        state: data.activation.state,
        lga: data.activation.lga,
      };
      setSession(nextSession);
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      setLoginError('Network error validating Ward Access Code.');
    } finally {
      setActivatingCode(false);
    }
  }

  function handleDemoLogin(role: 'RATECH' | 'SPO') {
    const demo: WardSession = { role, wardCode: 'Benue L1-W1' };
    setSession(demo);
    localStorage.setItem(SESSION_KEY, JSON.stringify(demo));
  }

  function handleLogout() {
    setSession(null);
    localStorage.removeItem(SESSION_KEY);
  }

  async function handleIngestSms() {
    setSmsError('');
    if (!smsInput.trim()) return;

    try {
      const res = await fetch(getOperationsEndpoint('/sms/ingest'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ sms: smsInput }),
      });
      const data = await res.json();

      if (!res.ok || !data.valid) {
        setSmsError(extractErrorMessage(data?.error, 'Invalid HMAC signature or packet format.'));
        return;
      }

      const decoded = normalizeServerAlert({ ...data.decoded, id: data.alert_id || data.decoded?.id });
      setAlerts((prev) => [decoded, ...prev]);
      setSelected(0);
      setSmsInput('');
    } catch {
      setSmsError('Network error verifying SMS packet.');
    }
  }

  async function resolveAlert(target: DecodedSmsAlert, note: string) {
    if (!session) return;
    const claimedBy = `${session.role} (${session.wardCode}): ${note}`;
    const nowIso = new Date().toISOString();

    if (target.id) {
      setClaimingId(target.id);
      try {
        await fetch(`/v1/alerts/${encodeURIComponent(target.id)}/claim`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ claimed_by: claimedBy }),
        });
      } catch {
        // Fallback to local state update if offline
      } finally {
        setClaimingId(null);
      }
    }

    setAlerts((prev) =>
      prev.map((a) =>
        a === target || (target.id && a.id === target.id)
          ? { ...a, status: 'DISPATCHED', claimed_by: claimedBy, claimed_at: nowIso }
          : a
      )
    );
    setReplyText('');
  }

  async function handleIssuePuCode(unit: PollingUnit) {
    if (!session) return;
    setCodeError('');
    setIssuedCodeBanner(null);
    setIssuingPuId(unit.pu_id);
    try {
      const res = await fetch('/v1/admin/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'PO',
          scope_id: unit.pu_id,
          state: unit.state,
          lga: unit.lga,
          issued_by: `RATECH (${session.wardCode})`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.code) {
        setCodeError(extractErrorMessage(data?.error, 'Failed to generate PU access code.'));
        return;
      }
      setIssuedCodeBanner({ pu_id: unit.pu_id, code: data.code });
    } catch {
      setCodeError('Network error issuing PU access code.');
    } finally {
      setIssuingPuId(null);
    }
  }

  /* ---------- WARD SUPERVISOR LOGIN GATE ---------- */
  if (!session) {
    return (
      <main className="authpage console">
        <div className="authcard">
          <div className="head">
            <Brand />
            <span className="status-chip">
              <i className={`dot ${isDemoMode() ? 'dot-warn' : ''}`} />
              {isDemoMode() ? 'Demo mode' : 'Live backend'}
            </span>
          </div>
          <div className="body">
            <div>
              <h1>Open the ward desk</h1>
              <p className="lede">
                For SPO and RATECH supervisors provisioned by the RAC. Sign in with a Ward Access
                Code or your Ward Code + PIN (<span className="mono">2027</span> in demo).
              </p>
            </div>

            <form
              onSubmit={handleWardAccessCodeLogin}
              className="form-grid"
              style={{ borderBottom: '1px solid var(--rule)', paddingBottom: 16 }}
            >
              <div>
                <label htmlFor="ward-access-code" className="field-label">
                  Ward Access Code (from Admin / LGA ICT)
                </label>
                <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                  <input
                    id="ward-access-code"
                    type="text"
                    value={wardAccessCode}
                    onChange={(e) => setWardAccessCode(e.target.value)}
                    placeholder="e.g. RAT-BENUE-A1B2"
                    className="input mono"
                  />
                  <button type="submit" disabled={activatingCode} className="btn btn-green">
                    {activatingCode ? 'Checking…' : 'Activate'}
                  </button>
                </div>
              </div>
            </form>

            <form onSubmit={handleLogin} className="form-grid">
              <div>
                <span className="field-label" id="role-label">
                  Or sign in with Ward Code &amp; RAC PIN
                </span>
                <div className="seg" role="group" aria-labelledby="role-label">
                  {(['RATECH', 'SPO'] as const).map((r) => (
                    <button
                      type="button"
                      key={r}
                      aria-pressed={loginRole === r}
                      onClick={() => setLoginRole(r)}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="ward-code" className="field-label">
                  Ward code
                </label>
                <input
                  id="ward-code"
                  type="text"
                  value={loginWard}
                  onChange={(e) => setLoginWard(e.target.value)}
                  placeholder="e.g. Benue L1-W1"
                  className="input"
                />
              </div>

              <div>
                <label htmlFor="ward-pin" className="field-label">
                  RAC PIN
                </label>
                <input
                  id="ward-pin"
                  type="password"
                  inputMode="numeric"
                  value={loginPin}
                  onChange={(e) => setLoginPin(e.target.value)}
                  className="input"
                />
              </div>

              {loginError && (
                <div className="callout callout-err" role="alert">
                  {loginError}
                </div>
              )}

              <button type="submit" className="btn btn-block btn-green">
                Open ward desk
              </button>
            </form>

            <div className="form-row">
              <button
                type="button"
                onClick={() => handleDemoLogin('RATECH')}
                className="btn btn-outline btn-sm"
                style={{ flex: 1 }}
              >
                Demo: RATECH
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('SPO')}
                className="btn btn-outline btn-sm"
                style={{ flex: 1 }}
              >
                Demo: SPO
              </button>
            </div>
          </div>
          <div className="foot">
            <Link href="/login" className="link">
              Sign in with email instead
            </Link>
            <Link href="/" className="link">
              All workspaces
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const effectiveChannelFilter = roleFilter === 'MY_ROLE' ? session.role : roleFilter;
  const visibleAlerts =
    effectiveChannelFilter === 'ALL'
      ? alerts
      : alerts.filter((a) => a.channel === effectiveChannelFilter || a.channel === 'NEEDS_REVIEW');

  const scopedLogistics = scopeAllWards
    ? logistics
    : logistics.filter((item) => item.ward.toLowerCase() === session.wardCode.toLowerCase());

  const filteredLogistics = scopedLogistics.filter(
    (item) =>
      item.pu_id.toLowerCase().includes(puFilter.toLowerCase()) ||
      item.ward.toLowerCase().includes(puFilter.toLowerCase()) ||
      item.lga.toLowerCase().includes(puFilter.toLowerCase())
  );

  const filteredAnomalies = anomalies.filter(
    (a) =>
      a.pu_id.toLowerCase().includes(puFilter.toLowerCase()) ||
      a.label.toLowerCase().includes(puFilter.toLowerCase())
  );

  const scopedWardUnits = (scopeAllWards
    ? wardUnits
    : wardUnits.filter((u) => u.ward.toLowerCase() === session.wardCode.toLowerCase())
  ).filter(
    (u) =>
      !codeUnitFilter.trim() ||
      u.pu_id.toLowerCase().includes(codeUnitFilter.toLowerCase()) ||
      u.ward.toLowerCase().includes(codeUnitFilter.toLowerCase()) ||
      u.lga.toLowerCase().includes(codeUnitFilter.toLowerCase())
  );

  const filteredManual = manualEntries.filter(
    (m) =>
      !manualSearch.trim() ||
      m.title.toLowerCase().includes(manualSearch.toLowerCase()) ||
      m.category.toLowerCase().includes(manualSearch.toLowerCase()) ||
      m.self_fix_steps.some((s) => s.toLowerCase().includes(manualSearch.toLowerCase())) ||
      m.signals.some((k) => k.phrase.toLowerCase().includes(manualSearch.toLowerCase()))
  );

  const openCount = alerts.filter((a) => a.status === 'OPEN').length;
  const resolvedCount = alerts.filter((a) => a.status === 'DISPATCHED').length;
  const responseRate = alerts.length > 0 ? Math.round((resolvedCount / alerts.length) * 100) : 100;
  const current = visibleAlerts[Math.min(selected, Math.max(visibleAlerts.length - 1, 0))];
  const topRisk = [...scopedLogistics]
    .filter((x) => x.label === 'high_delay_risk')
    .sort((a, b) => b.registered_voters * b.confidence - a.registered_voters * a.confidence)
    .slice(0, 6);
  const maxVoters = Math.max(1, ...topRisk.map((x) => x.registered_voters));

  const TABS: Array<{ id: typeof activeTab; label: string; count: number }> = [
    { id: 'sms', label: 'SMS queue', count: visibleAlerts.length },
    { id: 'logistics', label: 'Logistics risk', count: highRiskCount },
    { id: 'anomalies', label: 'Result review', count: anomalies.length },
    ...(session.role === 'RATECH'
      ? [{ id: 'codes' as const, label: 'Issue PU code', count: scopedWardUnits.length }]
      : []),
    { id: 'manual', label: 'INEC manual', count: manualEntries.length },
  ];

  return (
    <main className="console">
      <div className="shell">
        <aside className="side" aria-label="Ward desk navigation">
          <Brand />
          <div className="nav-h">Operations</div>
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
              <Link href="/field">Field app</Link>
            </li>
            <li>
              <Link href="/election-day">Election day portal</Link>
            </li>
            <li>
              <Link href="/admin">Admin console</Link>
            </li>
          </ul>
        </aside>

        <div className="main">
          <div className="topbar">
            <div className="crumb">
              <span>{scopeAllWards ? 'All wards in LGA' : 'My ward'} / </span>
              {session.wardCode}
            </div>
            <div className="meta">
              <span>
                <i className="dot" />
                Signed in as <b>{session.role}</b>
              </span>
              <button
                type="button"
                onClick={loadData}
                disabled={refreshing}
                className="btn btn-outline btn-sm"
              >
                <RefreshCw size={14} aria-hidden="true" /> {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => setScopeAllWards(!scopeAllWards)}
                className="btn btn-outline btn-sm"
              >
                {scopeAllWards ? 'Show my ward only' : 'Show all wards'}
              </button>
              <Link href="/field" className="btn btn-quiet btn-sm">
                <Smartphone size={16} aria-hidden="true" /> Field app
              </Link>
              <button type="button" onClick={handleLogout} className="btn btn-quiet btn-sm">
                <LogOut size={16} aria-hidden="true" /> Switch ward
              </button>
            </div>
          </div>

          <div className="kpis">
            <div className="kpi kpi-lead">
              <div className="l">Verified field alerts</div>
              <div className="v">{alerts.length}</div>
              <div className="d">
                {resolvedCount} resolved ({responseRate}% response rate)
              </div>
            </div>
            <div className={`kpi ${openCount > 0 ? 'kpi-warn' : ''}`}>
              <div className="l">Awaiting ACK</div>
              <div className="v">{openCount}</div>
              <div className="d">{openCount === 0 ? 'all answered' : 'reply to the field'}</div>
            </div>
            <div className="kpi">
              <div className="l">Units at high delay risk</div>
              <div className="v">{highRiskCount}</div>
              <div className="d">of {logistics.length.toLocaleString()} forecast · Track 2C</div>
            </div>
            <div className="kpi">
              <div className="l">Result sheets to review</div>
              <div className="v">{anomalies.length}</div>
              <div className="d">{alertsPer1000} per 1,000 · Track 2D</div>
            </div>
          </div>

          {activeTab === 'sms' && (
            <div className="split">
              <section className="panel">
                <div className="panel-head">
                  <h2>Verified field alerts</h2>
                  <div className="seg" role="group" aria-label="Filter queue by role" style={{ width: 'auto' }}>
                    {(['ALL', 'RATECH', 'SPO'] as const).map((f) => (
                      <button
                        type="button"
                        key={f}
                        aria-pressed={effectiveChannelFilter === f}
                        onClick={() => setRoleFilter(f)}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                      >
                        {f === 'ALL' ? 'All' : f}
                      </button>
                    ))}
                  </div>
                </div>
                <form
                  className="panel-body"
                  style={{ borderBottom: '1px solid var(--rule)' }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleIngestSms();
                  }}
                >
                  <div>
                    <label htmlFor="sms-in" className="field-label">
                      Paste an SMS from the field
                    </label>
                    <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                      <input
                        id="sms-in"
                        type="text"
                        value={smsInput}
                        onChange={(e) => setSmsInput(e.target.value)}
                        placeholder="POP|SIM-00002|RATECH|C|BVAS_HANG_LAG|…"
                        className="input mono"
                        spellCheck={false}
                        autoComplete="off"
                      />
                      <button type="submit" className="btn btn-green">
                        Verify
                      </button>
                    </div>
                    <p className="field-hint">
                      The signature is checked, then the alert is persisted and matched to the INEC
                      issue and the unit&apos;s voters.
                    </p>
                  </div>
                  {smsError && (
                    <div className="callout callout-err" role="alert">
                      {smsError}
                    </div>
                  )}
                </form>

                {visibleAlerts.length === 0 ? (
                  <p className="empty">
                    No {effectiveChannelFilter === 'ALL' ? '' : `${effectiveChannelFilter} `}alerts
                    yet. Prepare one in the{' '}
                    <Link href="/field" className="link">
                      field app
                    </Link>
                    , copy the SMS and paste it above.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Time</th>
                          <th>Unit</th>
                          <th>Issue</th>
                          <th>Route</th>
                          <th>Severity</th>
                          <th className="n">Voters</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleAlerts.map((a, idx) => (
                          <tr
                            key={`${a.id || a.pu_id}-${a.timestamp_utc}-${idx}`}
                            className={`clickable ${a === current ? 'sel' : ''}`}
                            onClick={() => setSelected(idx)}
                          >
                            <td className="num nowrap">{formatTime(a.timestamp_utc)}</td>
                            <td className="num nowrap" style={{ fontWeight: 600 }}>
                              <button
                                type="button"
                                className="link"
                                style={{ color: 'inherit', textDecoration: 'none' }}
                                onClick={() => setSelected(idx)}
                              >
                                {a.pu_id}
                              </button>
                            </td>
                            <td className="full">{a.issue_title}</td>
                            <td>
                              <span className="tag">{a.channel}</span>
                            </td>
                            <td>
                              <span className={sevClass(a.severity)}>{sevLabel(a.severity)}</span>
                            </td>
                            <td className="n">
                              {a.pu_context ? a.pu_context.registered_voters.toLocaleString() : '—'}
                            </td>
                            <td className="nowrap">
                              {a.status === 'DISPATCHED' ? (
                                <span className="ok-text">Resolved</span>
                              ) : (
                                <span className="warn-text">Awaiting ACK</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="panel" aria-live="polite">
                {!current ? (
                  <>
                    <div className="panel-head">
                      <h2>Alert detail</h2>
                    </div>
                    <p className="empty">Select an alert to see its unit, steps and reply.</p>
                  </>
                ) : (
                  <>
                    <div className="panel-head">
                      <h2 className="num">{current.pu_id}</h2>
                      <span className="sub">received {formatTime(current.timestamp_utc)}</span>
                    </div>
                    <div className="panel-body">
                      <dl className="kv">
                        <dt>Issue</dt>
                        <dd>{current.issue_title}</dd>
                        <dt>Route</dt>
                        <dd>
                          {current.channel} · {sevLabel(current.severity).toLowerCase()}
                        </dd>
                        {current.pu_context && (
                          <>
                            <dt>Unit</dt>
                            <dd>
                              {current.pu_context.settlement === 'rural' ? 'Rural' : 'Urban'} ·{' '}
                              {current.pu_context.registered_voters.toLocaleString()} registered ·{' '}
                              {current.pu_context.distance_to_lga_hq_km} km to LGA
                            </dd>
                            <dt>Network</dt>
                            <dd>
                              {current.pu_context.network_coverage === 'none'
                                ? 'None'
                                : current.pu_context.network_coverage}
                            </dd>
                            <dt>Ward</dt>
                            <dd>
                              {current.pu_context.ward}, {current.pu_context.lga}
                            </dd>
                          </>
                        )}
                      </dl>
                      <p className="ok-text">
                        <CheckCircle2 size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: -3 }} />{' '}
                        Signature valid
                      </p>
                      <p style={{ fontSize: 14 }}>{current.explanation}</p>
                      {current.benign_explanations.length > 0 && (
                        <div>
                          <div className="field-label" style={{ fontSize: 13, color: 'var(--mute)' }}>
                            Check these ordinary causes first
                          </div>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
                            {current.benign_explanations.map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div>
                        <div className="field-label" style={{ fontSize: 13, color: 'var(--mute)' }}>
                          Standard ACK packet
                        </div>
                        <div className="packet">{current.ack_sms}</div>
                      </div>

                      {current.status === 'DISPATCHED' ? (
                        <div className="callout callout-info" style={{ fontSize: 13 }}>
                          <strong>Resolved &amp; ACK dispatched</strong>
                          {current.claimed_at && <> at {formatTime(current.claimed_at)}</>}
                          {current.claimed_by && <div className="mute">{current.claimed_by}</div>}
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--rule)', paddingTop: 12 }}>
                          <div className="field-label" style={{ fontSize: 13, color: 'var(--mute)', marginBottom: 0 }}>
                            Option 1 — Reply by SMS (remote fix)
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {QUICK_SMS_REPLIES.map((tpl, i) => (
                              <button
                                key={i}
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ fontSize: 12, textAlign: 'left' }}
                                onClick={() => setReplyText(tpl)}
                              >
                                {tpl.slice(0, 44)}…
                              </button>
                            ))}
                          </div>
                          <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                            <input
                              type="text"
                              className="input"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Type SMS guidance to send to Presiding Officer…"
                            />
                            <button
                              type="button"
                              disabled={!replyText.trim() || claimingId === current.id}
                              onClick={() => resolveAlert(current, `SMS Reply: ${replyText.trim()}`)}
                              className="btn btn-green btn-sm"
                            >
                              <Send size={14} aria-hidden="true" /> Send
                            </button>
                          </div>

                          <div className="field-label" style={{ fontSize: 13, color: 'var(--mute)', marginBottom: 0 }}>
                            Option 2 — Site visit / physical dispatch
                          </div>
                          <button
                            type="button"
                            onClick={() => resolveAlert(current, 'Site visit dispatched & resolved')}
                            disabled={claimingId === current.id}
                            className="btn"
                          >
                            {claimingId === current.id ? 'Saving…' : 'Mark resolved (Site visit completed)'}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {(activeTab === 'logistics' || activeTab === 'anomalies') && (
            <div className="panel panel-body">
              <label htmlFor="pu-filter" className="field-label" style={{ marginBottom: 0 }}>
                Filter
              </label>
              <input
                id="pu-filter"
                type="search"
                value={puFilter}
                onChange={(e) => setPuFilter(e.target.value)}
                placeholder={
                  activeTab === 'logistics'
                    ? 'Polling unit, ward or LGA'
                    : 'Polling unit or flag type'
                }
                className="input"
              />
            </div>
          )}

          {activeTab === 'logistics' && (
            <>
              {topRisk.length > 0 && !puFilter && (
                <section className="panel">
                  <div className="panel-head">
                    <h2>Where delays would cost the most votes</h2>
                    <span className="sub">High-risk units ranked by registered voters × confidence</span>
                  </div>
                  {topRisk.map((x) => (
                    <div key={x.id} className="rank">
                      <span className="num" style={{ fontWeight: 600 }}>
                        {x.pu_id}
                      </span>
                      <i
                        className={`bar ${x.confidence >= 0.8 ? 'bar-hi' : ''}`}
                        style={{ width: `${(x.registered_voters / maxVoters) * 100}%` }}
                      />
                      <span className="r voters">{x.registered_voters.toLocaleString()}</span>
                      <span className="r">{(x.confidence * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                  <p className="note">Bars show registered voters; red marks 80% confidence or more.</p>
                </section>
              )}
              <section className="panel">
                <div className="panel-head">
                  <h2>Logistics delay forecast</h2>
                  <span className="sub">
                    Showing {Math.min(filteredLogistics.length, 25)} of {filteredLogistics.length}
                  </span>
                </div>
                {filteredLogistics.length === 0 ? (
                  <p className="empty">No units match that filter.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="dtable stack">
                      <thead>
                        <tr>
                          <th>Unit</th>
                          <th>Ward</th>
                          <th className="n">Voters</th>
                          <th>Route</th>
                          <th>Risk</th>
                          <th>Why</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLogistics.slice(0, 25).map((item) => (
                          <tr key={item.id}>
                            <td className="num nowrap" style={{ fontWeight: 600 }}>
                              {item.pu_id}
                            </td>
                            <td className="mute nowrap">{item.ward}</td>
                            <td className="n" data-l="Voters">
                              {item.registered_voters.toLocaleString()}
                            </td>
                            <td className="full">
                              {item.distance_km} km by {item.vehicle} · {item.settlement}
                            </td>
                            <td>
                              <span className={`sev ${item.label === 'high_delay_risk' ? 'sev-critical' : 'sev-high'}`}>
                                {item.label === 'high_delay_risk' ? 'High' : 'Watch'}{' '}
                                {(item.confidence * 100).toFixed(0)}%
                              </span>
                            </td>
                            <td className="full mute">{item.explanation}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'anomalies' && (
            <section className="panel">
              <div className="panel-head">
                <h2>Result sheets for review</h2>
                <span className="sub">
                  Showing {Math.min(filteredAnomalies.length, 25)} of {filteredAnomalies.length}
                </span>
              </div>
              <div className="callout callout-warn" style={{ margin: 12 }}>
                Every flag needs a person to review it. Ordinary explanations are listed first, and
                PO-Pulse never alleges fraud or declares results.
              </div>
              {filteredAnomalies.length === 0 ? (
                <p className="empty">No flags match that filter.</p>
              ) : (
                filteredAnomalies.slice(0, 25).map((a) => (
                  <div key={a.id} className="list-row">
                    <div className="row-top">
                      <div className="row-tags">
                        <span className="num" style={{ fontWeight: 700 }}>
                          {a.pu_id}
                        </span>
                        <span className="tag">{a.label.replace(/_/g, ' ')}</span>
                      </div>
                      <span className="mute" style={{ fontSize: 13 }}>
                        Confidence {(a.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <p style={{ fontWeight: 600 }}>{a.explanation}</p>
                    <div style={{ fontSize: 13, color: 'var(--mute)' }}>Check these first</div>
                    <ul>
                      {a.benign_explanations.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'codes' && session.role === 'RATECH' && (
            <section className="panel">
              <div className="panel-head">
                <h2>Issue Polling Unit Access Code</h2>
                <span className="sub">
                  Generate a PO Election Day code for any unit in {scopeAllWards ? 'the LGA' : session.wardCode}
                </span>
              </div>
              <div className="panel-body">
                <input
                  type="search"
                  className="input"
                  value={codeUnitFilter}
                  onChange={(e) => setCodeUnitFilter(e.target.value)}
                  placeholder="Search by PU ID, ward or LGA…"
                />
                {codeError && (
                  <div className="callout callout-err" role="alert">
                    {codeError}
                  </div>
                )}
                {issuedCodeBanner && (
                  <div className="callout callout-info" role="status">
                    Issued code for <b>{issuedCodeBanner.pu_id}</b>:{' '}
                    <span className="mono" style={{ fontWeight: 700, fontSize: 15 }}>
                      {issuedCodeBanner.code}
                    </span>{' '}
                    — give this to the Presiding Officer to unlock <code>/field</code> or{' '}
                    <code>/election-day</code>.
                  </div>
                )}
              </div>
              {scopedWardUnits.length === 0 ? (
                <p className="empty">No polling units loaded for this filter.</p>
              ) : (
                <div className="table-wrap">
                  <table className="dtable stack">
                    <thead>
                      <tr>
                        <th>Unit</th>
                        <th>Ward</th>
                        <th>LGA / State</th>
                        <th>Network</th>
                        <th className="n">Voters</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scopedWardUnits.slice(0, 30).map((u) => (
                        <tr key={u.pu_id}>
                          <td className="num nowrap" style={{ fontWeight: 600 }}>
                            {u.pu_id}
                          </td>
                          <td className="mute nowrap">{u.ward}</td>
                          <td className="mute">
                            {u.lga}, {u.state}
                          </td>
                          <td>
                            <span className="tag">{u.network_coverage}</span>
                          </td>
                          <td className="n">{u.registered_voters.toLocaleString()}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={issuingPuId === u.pu_id}
                              onClick={() => handleIssuePuCode(u)}
                            >
                              <KeyRound size={14} aria-hidden="true" />{' '}
                              {issuingPuId === u.pu_id ? 'Issuing…' : 'Issue PO code'}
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

          {activeTab === 'manual' && (
            <section className="panel">
              <div className="panel-head">
                <h2>INEC Operational Manual</h2>
                <span className="sub">Synced from /v1/manual ({filteredManual.length} topics)</span>
              </div>
              <div className="panel-body">
                <input
                  type="search"
                  className="input"
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  placeholder="Search BVAS, Form EC8A, power, queue, accreditation…"
                />
                {filteredManual.length === 0 ? (
                  <p className="empty">No manual entries match that search.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {filteredManual.map((entry) => (
                      <details
                        key={entry.id}
                        style={{
                          border: '1px solid var(--rule)',
                          borderRadius: 6,
                          padding: '10px 14px',
                        }}
                      >
                        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
                          {entry.title}{' '}
                          <span className="tag" style={{ marginLeft: 8 }}>
                            {entry.channel}
                          </span>
                        </summary>
                        <ol style={{ margin: '10px 0 6px', paddingLeft: 20, fontSize: 14 }}>
                          {entry.self_fix_steps.map((s, idx) => (
                            <li key={idx} style={{ marginBottom: 4 }}>
                              {s}
                            </li>
                          ))}
                        </ol>
                        <div className="mute" style={{ fontSize: 12 }}>
                          Category: {entry.category} · Issue code: {entry.issue_code}
                        </div>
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
