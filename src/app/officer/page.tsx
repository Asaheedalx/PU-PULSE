'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  KeyRound,
  Lock,
  LogOut,
  Send,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Brand } from '@/components/pu-pulse-logo';
import { loadOfflineNeuralModel, neuralMatchManual } from '@/lib/neural-triage';
import { CommandChannel, PollingUnit } from '@/lib/types';
import {
  GuideItem,
  OFFLINE_INEC_GUIDE,
  OfflineTriageOutput,
  runOfflineTriage,
} from '@/lib/offline-guide';

const PU_CACHE_KEY = 'pupulse_cached_pus_v1';
const MANUAL_CACHE_KEY = 'pupulse_cached_manual_v1';
const OUTBOX_KEY = 'pupulse_offline_outbox_v1';
const ELECTION_SESSION_KEY = 'pupulse_election_day_session_v1';
const GATEWAY_NUMBER =
  process.env.NEXT_PUBLIC_SMS_GATEWAY_NUMBER || '+2348167022896';

interface OfficerSession {
  pu_id: string;
}

type OutboxDraft = OfflineTriageOutput & {
  saved_at?: string;
};

function formatDraftDateTime(iso?: string) {
  if (!iso) return 'Saved earlier';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Saved earlier';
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

function channelLabel(channel: string) {
  if (channel === 'SELF_RESOLVE') return 'Handle on-site';
  if (channel === 'NEEDS_REVIEW') return 'Needs review';
  return channel;
}

function buildSmsHref(number: string, body: string) {
  const cleanNumber = number.replace(/[^\d+]/g, '');
  const isIos =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
  return `sms:${cleanNumber}${isIos ? '&' : '?'}body=${encodeURIComponent(body)}`;
}

export default function ElectionDayOfficerPage() {
  const [session, setSession] = useState<OfficerSession | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [manualItems, setManualItems] = useState<GuideItem[]>(OFFLINE_INEC_GUIDE);
  const [selState, setSelState] = useState('');
  const [selLga, setSelLga] = useState('');
  const [selWard, setSelWard] = useState('');
  const [selPuId, setSelPuId] = useState('');
  const [puCode, setPuCode] = useState('');
  const [officerError, setOfficerError] = useState('');

  const [questionText, setQuestionText] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [askError, setAskError] = useState('');
  const [result, setResult] = useState<OfflineTriageOutput | null>(null);
  const [outbox, setOutbox] = useState<OutboxDraft[]>([]);
  const [guideSearch, setGuideSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [desktopSmsNoticeId, setDesktopSmsNoticeId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'guide' | 'drafts'>('guide');

  const [aiReady, setAiReady] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const rightPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    if (navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }

    const savedSession = localStorage.getItem(ELECTION_SESSION_KEY);
    if (savedSession) {
      try {
        setSession(JSON.parse(savedSession));
      } catch {}
    }

    const savedOutbox = localStorage.getItem(OUTBOX_KEY);
    if (savedOutbox) {
      try {
        setOutbox(JSON.parse(savedOutbox));
      } catch {}
    }

    const cachedPUs = localStorage.getItem(PU_CACHE_KEY);
    if (cachedPUs) {
      try {
        setPus(JSON.parse(cachedPUs));
      } catch {}
    }

    const cachedManual = localStorage.getItem(MANUAL_CACHE_KEY);
    if (cachedManual) {
      try {
        const parsed = JSON.parse(cachedManual);
        if (Array.isArray(parsed) && parsed.length > 0) setManualItems(parsed);
      } catch {}
    }

    fetch('/v1/manual')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.items) && data.items.length > 0) {
          setManualItems(data.items);
          localStorage.setItem(MANUAL_CACHE_KEY, JSON.stringify(data.items));
        }
      })
      .catch(() => {});

    fetch('/v1/polling-units')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.units)) {
          setPus(data.units);
          localStorage.setItem(PU_CACHE_KEY, JSON.stringify(data.units));
        }
      })
      .catch(() => {});

    loadOfflineNeuralModel()
      .then(() => setAiReady(true))
      .catch(() => setAiReady(false));

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const states = useMemo(() => Array.from(new Set(pus.map((u) => u.state))).sort(), [pus]);
  const lgas = useMemo(
    () =>
      selState
        ? Array.from(new Set(pus.filter((u) => u.state === selState).map((u) => u.lga))).sort()
        : [],
    [pus, selState]
  );
  const wards = useMemo(
    () =>
      selLga
        ? Array.from(
            new Set(
              pus.filter((u) => u.state === selState && u.lga === selLga).map((u) => u.ward)
            )
          ).sort()
        : [],
    [pus, selState, selLga]
  );
  const wardPus = useMemo(
    () =>
      selWard
        ? pus.filter((u) => u.state === selState && u.lga === selLga && u.ward === selWard)
        : [],
    [pus, selState, selLga, selWard]
  );

  const activePu =
    session?.pu_id
      ? pus.find((u) => u.pu_id.toUpperCase() === session.pu_id.toUpperCase()) || null
      : null;

  function saveSession(next: OfficerSession) {
    setSession(next);
    localStorage.setItem(ELECTION_SESSION_KEY, JSON.stringify(next));
  }

  function handleSignOut() {
    setSession(null);
    setResult(null);
    setAiAnswer('');
    setAskError('');
    setQuestionText('');
    localStorage.removeItem(ELECTION_SESSION_KEY);
  }

  function removeDraft(id: string) {
    const updated = outbox.filter((item) => item.id !== id);
    setOutbox(updated);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(updated));
  }

  function jumpToDrafts() {
    setRightTab('drafts');
    setTimeout(() => {
      rightPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  function handleCopySms(id: string, payload: string) {
    navigator.clipboard?.writeText(payload).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
  }

  function handleOpenSmsClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    id: string,
    payload: string
  ) {
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    if (!isMobile) {
      e.preventDefault();
      navigator.clipboard?.writeText(payload).catch(() => {});
      setCopiedId(id);
      setDesktopSmsNoticeId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2500);
      return;
    }

    const confirmed = window.confirm(
      'Have you tried the on-site steps first? Tap OK to open your SMS app and escalate this alert to the Ward Desk.'
    );
    if (!confirmed) {
      e.preventDefault();
      return;
    }
    setDesktopSmsNoticeId(null);
  }

  async function handleOfficerEnter(e: React.FormEvent) {
    e.preventDefault();
    setOfficerError('');

    if (puCode.trim()) {
      try {
        const res = await fetch('/v1/field/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: puCode.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          setOfficerError(data?.error?.message || 'Invalid or revoked PU Access Code.');
          return;
        }
        saveSession({ pu_id: data.activation.scope_id });
        return;
      } catch {
        if (selPuId) {
          saveSession({ pu_id: selPuId });
          return;
        }
        setOfficerError('Offline: please select your State, LGA, Ward, and Polling Unit.');
        return;
      }
    }

    if (!selPuId) {
      setOfficerError('Select your State, LGA, Ward, and Polling Unit, or enter your PU Access Code.');
      return;
    }
    saveSession({ pu_id: selPuId });
  }

  async function handleReport(manualOverride?: CommandChannel) {
    const cleaned = questionText.trim();
    if (!session) return;
    if (cleaned.length < 6) {
      setAskError('Please describe the polling unit issue clearly (at least 6 characters).');
      return;
    }
    setIsChecking(true);
    setAiAnswer('');
    setAskError('');
    setDesktopSmsNoticeId(null);

    try {
      if (isOnline && !manualOverride) {
        try {
          const askRes = await fetch('/v1/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: questionText, role: 'officer' }),
          });
          if (askRes.ok) {
            const askData = await askRes.json();
            if (askData?.answer) setAiAnswer(askData.answer);
          }
        } catch {}
      }

      let neuralHit: { item: GuideItem; score: number } | null = null;
      if (!manualOverride && aiReady) {
        try {
          neuralHit = await neuralMatchManual(questionText, OFFLINE_INEC_GUIDE);
        } catch {}
      }

      const baseOutput = await runOfflineTriage(
        neuralHit ? `${questionText} ${neuralHit.item.title}` : questionText,
        activePu,
        manualOverride
      );

      const output: OfflineTriageOutput = neuralHit
        ? {
            ...baseOutput,
            channel: neuralHit.item.channel,
            issue_code: neuralHit.item.issue_code,
            severity: neuralHit.item.severity,
            confidence: Math.max(baseOutput.confidence, neuralHit.score),
            explanation: neuralHit.item.title,
            self_fix_steps: neuralHit.item.self_fix_steps,
            label: neuralHit.score >= 0.45 ? 'classified' : baseOutput.label,
          }
        : baseOutput;

      setResult(output);

      if (output.channel === 'RATECH' || output.channel === 'SPO') {
        const draft: OutboxDraft = { ...output, saved_at: new Date().toISOString() };
        const updatedOutbox = [draft, ...outbox];
        setOutbox(updatedOutbox);
        localStorage.setItem(OUTBOX_KEY, JSON.stringify(updatedOutbox));
      }
    } finally {
      setIsChecking(false);
    }
  }

  const filteredGuide = manualItems.filter(
    (g) =>
      g.title.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.category.toLowerCase().includes(guideSearch.toLowerCase())
  );

  /* ---------------- 1. POLLING UNIT ACTIVATION GATE ---------------- */
  if (!session) {
    return (
      <main className="authpage">
        <div className="authcard authcard-wide" style={{ maxWidth: 560 }}>
          <div className="head">
            <Brand />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="status-chip">
                <i className={`dot ${isOnline ? '' : 'dot-warn'}`} />
                {isOnline ? 'Online' : 'Offline'}
              </span>
              <span className="status-chip">
                <Cpu size={13} aria-hidden="true" />
                {aiReady ? 'Offline AI ready' : 'Loading AI'}
              </span>
            </div>
          </div>

          <div className="body">
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--green)', marginBottom: 4 }}>
                <Lock size={13} aria-hidden="true" /> PU-Pulse Officer · Offline Mode
              </div>
              <h1>Connect your polling unit</h1>
              <p className="lede" style={{ marginTop: 6 }}>
                Select your location or enter the PU Access Code issued by your Ward RATECH. Works
                100% offline once loaded.
              </p>
            </div>

            <form onSubmit={handleOfficerEnter} className="form-grid">
              <div className="form-row">
                <div>
                  <label htmlFor="activation-state" className="field-label">State</label>
                  <select
                    id="activation-state"
                    className="select"
                    value={selState}
                    onChange={(e) => {
                      setSelState(e.target.value);
                      setSelLga('');
                      setSelWard('');
                      setSelPuId('');
                    }}
                  >
                    <option value="">Select state…</option>
                    {states.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="activation-lga" className="field-label">LGA</label>
                  <select
                    id="activation-lga"
                    className="select"
                    value={selLga}
                    disabled={!selState}
                    onChange={(e) => {
                      setSelLga(e.target.value);
                      setSelWard('');
                      setSelPuId('');
                    }}
                  >
                    <option value="">Select LGA…</option>
                    {lgas.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div>
                  <label htmlFor="activation-ward" className="field-label">Ward</label>
                  <select
                    id="activation-ward"
                    className="select"
                    value={selWard}
                    disabled={!selLga}
                    onChange={(e) => {
                      setSelWard(e.target.value);
                      setSelPuId('');
                    }}
                  >
                    <option value="">Select ward…</option>
                    {wards.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="activation-pu" className="field-label">Polling unit</label>
                  <select
                    id="activation-pu"
                    className="select"
                    value={selPuId}
                    disabled={!selWard}
                    onChange={(e) => setSelPuId(e.target.value)}
                  >
                    <option value="">Select polling unit…</option>
                    {wardPus.map((u) => (
                      <option key={u.pu_id} value={u.pu_id}>
                        {u.pu_id} ({u.registered_voters} voters)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pu-access-code" className="field-label">
                  <KeyRound size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2 }} />{' '}
                  PU Access Code
                </label>
                <input
                  id="pu-access-code"
                  type="text"
                  value={puCode}
                  onChange={(e) => setPuCode(e.target.value)}
                  placeholder="PU-SIM00002-2027"
                  autoComplete="off"
                  spellCheck={false}
                  className="input input-code"
                />
                <p className="field-hint">Optional if you selected a polling unit above.</p>
              </div>

              {officerError && (
                <div className="callout callout-err" role="alert">
                  {officerError}
                </div>
              )}

              <div className="form-row">
                <button type="submit" className="btn btn-green" style={{ flex: 1 }}>
                  Enter polling unit
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => saveSession({ pu_id: 'SIM-00002' })}
                >
                  Demo officer (SIM-00002)
                </button>
              </div>
            </form>
          </div>

          <div className="foot">
            <span>Independent #AI4Elections prototype (synthetic data only). Not an official INEC portal.</span>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- 2. ELECTION DAY OFFICER WORKSPACE (SUNLIGHT-FIRST) ---------------- */
  return (
    <main className="fieldapp">
      <header className="f-head">
        <div className="f-head-in">
          <div>
            <Brand pulse="#5fd08f" />
            <div className="f-pu">{session.pu_id}</div>
            <div className="f-sub">
              {activePu
                ? `${activePu.state} → ${activePu.lga} → ${activePu.ward}`
                : 'Offline Polling Unit Companion'}
            </div>
          </div>

          <div className="f-head-actions">
            <button
              type="button"
              onClick={jumpToDrafts}
              className="f-head-link"
              style={{ background: 'none', border: '1px solid rgba(255,255,255,0.28)', borderRadius: 6, padding: '6px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Send size={14} aria-hidden="true" />
              Drafts: {outbox.length}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="f-head-link"
              style={{ background: 'none', border: '1px solid rgba(255,255,255,0.28)', borderRadius: 6, padding: '6px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <LogOut size={14} aria-hidden="true" /> Exit PU
            </button>
          </div>
        </div>
      </header>

      <div className={`f-conn ${isOnline ? 'on' : 'off'}`} role="status" aria-live="polite">
        <div className="f-conn-in">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {isOnline ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
            {isOnline ? 'Online' : 'Offline · 2G SMS works'}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Cpu size={14} aria-hidden="true" />
            {aiReady ? 'Offline AI ready' : 'Loading offline AI…'}
          </span>
        </div>
      </div>

      <div className="f-wrap">
        {/* LEFT COLUMN: PU Stats + Report Issue + Triage & 2G SMS */}
        <div className="f-col">
          {activePu && (
            <section className="f-card">
              <div className="f-card-head">
                <h2>
                  {activePu.settlement === 'rural' ? 'Rural' : 'Urban'} unit · {activePu.lga}
                </h2>
                <span className="f-label">{activePu.ward}</span>
              </div>
              <div className="f-stats">
                <div>
                  <b>{activePu.registered_voters.toLocaleString()}</b>
                  <span>registered</span>
                </div>
                <div>
                  <b>{activePu.network_coverage === 'none' ? 'None' : activePu.network_coverage}</b>
                  <span>usual network</span>
                </div>
                <div>
                  <b>{activePu.distance_to_lga_hq_km} km</b>
                  <span>to LGA HQ</span>
                </div>
              </div>
            </section>
          )}

          <section className="f-card">
            <div className="f-card-head">
              <h2>Report a polling unit issue</h2>
              <span className="f-label">Works offline</span>
            </div>
            <div className="f-card-body">
              <div>
                <label htmlFor="election-day-issue" className="field-label">
                  Describe your polling unit issue
                </label>
                <textarea
                  id="election-day-issue"
                  rows={3}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="e.g. BVAS screen froze and thumbprint is not scanning…"
                  className="textarea"
                />
                <p className="field-hint">English or Nigerian Pidgin. Include what you see on the device.</p>
              </div>

              <button
                type="button"
                onClick={() => handleReport()}
                disabled={isChecking || questionText.trim().length < 6}
                className="btn btn-lg btn-block"
              >
                {isChecking ? 'Analyzing procedure…' : 'Get steps & prepare support SMS'}
              </button>

              {askError && (
                <div className="callout callout-err" role="alert">
                  {askError}
                </div>
              )}
            </div>
          </section>

          {result && (
            <section className="f-card" aria-live="polite">
              <div className="f-card-head">
                <div>
                  <div className="f-label">
                    {result.channel === 'SELF_RESOLVE' ? 'Handle on-site' : 'Escalate to'}
                  </div>
                  <div className="f-route">{channelLabel(result.channel)}</div>
                </div>
                <span className={severityClass(result.severity)}>
                  {severityLabel(result.severity)}
                </span>
              </div>

              <div className="f-card-body">
                {result.label === 'needs_review' && (
                  <div className="callout callout-warn" style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <AlertTriangle size={16} aria-hidden="true" />
                      Choose who should handle this:
                    </div>
                    <div className="f-actions" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button
                        type="button"
                        onClick={() => handleReport('RATECH')}
                        className="btn btn-outline"
                      >
                        RATECH (BVAS Tech)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReport('SPO')}
                        className="btn btn-outline"
                      >
                        SPO (Materials / Conduct)
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <div className="f-label">Steps to try right now</div>
                  {aiAnswer ? (
                    <div style={{ fontSize: 15, whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                      {aiAnswer}
                    </div>
                  ) : (
                    <ol className="f-steps">
                      {result.self_fix_steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>
                  )}
                </div>

                {(result.channel === 'RATECH' || result.channel === 'SPO') && (
                  <>
                    <div>
                      <div className="f-label">
                        Unresolved? 2G SMS packet (saved to Drafts) · {result.sms_payload.length}/160 chars
                      </div>
                      <p className="f-note" style={{ marginBottom: 8 }}>
                        Try the steps above first. Only tap <strong>Open SMS App</strong> if still
                        unresolved — nothing is sent automatically.
                      </p>
                      <div className="packet">{result.sms_payload}</div>
                      <p className="f-note" style={{ marginTop: 6 }}>
                        Official gateway: <strong className="mono">{GATEWAY_NUMBER}</strong>
                      </p>
                    </div>

                    {desktopSmsNoticeId === result.id && (
                      <div className="callout callout-warn" style={{ fontSize: 13 }}>
                        <strong>Desktop browser detected:</strong> The signed packet has been{' '}
                        <strong>copied to your clipboard</strong> — paste it into{' '}
                        <strong>PU-Pulse Ward → Simulate SMS</strong> or open <code>/officer</code>{' '}
                        on a phone to send over 2G.
                      </div>
                    )}

                    <div className="f-actions">
                      <a
                        href={buildSmsHref(GATEWAY_NUMBER, result.sms_payload)}
                        onClick={(e) => handleOpenSmsClick(e, result.id, result.sms_payload)}
                        className="btn btn-lg"
                      >
                        <Send size={17} aria-hidden="true" /> Open SMS App
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopySms(result.id, result.sms_payload)}
                        className="btn btn-lg btn-outline"
                      >
                        <Copy size={17} aria-hidden="true" />
                        {copiedId === result.id ? 'Copied!' : 'Copy SMS'}
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="f-foot">
                <span>Confidence {(result.confidence * 100).toFixed(0)}%</span>
                <span>Human-in-the-loop required</span>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN: Tabbed Reference Guide & Saved SMS Drafts */}
        <div ref={rightPanelRef} className="f-col">
          <section className="f-card">
            <div className="f-card-head">
              <div className="seg" role="group" aria-label="Officer reference tabs" style={{ width: '100%' }}>
                <button
                  type="button"
                  aria-pressed={rightTab === 'guide'}
                  onClick={() => setRightTab('guide')}
                >
                  <BookOpen size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2, marginRight: 5 }} />
                  Reference guide
                </button>
                <button
                  type="button"
                  aria-pressed={rightTab === 'drafts'}
                  onClick={() => setRightTab('drafts')}
                >
                  <Send size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2, marginRight: 5 }} />
                  SMS drafts ({outbox.length})
                </button>
              </div>
            </div>

            {rightTab === 'guide' && (
              <>
                <div className="f-card-body" style={{ paddingBottom: 0 }}>
                  <label htmlFor="election-day-guide-search" className="field-label">
                    Search INEC reference guide
                  </label>
                  <input
                    id="election-day-guide-search"
                    type="search"
                    value={guideSearch}
                    onChange={(e) => setGuideSearch(e.target.value)}
                    placeholder="BVAS, accreditation, ballot, EC8A…"
                    className="input"
                  />
                </div>
                <div className="f-manual" style={{ marginTop: 12, borderTop: '1px solid #c9cdd2' }}>
                  {filteredGuide.length === 0 && (
                    <p className="f-card-body f-note">No topic matches that search.</p>
                  )}
                  {filteredGuide.slice(0, 25).map((item) => (
                    <details key={item.id}>
                      <summary>
                        <span>{item.title}</span>
                        <span className="ch">{channelLabel(item.channel)}</span>
                      </summary>
                      <ol>
                        {item.self_fix_steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </details>
                  ))}
                </div>
              </>
            )}

            {rightTab === 'drafts' && (
              <div className="f-card-body">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <p className="f-note" style={{ margin: 0 }}>
                    Saved locally. Nothing sends automatically — send only if unresolved.
                  </p>
                  <span className="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={12} aria-hidden="true" /> {GATEWAY_NUMBER}
                  </span>
                </div>

                {outbox.length === 0 ? (
                  <p className="f-note" style={{ textAlign: 'center', padding: '24px 0' }}>
                    No SMS drafts saved yet. Report an unresolved issue on the left to prepare a
                    signed 160-character SMS.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }} aria-live="polite">
                    {outbox.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          border: '1px solid #c9cdd2',
                          borderRadius: 6,
                          padding: 12,
                          display: 'grid',
                          gap: 8,
                          background: '#fafbf9',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div>
                            <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                              {item.channel} · {item.issue_code}
                            </div>
                            <div className="f-note">{formatDraftDateTime(item.saved_at)}</div>
                          </div>
                          <span className="tag">Draft</span>
                        </div>

                        <div className="packet" style={{ fontSize: 12 }}>
                          {item.sms_payload}
                        </div>

                        {desktopSmsNoticeId === item.id && (
                          <div className="callout callout-warn" style={{ fontSize: 12 }}>
                            <strong>Desktop browser detected:</strong> Copied to clipboard. Paste
                            into <strong>PU-Pulse Ward → Simulate SMS</strong> or open{' '}
                            <code>/officer</code> on a mobile phone.
                          </div>
                        )}

                        <div className="f-actions" style={{ gridTemplateColumns: '1fr 1fr' }}>
                          <a
                            href={buildSmsHref(GATEWAY_NUMBER, item.sms_payload)}
                            onClick={(e) => handleOpenSmsClick(e, item.id, item.sms_payload)}
                            className="btn btn-sm"
                          >
                            <Send size={14} aria-hidden="true" /> Open SMS
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopySms(item.id, item.sms_payload)}
                            className="btn btn-outline btn-sm"
                          >
                            <Copy size={14} aria-hidden="true" />
                            {copiedId === item.id ? 'Copied!' : 'Copy SMS'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeDraft(item.id)}
                          className="btn btn-quiet btn-sm"
                          style={{ width: '100%' }}
                        >
                          <CheckCircle2 size={14} aria-hidden="true" /> Resolved on-site (remove draft)
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
