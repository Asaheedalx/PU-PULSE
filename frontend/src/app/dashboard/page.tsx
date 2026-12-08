'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, LogOut, Smartphone } from 'lucide-react';
import { Brand } from '@/components/Logo';
import {
  getAuthHeaders,
  getOperationsEndpoint,
  getStoredSession,
  isDemoMode,
} from '@/lib/api-client';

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
}

interface WardSession {
  role: 'SPO' | 'RATECH';
  wardCode: string;
}

const SESSION_KEY = 'populse_ward_session_v1';

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function sevLabel(sev: string): string {
  const s = sev.toUpperCase();
  if (s === 'C' || s === 'CRITICAL') return 'Critical';
  if (s === 'H' || s === 'HIGH') return 'High';
  if (s === 'M' || s === 'MEDIUM') return 'Medium';
  if (s === 'L' || s === 'LOW') return 'Low';
  return sev;
}

function sevClass(sev: string): string {
  const l = sevLabel(sev);
  if (l === 'Critical') return 'sev sev-critical';
  if (l === 'High') return 'sev sev-high';
  return 'sev';
}


export default function WardDashboardPage() {
  const [session, setSession] = useState<WardSession | null>(null);
  const [loginRole, setLoginRole] = useState<'SPO' | 'RATECH'>('RATECH');
  const [loginWard, setLoginWard] = useState('Benue L1-W1');
  const [loginPin, setLoginPin] = useState('');
  const [loginError, setLoginError] = useState('');

  const [scopeAllWards, setScopeAllWards] = useState(true);
  const [showAllRoles, setShowAllRoles] = useState(false);
  const [activeTab, setActiveTab] = useState<'sms' | 'logistics' | 'anomalies'>('sms');
  const [smsInput, setSmsInput] = useState('');
  const [smsError, setSmsError] = useState('');
  const [alerts, setAlerts] = useState<DecodedSmsAlert[]>([]);

  const [logistics, setLogistics] = useState<LogisticsItem[]>([]);
  const [highRiskCount, setHighRiskCount] = useState(0);

  const [anomalies, setAnomalies] = useState<AnomalyItem[]>([]);
  const [alertsPer1000, setAlertsPer1000] = useState(0);
  const [puFilter, setPuFilter] = useState('');
  const [selected, setSelected] = useState(0);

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

    const headers = getAuthHeaders();

    fetch(getOperationsEndpoint('/logistics/predict'), { headers })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.predictions)) {
          setLogistics(d.predictions);
          setHighRiskCount(d.high_delay_risk_count || 0);
        }
      })
      .catch(() => {});

    fetch(getOperationsEndpoint('/anomalies/explain'), { headers })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.flagged)) {
          setAnomalies(d.flagged);
          setAlertsPer1000(d.alerts_per_1000 || 0);
        }
      })
      .catch(() => {});
  }, []);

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

  function handleDemoLogin() {
    const demo: WardSession = { role: 'RATECH', wardCode: 'Benue L1-W1' };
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

    const res = await fetch(getOperationsEndpoint('/sms/ingest'), {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ sms: smsInput }),
    });
    const data = await res.json();

    if (!res.ok || !data.valid) {
      setSmsError(data.error || 'Invalid HMAC signature or packet format.');
      return;
    }

    setAlerts((prev) => [{ ...data.decoded, status: 'OPEN' }, ...prev]);
    setSelected(0);
    setSmsInput('');
  }

  function markDispatched(target: DecodedSmsAlert) {
    setAlerts((prev) => prev.map((a) => (a === target ? { ...a, status: 'DISPATCHED' } : a)));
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
                For SPO and RATECH supervisors provisioned by the RAC.
                {isDemoMode() && (
                  <>
                    {' '}Demo PIN: <span className="mono">2027</span>.
                  </>
                )}
              </p>
            </div>

            <form onSubmit={handleLogin} className="form-grid">
              <div>
                <span className="field-label" id="role-label">
                  Your role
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

            {isDemoMode() && (
              <button type="button" onClick={handleDemoLogin} className="btn btn-block btn-outline">
                Use demo: RATECH, Benue L1-W1
              </button>
            )}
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

  const visibleAlerts = showAllRoles
    ? alerts
    : alerts.filter((a) => a.channel === session.role || a.channel === 'NEEDS_REVIEW');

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

  const openCount = alerts.filter((a) => a.status === 'OPEN').length;
  const current = visibleAlerts[Math.min(selected, Math.max(visibleAlerts.length - 1, 0))];
  const topRisk = [...scopedLogistics]
    .filter((x) => x.label === 'high_delay_risk')
    .sort((a, b) => b.registered_voters * b.confidence - a.registered_voters * a.confidence)
    .slice(0, 6);
  const maxVoters = Math.max(1, ...topRisk.map((x) => x.registered_voters));

  const TABS = [
    { id: 'sms' as const, label: 'SMS queue', count: visibleAlerts.length },
    { id: 'logistics' as const, label: 'Logistics risk', count: highRiskCount },
    { id: 'anomalies' as const, label: 'Result review', count: anomalies.length },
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
              <div className="d">signature checked</div>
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
                  <span className="sub">
                    {showAllRoles ? 'RATECH and SPO' : `${session.role} queue`} · newest first ·{' '}
                    <button type="button" className="link" onClick={() => setShowAllRoles(!showAllRoles)}>
                      {showAllRoles ? `Only ${session.role}` : 'Show both'}
                    </button>
                  </span>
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
                      The signature is checked, then the alert is matched to the INEC issue and the
                      unit&apos;s voters.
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
                    No {showAllRoles ? '' : `${session.role} `}alerts yet. Prepare one in the{' '}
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
                            key={`${a.pu_id}-${a.timestamp_utc}-${idx}`}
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
                                <span className="ok-text">ACK sent</span>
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
                          ACK reply to the field
                        </div>
                        <div className="packet">{current.ack_sms}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => markDispatched(current)}
                        disabled={current.status === 'DISPATCHED'}
                        className="btn"
                      >
                        {current.status === 'DISPATCHED' ? 'ACK sent' : 'Dispatch and send ACK'}
                      </button>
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
        </div>
      </div>
    </main>
  );
}
