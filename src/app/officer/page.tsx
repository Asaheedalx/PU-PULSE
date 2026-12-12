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
  Menu,
  Plus,
  Send,
  Wifi,
  WifiOff,
  X,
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
const GATEWAY_CACHE_KEY = 'pupulse_cached_gateway_v1';
const DEFAULT_GATEWAY_NUMBER =
  process.env.NEXT_PUBLIC_SMS_GATEWAY_NUMBER || '+2348167022896';

interface OfficerSession {
  pu_id: string;
  code?: string;
  pu?: PollingUnit | null;
}

type OutboxDraft = OfflineTriageOutput & {
  saved_at?: string;
  sent_at?: string;
};

interface OfficerTurn {
  id: string;
  query: string;
  aiAnswer?: string;
  result?: OfflineTriageOutput;
  loading?: boolean;
}

const OFFICER_STARTERS = [
  'BVAS screen froze and reboot failed',
  'BVAS fingerprint scanner is not capturing voters',
  'Missing ballot papers or result sheet EC8A',
  'Voter came with downloadable PVC copy',
];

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
  const [gatewayNumber, setGatewayNumber] = useState<string>(DEFAULT_GATEWAY_NUMBER);
  const [selState, setSelState] = useState('');
  const [selLga, setSelLga] = useState('');
  const [selWard, setSelWard] = useState('');
  const [selPuId, setSelPuId] = useState('');
  const [puCode, setPuCode] = useState('');
  const [activating, setActivating] = useState(false);
  const [officerError, setOfficerError] = useState('');

  // Gemini-style conversation thread + pinned bottom input
  const [questionText, setQuestionText] = useState('');
  const [askError, setAskError] = useState('');
  const [thread, setThread] = useState<OfficerTurn[]>([]);
  const [outbox, setOutbox] = useState<OutboxDraft[]>([]);
  const [guideSearch, setGuideSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [desktopSmsNoticeId, setDesktopSmsNoticeId] = useState<string | null>(null);

  // Collapsible sidebar state
  const [sideTab, setSideTab] = useState<'guide' | 'drafts'>('guide');
  const [desktopSideCollapsed, setDesktopSideCollapsed] = useState(false);
  const [mobileSideOpen, setMobileSideOpen] = useState(false);

  const [aiReady, setAiReady] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread, isChecking]);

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

    const cachedGateway = localStorage.getItem(GATEWAY_CACHE_KEY);
    if (cachedGateway) setGatewayNumber(cachedGateway);

    fetch('/v1/config/gateway')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data?.gateway_number === 'string' && data.gateway_number.trim()) {
          setGatewayNumber(data.gateway_number.trim());
          localStorage.setItem(GATEWAY_CACHE_KEY, data.gateway_number.trim());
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
    (session?.pu_id
      ? pus.find((u) => u.pu_id.toUpperCase() === session.pu_id.toUpperCase())
      : null) ||
    session?.pu ||
    null;

  function saveSession(next: OfficerSession) {
    setSession(next);
    localStorage.setItem(ELECTION_SESSION_KEY, JSON.stringify(next));
  }

  function handleSignOut() {
    const promptMsg = isOnline
      ? 'Exit this Polling Unit? You will need your PU Access Code to sign back in.'
      : 'You are currently OFFLINE. If you exit now, you will need an internet connection to re-verify your PU Access Code. Are you sure you want to exit?';
    if (!window.confirm(promptMsg)) return;

    setSession(null);
    setThread([]);
    setAskError('');
    setQuestionText('');
    setPuCode('');
    setOfficerError('');
    setMobileSideOpen(false);
    localStorage.removeItem(ELECTION_SESSION_KEY);
  }

  function toggleSidebar() {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setMobileSideOpen((v) => !v);
    } else {
      setDesktopSideCollapsed((v) => !v);
    }
  }

  function openDraftsSidebar() {
    setSideTab('drafts');
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setMobileSideOpen(true);
    } else {
      setDesktopSideCollapsed(false);
    }
  }

  function removeDraft(id: string) {
    const updated = outbox.filter((item) => item.id !== id);
    setOutbox(updated);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(updated));
  }

  function markDraftSent(id: string) {
    const now = new Date().toISOString();
    const updated = outbox.map((item) =>
      item.id === id ? { ...item, sent_at: now } : item
    );
    setOutbox(updated);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(updated));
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

    if (!selState || !selLga || !selWard || !selPuId) {
      setOfficerError('Select your State, LGA, Ward, and Polling Unit before entering your access code.');
      return;
    }

    const normalizedCode = puCode.trim().toUpperCase();
    if (!normalizedCode) {
      setOfficerError('Enter the mandatory PU Access Code issued by your Ward RATECH.');
      return;
    }

    setActivating(true);
    try {
      const res = await fetch('/v1/field/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: normalizedCode,
          expected_role: 'PO',
          expected_scope_id: selPuId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOfficerError(
          data?.error?.message || 'This access code is not valid for the selected Polling Unit.'
        );
        return;
      }

      if (
        data?.activation?.role !== 'PO' ||
        String(data?.activation?.scope_id || '').toUpperCase() !== selPuId.toUpperCase()
      ) {
        setOfficerError('This access code is not valid for the selected Polling Unit.');
        return;
      }

      if (Array.isArray(data?.manual) && data.manual.length > 0) {
        setManualItems(data.manual);
        localStorage.setItem(MANUAL_CACHE_KEY, JSON.stringify(data.manual));
      }

      if (navigator.storage?.persist) {
        navigator.storage.persist().catch(() => {});
      }

      const matchedPu =
        data.polling_unit ||
        pus.find((u) => u.pu_id.toUpperCase() === selPuId.toUpperCase()) ||
        null;

      saveSession({
        pu_id: data.activation.scope_id,
        code: data.activation.code || normalizedCode,
        pu: matchedPu,
      });
    } catch {
      setOfficerError(
        'Internet connection is required once at the Ward/RAC to verify your PU Access Code. Once activated, this device stays signed in and works 100% offline all Election Day.'
      );
    } finally {
      setActivating(false);
    }
  }

  async function handleReport(
    overrideText?: string,
    manualOverride?: CommandChannel,
    existingTurnId?: string
  ) {
    if (!session || isChecking) return;
    const cleaned = (overrideText ?? questionText).trim();
    if (cleaned.length < 6) {
      setAskError('Please describe the polling unit issue clearly (at least 6 characters).');
      return;
    }

    setIsChecking(true);
    setAskError('');
    setDesktopSmsNoticeId(null);

    const turnId = existingTurnId || `turn-${Date.now()}`;
    if (!existingTurnId) {
      setQuestionText('');
      setThread((prev) => [...prev, { id: turnId, query: cleaned, loading: true }]);
    } else {
      setThread((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, loading: true } : t))
      );
    }

    try {
      let nextAiAnswer = '';
      if (isOnline && !manualOverride) {
        try {
          const askRes = await fetch('/v1/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: cleaned, role: 'officer' }),
          });
          if (askRes.ok) {
            const askData = await askRes.json();
            if (askData?.answer) nextAiAnswer = askData.answer;
          }
        } catch {}
      }

      let neuralHit: { item: GuideItem; score: number } | null = null;
      if (!manualOverride && aiReady) {
        try {
          neuralHit = await neuralMatchManual(cleaned, OFFLINE_INEC_GUIDE);
        } catch {}
      }

      const baseOutput = await runOfflineTriage(
        neuralHit ? `${cleaned} ${neuralHit.item.title}` : cleaned,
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

      setThread((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? {
                ...t,
                aiAnswer: nextAiAnswer || t.aiAnswer,
                result: output,
                loading: false,
              }
            : t
        )
      );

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

  /* ---------------- 1. LOCATION + MANDATORY PU ACCESS CODE GATE ---------------- */
  if (!session) {
    return (
      <main className="authpage">
        <div className="authcard authcard-wide" style={{ maxWidth: 560 }}>
          <div className="head">
            <Brand />
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="status-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <i className={`dot ${isOnline ? '' : 'dot-warn'}`} />
                {isOnline ? 'Online' : 'Offline'}
              </span>
              <span className="status-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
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
              <h1>Activate your polling unit</h1>
              <p className="lede" style={{ marginTop: 6 }}>
                Select your assigned Polling Unit and enter the mandatory PU Access Code issued by
                your Ward RATECH while online at the RAC. Once activated, this device stays signed
                in and works 100% offline all Election Day.
              </p>
            </div>

            <form onSubmit={handleOfficerEnter} className="form-grid">
              <div className="form-row">
                <div>
                  <label htmlFor="activation-state" className="field-label">State (Required)</label>
                  <select
                    id="activation-state"
                    className="select"
                    required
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
                  <label htmlFor="activation-lga" className="field-label">LGA (Required)</label>
                  <select
                    id="activation-lga"
                    className="select"
                    required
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
                  <label htmlFor="activation-ward" className="field-label">Ward (Required)</label>
                  <select
                    id="activation-ward"
                    className="select"
                    required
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
                  <label htmlFor="activation-pu" className="field-label">Polling unit (Required)</label>
                  <select
                    id="activation-pu"
                    className="select"
                    required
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
                  Polling Unit Access Code (Required)
                </label>
                <input
                  id="pu-access-code"
                  type="text"
                  required
                  value={puCode}
                  onChange={(e) => setPuCode(e.target.value)}
                  placeholder="PU-SIM00002-2027"
                  autoComplete="off"
                  spellCheck={false}
                  className="input input-code"
                />
                <p className="field-hint">
                  Shared by the PO &amp; APOs assigned to this unit. Must match the Polling Unit
                  selected above.
                </p>
              </div>

              {officerError && (
                <div className="callout callout-err" role="alert">
                  {officerError}
                </div>
              )}

              <button
                type="submit"
                disabled={activating || !selPuId || !puCode.trim()}
                className="btn btn-block btn-green"
              >
                {activating ? 'Verifying access code…' : 'Verify & enter polling unit'}
              </button>
            </form>

            <div style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
              <div className="mute" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'center' }}>
                Hackathon Evaluation Shortcut
              </div>
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={() => {
                  const demoPu = pus.find((u) => u.pu_id.toUpperCase() === 'SIM-00002') || null;
                  saveSession({ pu_id: 'SIM-00002', code: 'PU-SIM00002-2027', pu: demoPu });
                }}
              >
                Demo Officer (SIM-00002 · Benue L1-W1)
              </button>
            </div>
          </div>

          <div className="foot">
            <span>Independent #AI4Elections prototype (synthetic data only). Not an official INEC portal.</span>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- 2. GEMINI-STYLE ELECTION DAY WORKSPACE ---------------- */
  return (
    <main className="chat-shell">
      {mobileSideOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMobileSideOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* COLLAPSIBLE LEFT SIDEBAR: PU CONTEXT, REFERENCE GUIDE & SMS DRAFTS */}
      <aside
        className={`chat-side ${desktopSideCollapsed ? 'collapsed' : ''} ${
          mobileSideOpen ? 'open' : ''
        }`}
        aria-label="Officer reference and drafts sidebar"
      >
        <div className="chat-side-head">
          <Brand />
          <button
            type="button"
            className="icon-btn chat-side-close"
            onClick={() => setMobileSideOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="chat-side-body">
          {/* Compact Unit Summary Card */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid var(--rule)',
              borderRadius: 10,
              padding: '10px 12px',
              display: 'grid',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span className="mono" style={{ fontWeight: 700, fontSize: 14, color: '#1d5c3d' }}>
                {session.pu_id}
              </span>
              <span style={{ fontSize: 11, color: 'var(--mute)' }}>
                {activePu ? (activePu.settlement === 'rural' ? 'Rural' : 'Urban') : 'Active PU'}
              </span>
            </div>
            {activePu && (
              <>
                <div style={{ fontSize: 12, color: 'var(--mute)' }}>
                  {activePu.state} → {activePu.lga} → {activePu.ward}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 6,
                    borderTop: '1px solid var(--rule)',
                    paddingTop: 6,
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{activePu.registered_voters.toLocaleString()}</div>
                    <div style={{ fontSize: 11, color: 'var(--mute)' }}>Voters</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {activePu.network_coverage === 'none' ? 'None' : activePu.network_coverage}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--mute)' }}>Network</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700 }}>{activePu.distance_to_lga_hq_km} km</div>
                    <div style={{ fontSize: 11, color: 'var(--mute)' }}>To LGA</div>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            className="btn btn-green btn-sm btn-block"
            style={{ borderRadius: 10 }}
            onClick={() => {
              setThread([]);
              setAskError('');
              setQuestionText('');
              setMobileSideOpen(false);
            }}
          >
            <Plus size={15} aria-hidden="true" /> New issue check
          </button>

          {/* Sidebar Tabs: Reference Guide | SMS Drafts */}
          <div
            className="seg"
            role="group"
            aria-label="Sidebar panel tabs"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              width: '100%',
              borderRadius: 8,
              overflow: 'hidden',
              borderColor: 'var(--rule)',
            }}
          >
            <button
              type="button"
              aria-pressed={sideTab === 'guide'}
              onClick={() => setSideTab('guide')}
              style={{ width: '100%', justifyContent: 'center', fontSize: 12, padding: '6px 8px', minHeight: 34 }}
            >
              <BookOpen size={13} aria-hidden="true" /> Guide
            </button>
            <button
              type="button"
              aria-pressed={sideTab === 'drafts'}
              onClick={() => setSideTab('drafts')}
              style={{ width: '100%', justifyContent: 'center', fontSize: 12, padding: '6px 8px', minHeight: 34 }}
            >
              <Send size={13} aria-hidden="true" /> Drafts ({outbox.length})
            </button>
          </div>

          {sideTab === 'guide' ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <input
                type="search"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder="Search BVAS, ballot, EC8A…"
                className="input"
                style={{ borderRadius: 8, minHeight: 38, fontSize: 13, padding: '6px 10px' }}
              />
              {filteredGuide.length === 0 ? (
                <p style={{ fontSize: 12, color: 'var(--mute)', textAlign: 'center', padding: 12 }}>
                  No topic matches that search.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 6 }}>
                  {filteredGuide.slice(0, 25).map((item) => (
                    <details
                      key={item.id}
                      style={{
                        background: '#ffffff',
                        border: '1px solid var(--rule)',
                        borderRadius: 8,
                        padding: '8px 10px',
                        fontSize: 13,
                      }}
                    >
                      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                        {item.title}
                      </summary>
                      <ol style={{ margin: '8px 0 2px', paddingLeft: 18, color: 'var(--mute)', fontSize: 12 }}>
                        {item.self_fix_steps.map((step, i) => (
                          <li key={i} style={{ marginBottom: 3 }}>{step}</li>
                        ))}
                      </ol>
                    </details>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--mute)' }}>
                Saved locally. Nothing sends automatically — send via 2G SMS only if unresolved.
                <div className="mono" style={{ marginTop: 4, fontWeight: 600, color: 'var(--ink)' }}>
                  <Clock size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: -1 }} />{' '}
                  Gateway: {gatewayNumber}
                </div>
              </div>

              {outbox.length === 0 ? (
                <p style={{ fontSize: 12, color: 'var(--mute)', textAlign: 'center', padding: '16px 6px' }}>
                  No SMS drafts saved yet.
                </p>
              ) : (
                outbox.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      background: '#ffffff',
                      border: '1px solid var(--rule)',
                      borderRadius: 8,
                      padding: 10,
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div className="mono" style={{ fontSize: 12, fontWeight: 700 }}>
                        {item.channel} · {item.issue_code}
                      </div>
                      {item.sent_at ? (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#1d5c3d',
                            background: '#e9f2ec',
                            border: '1px solid #b8d3c1',
                            borderRadius: 999,
                            padding: '2px 8px',
                          }}
                        >
                          Sent · {formatDraftDateTime(item.sent_at)}
                        </span>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--mute)' }}>
                          Draft · {formatDraftDateTime(item.saved_at)}
                        </span>
                      )}
                    </div>

                    <div className="packet" style={{ fontSize: 11, borderRadius: 6 }}>
                      {item.sms_payload}
                    </div>

                    {desktopSmsNoticeId === item.id && (
                      <div className="callout callout-warn" style={{ fontSize: 11, padding: '6px 8px', borderRadius: 6 }}>
                        <strong>Desktop detected:</strong> Copied to clipboard. Paste in PU-Pulse
                        Ward → Simulate SMS or open on a phone.
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <a
                        href={buildSmsHref(gatewayNumber, item.sms_payload)}
                        onClick={(e) => handleOpenSmsClick(e, item.id, item.sms_payload)}
                        className="btn btn-green btn-sm"
                        style={{ borderRadius: 8, fontSize: 12, padding: '6px 8px', minHeight: 34 }}
                      >
                        <Send size={12} aria-hidden="true" /> Open SMS
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopySms(item.id, item.sms_payload)}
                        className="btn btn-outline btn-sm"
                        style={{ borderRadius: 8, fontSize: 12, padding: '6px 8px', minHeight: 34 }}
                      >
                        <Copy size={12} aria-hidden="true" />
                        {copiedId === item.id ? 'Copied!' : 'Copy'}
                      </button>
                    </div>

                    {!item.sent_at && (
                      <button
                        type="button"
                        onClick={() => markDraftSent(item.id)}
                        className="btn btn-outline btn-sm"
                        style={{
                          width: '100%',
                          fontSize: 11,
                          minHeight: 30,
                          borderRadius: 8,
                          color: '#1d5c3d',
                          borderColor: '#b8d3c1',
                        }}
                      >
                        <CheckCircle2 size={13} aria-hidden="true" /> Mark as Sent via 2G SMS
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeDraft(item.id)}
                      className="btn btn-quiet btn-sm"
                      style={{ width: '100%', fontSize: 11, minHeight: 30, color: 'var(--mute)' }}
                    >
                      <CheckCircle2 size={13} aria-hidden="true" /> Resolved on-site (remove)
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="chat-side-foot">
          <button
            type="button"
            className="btn btn-outline btn-sm btn-block"
            style={{ borderRadius: 8, color: 'var(--red)', borderColor: 'var(--rule)' }}
            onClick={handleSignOut}
          >
            <LogOut size={14} aria-hidden="true" /> Exit Polling Unit
          </button>
        </div>
      </aside>

      {/* MAIN FULL-HEIGHT ISSUE ASSISTANT */}
      <div className="chat-main">
        <header className="chat-top">
          <div className="chat-top-left">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleSidebar}
              aria-label="Toggle guide and drafts sidebar"
              title="Toggle guide and drafts sidebar"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <div style={{ minWidth: 0 }}>
              <div className="chat-top-title">PU-Pulse Officer · {session.pu_id}</div>
              <div className="chat-top-sub">
                {activePu ? `${activePu.lga} · ${activePu.ward}` : 'Offline Election-Day Assistant'}
              </div>
            </div>
          </div>

          <div className="chat-top-right">
            <span className={`pill-chip ${isOnline ? 'ok' : 'warn'}`} role="status" aria-live="polite">
              {isOnline ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
              {isOnline ? 'Online' : 'Offline · 2G'}
            </span>
            <span className={`pill-chip hide-xs ${aiReady ? 'ok' : 'warn'}`}>
              <Cpu size={12} aria-hidden="true" />
              {aiReady ? 'AI ready' : 'Loading AI'}
            </span>
            <button
              type="button"
              onClick={openDraftsSidebar}
              className="pill-chip"
              style={{
                cursor: 'pointer',
                background: outbox.length > 0 ? '#1d5c3d' : '#f4f6f3',
                color: outbox.length > 0 ? '#ffffff' : 'var(--ink)',
                borderColor: outbox.length > 0 ? '#1d5c3d' : 'var(--rule)',
              }}
              title="View saved SMS drafts"
            >
              <Send size={12} aria-hidden="true" /> Drafts: {outbox.length}
            </button>
          </div>
        </header>

        {/* SCROLLABLE TOP-TO-BOTTOM ISSUE FEED */}
        <div className="chat-feed">
          <div className="chat-feed-in">
            {thread.length === 0 ? (
              <div className="chat-empty">
                <Brand />
                <h1 style={{ fontSize: 'clamp(20px, 3vw, 26px)', fontWeight: 700 }}>
                  Polling Unit {session.pu_id} Ready
                </h1>
                <p className="mute" style={{ maxWidth: 480, fontSize: 14 }}>
                  Describe any BVAS, accreditation, or polling unit issue below in English or
                  Nigerian Pidgin. Try the on-site steps first — escalate via 2G SMS only if
                  unresolved.
                </p>
                <div className="chat-starters">
                  {OFFICER_STARTERS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="chat-starter-chip"
                      onClick={() => handleReport(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              thread.map((turn) => (
                <React.Fragment key={turn.id}>
                  <div className="chat-bubble-user">{turn.query}</div>

                  {turn.loading ? (
                    <div className="chat-bubble-ai" style={{ color: 'var(--mute)' }}>
                      Checking offline INEC procedures…
                    </div>
                  ) : turn.result ? (
                    <div
                      className="chat-bubble-ai"
                      style={{ display: 'grid', gap: 12, whiteSpace: 'normal' }}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 15, color: '#1d5c3d' }}>
                          {turn.result.channel === 'SELF_RESOLVE'
                            ? 'Handle On-Site (No SMS Needed)'
                            : `Escalate to: ${channelLabel(turn.result.channel)}`}
                        </span>
                        <span className={severityClass(turn.result.severity)}>
                          Urgency: {severityLabel(turn.result.severity)}
                        </span>
                      </div>

                      {turn.result.label === 'needs_review' && (
                        <div className="callout callout-warn" style={{ display: 'grid', gap: 8, borderRadius: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                            <AlertTriangle size={15} aria-hidden="true" />
                            Choose who should handle this:
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => handleReport(turn.query, 'RATECH', turn.id)}
                              className="btn btn-outline btn-sm"
                              style={{ borderRadius: 8 }}
                            >
                              RATECH (BVAS Tech)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReport(turn.query, 'SPO', turn.id)}
                              className="btn btn-outline btn-sm"
                              style={{ borderRadius: 8 }}
                            >
                              SPO (Materials / Conduct)
                            </button>
                          </div>
                        </div>
                      )}

                      <div
                        style={{
                          background: '#ffffff',
                          border: '1px solid var(--rule)',
                          borderRadius: 10,
                          padding: '10px 12px',
                          display: 'grid',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#1d5c3d', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Steps to try right now
                        </div>
                        {turn.aiAnswer ? (
                          <div style={{ fontSize: 14, whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                            {turn.aiAnswer}
                          </div>
                        ) : (
                          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4, fontSize: 14 }}>
                            {turn.result.self_fix_steps.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                        )}
                      </div>

                      {(turn.result.channel === 'RATECH' || turn.result.channel === 'SPO') && (
                        <div
                          style={{
                            background: '#ffffff',
                            border: '1px solid var(--rule)',
                            borderRadius: 10,
                            padding: '10px 12px',
                            display: 'grid',
                            gap: 8,
                          }}
                        >
                          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, fontSize: 12 }}>
                            <strong style={{ color: 'var(--ink)' }}>
                              Unresolved? Escalate via 2G SMS (Saved to Drafts)
                            </strong>
                            <span className="mono" style={{ color: 'var(--mute)' }}>
                              {turn.result.sms_payload.length}/160 chars
                            </span>
                          </div>
                          <p style={{ fontSize: 12, color: 'var(--mute)', margin: 0 }}>
                            Try the steps above first. Only tap <strong>Open SMS App</strong> if
                            still unresolved — nothing is sent automatically.
                          </p>
                          <div className="packet" style={{ fontSize: 12, borderRadius: 6 }}>
                            {turn.result.sms_payload}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--mute)' }}>
                            Official gateway: <strong className="mono">{gatewayNumber}</strong>
                          </div>

                          {desktopSmsNoticeId === turn.result.id && (
                            <div className="callout callout-warn" style={{ fontSize: 12, borderRadius: 6 }}>
                              <strong>Desktop browser detected:</strong> Signed SMS copied to
                              clipboard — paste into <strong>PU-Pulse Ward → Simulate SMS</strong> or
                              open <code>/officer</code> on a phone.
                            </div>
                          )}

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <a
                              href={buildSmsHref(gatewayNumber, turn.result.sms_payload)}
                              onClick={(e) =>
                                handleOpenSmsClick(e, turn.result!.id, turn.result!.sms_payload)
                              }
                              className="btn btn-green btn-sm"
                              style={{ borderRadius: 8 }}
                            >
                              <Send size={14} aria-hidden="true" /> Open SMS App
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopySms(turn.result!.id, turn.result!.sms_payload)
                              }
                              className="btn btn-outline btn-sm"
                              style={{ borderRadius: 8 }}
                            >
                              <Copy size={14} aria-hidden="true" />
                              {copiedId === turn.result.id ? 'Copied!' : 'Copy SMS'}
                            </button>
                          </div>

                          {outbox.find((d) => d.id === turn.result!.id)?.sent_at ? (
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: '#1d5c3d',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" /> Marked as Sent via 2G SMS
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => markDraftSent(turn.result!.id)}
                              className="btn btn-quiet btn-sm"
                              style={{
                                width: '100%',
                                fontSize: 12,
                                minHeight: 32,
                                color: '#1d5c3d',
                              }}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" /> I sent this SMS (mark as Sent)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : null}
                </React.Fragment>
              ))
            )}

            {askError && (
              <div className="callout callout-err" role="alert">
                {askError}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </div>

        {/* PINNED BOTTOM ISSUE COMPOSER (Always Anchored Like Gemini) */}
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            handleReport();
          }}
        >
          <div className="chat-composer-in">
            <div className="chat-input-box">
              <textarea
                id="election-day-issue"
                rows={1}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleReport();
                  }
                }}
                placeholder="Describe PU issue (English / Pidgin)…"
              />
              <button
                type="submit"
                disabled={isChecking || questionText.trim().length < 6}
                className="chat-send-btn"
              >
                <Send size={15} aria-hidden="true" />
                <span className="hide-xs">Check</span>
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--mute)', textAlign: 'center' }}>
              Works 100% offline · Open ☰ sidebar for INEC Reference Guide &amp; Saved SMS Drafts
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}