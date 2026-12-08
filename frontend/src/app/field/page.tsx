'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Copy, MessageSquare, RefreshCw, Send, Sparkles, UserCheck } from 'lucide-react';
import { Brand } from '@/components/Logo';
import { CommandChannel, PollingUnit, SeverityLevel } from '@/lib/types';
import {
  GuideItem,
  OFFLINE_INEC_GUIDE,
  OfflineTriageOutput,
  runOfflineTriage,
} from '@/lib/offline-guide';
import { loadOfflineNeuralModel, neuralMatchManual } from '@/lib/neural-triage';
import {
  getAuthHeaders,
  getOperationsEndpoint,
  getStoredSession,
  isDemoMode,
  redeemActivationCode,
} from '@/lib/api-client';

const PU_CACHE_KEY = 'populse_cached_pus_v1';
const MANUAL_CACHE_KEY = 'pupulse_cached_manual_v1';
const OUTBOX_KEY = 'populse_offline_outbox_v1';
const LOCKED_PU_KEY = 'populse_locked_pu_v1';
const FIELD_USER_KEY = 'pupulse_field_session_v1';
const GATEWAY_NUMBER = '+2348000002027';

const QUICK_VOTER_TOPICS = [
  'What time does voting start and close?',
  'Can I vote with a photocopy or downloadable copy of my PVC?',
  'What happens if BVAS does not recognize my fingerprint?',
  'How do I fold and cast my ballot paper properly?',
  'Can I stay at the polling unit to watch the vote count?',
  'What assistance is available for elderly or visually impaired voters?',
];

const SEV_LABEL: Record<SeverityLevel, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface FieldAccount {
  email: string;
  name: string;
  role: 'VOTER' | 'TRAINEE';
}

function sevClass(sev: SeverityLevel): string {
  if (sev === 'CRITICAL') return 'sev sev-critical';
  if (sev === 'HIGH') return 'sev sev-high';
  return 'sev';
}

function channelLabel(ch: CommandChannel): string {
  if (ch === 'SELF_RESOLVE') return 'Fix on site';
  if (ch === 'NEEDS_REVIEW') return 'Needs review';
  return ch;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export default function FieldCopilotPage() {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [mode, setMode] = useState<'election' | 'training' | 'voter'>('election');

  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [manualItems, setManualItems] = useState<GuideItem[]>(OFFLINE_INEC_GUIDE);
  const [neuralStatus, setNeuralStatus] = useState<string>('Offline keyword engine ready');

  const [lockedPuId, setLockedPuId] = useState<string | null>(null);
  const [activationCodeInput, setActivationCodeInput] = useState<string>('');
  const [activating, setActivating] = useState<boolean>(false);
  const [lockError, setLockError] = useState<string>('');

  // Cascading State -> LGA -> Ward -> PU selector
  const [showCascade, setShowCascade] = useState<boolean>(false);
  const [selState, setSelState] = useState<string>('');
  const [selLga, setSelLga] = useState<string>('');
  const [selWard, setSelWard] = useState<string>('');
  const [selPu, setSelPu] = useState<string>('');

  // Triage + outbox state
  const [incidentText, setIncidentText] = useState<string>('');
  const [result, setResult] = useState<OfflineTriageOutput | null>(null);
  const [aiOfficerNote, setAiOfficerNote] = useState<string>('');
  const [outbox, setOutbox] = useState<OfflineTriageOutput[]>([]);
  const [guideSearch, setGuideSearch] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  // Multi-turn AI Chat state (Voter & Training)
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState<string>('');
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Optional Voter / Trainee account state
  const [account, setAccount] = useState<FieldAccount | null>(null);
  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [authName, setAuthName] = useState<string>('');
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authMsg, setAuthMsg] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [authBusy, setAuthBusy] = useState<boolean>(false);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const savedLock = localStorage.getItem(LOCKED_PU_KEY);
    if (savedLock) {
      setLockedPuId(savedLock);
    } else {
      const authSession = getStoredSession();
      if (authSession?.mapping?.puId) {
        setLockedPuId(authSession.mapping.puId);
        localStorage.setItem(LOCKED_PU_KEY, authSession.mapping.puId);
      }
    }

    const savedAccount = localStorage.getItem(FIELD_USER_KEY);
    if (savedAccount) {
      try {
        setAccount(JSON.parse(savedAccount));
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

    fetch(getOperationsEndpoint('/polling-units'), { headers: getAuthHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.units)) {
          setPus(data.units);
          localStorage.setItem(PU_CACHE_KEY, JSON.stringify(data.units));
        }
      })
      .catch(() => {});

    fetch('/v1/manual')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.items) && data.items.length > 0) {
          setManualItems(data.items);
          localStorage.setItem(MANUAL_CACHE_KEY, JSON.stringify(data.items));
        }
      })
      .catch(() => {});

    // Preload on-device offline neural model in the background
    loadOfflineNeuralModel((msg) => setNeuralStatus(msg)).catch(() => {
      setNeuralStatus('Offline keyword engine active');
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, chatLoading]);

  const states = useMemo(
    () => Array.from(new Set(pus.map((u) => u.state))).sort(),
    [pus]
  );
  const lgas = useMemo(
    () =>
      Array.from(new Set(pus.filter((u) => !selState || u.state === selState).map((u) => u.lga))).sort(),
    [pus, selState]
  );
  const wards = useMemo(
    () =>
      Array.from(
        new Set(
          pus
            .filter((u) => (!selState || u.state === selState) && (!selLga || u.lga === selLga))
            .map((u) => u.ward)
        )
      ).sort(),
    [pus, selState, selLga]
  );
  const wardPus = useMemo(
    () =>
      pus.filter(
        (u) =>
          (!selState || u.state === selState) &&
          (!selLga || u.lga === selLga) &&
          (!selWard || u.ward === selWard)
      ),
    [pus, selState, selLga, selWard]
  );

  const activePu =
    mode === 'election' && lockedPuId
      ? pus.find((u) => u.pu_id.toUpperCase() === lockedPuId.toUpperCase()) || null
      : null;

  async function handleRedeemActivationCode(e: React.FormEvent) {
    e.preventDefault();
    setLockError('');
    const code = activationCodeInput.trim().toUpperCase();
    if (!code) {
      setLockError('Enter your one-time Election Day activation code (e.g. PU-DEMO-0002 or PU-SIM00002-2027).');
      return;
    }
    setActivating(true);
    try {
      // First try Version B Next.js MongoDB activation endpoint
      try {
        const v1Res = await fetch('/v1/field/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        if (v1Res.ok) {
          const v1Data = await v1Res.json();
          const puId = v1Data?.polling_unit?.pu_id || v1Data?.activation?.scope_id;
          if (puId) {
            setLockedPuId(puId);
            localStorage.setItem(LOCKED_PU_KEY, puId);
            if (Array.isArray(v1Data.manual) && v1Data.manual.length > 0) {
              setManualItems(v1Data.manual);
              localStorage.setItem(MANUAL_CACHE_KEY, JSON.stringify(v1Data.manual));
            }
            setActivationCodeInput('');
            return;
          }
        }
      } catch {
        // Fall through to Express / Demo mode activation
      }

      const deviceId =
        typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 60) : 'field-pwa';
      const session = await redeemActivationCode(code, deviceId);
      const puId = session.mapping?.puId || 'SIM-00002';
      setLockedPuId(puId);
      localStorage.setItem(LOCKED_PU_KEY, puId);
      setActivationCodeInput('');
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Activation code redemption failed.');
    } finally {
      setActivating(false);
    }
  }

  function handleLockSelectedPu(puId: string) {
    if (!puId) return;
    setLockedPuId(puId);
    localStorage.setItem(LOCKED_PU_KEY, puId);
    setShowCascade(false);
  }

  function handleDemoLock() {
    setLockedPuId('SIM-00002');
    localStorage.setItem(LOCKED_PU_KEY, 'SIM-00002');
  }

  function handleUnlockPu() {
    setLockedPuId(null);
    localStorage.removeItem(LOCKED_PU_KEY);
  }

  async function handleTriage(manualOverride?: CommandChannel) {
    if (!incidentText.trim()) return;
    setAiOfficerNote('');
    let output = await runOfflineTriage(incidentText, activePu, manualOverride);

    // Blend on-device neural matching when keyword confidence is low
    if (!manualOverride && output.confidence < 0.65) {
      try {
        const neural = await neuralMatchManual(incidentText, manualItems);
        if (neural) {
          output = {
            ...output,
            channel: neural.item.channel,
            severity: neural.item.severity,
            issue_code: neural.item.issue_code,
            confidence: Math.max(output.confidence, Math.min(0.92, Number((neural.score + 0.25).toFixed(2)))),
            label:
              neural.item.channel === 'SELF_RESOLVE'
                ? 'self_resolve_sop'
                : `${neural.item.channel.toLowerCase()}_escalation`,
            explanation: `Offline Neural AI matched "${neural.item.title}" (similarity ${(neural.score * 100).toFixed(0)}%).`,
            self_fix_steps: neural.item.self_fix_steps,
            benign_explanations: neural.item.benign_explanations,
          };
        }
      } catch {
        // Keep keyword triage result
      }
    }

    setResult(output);

    if (mode === 'election' && output.channel !== 'SELF_RESOLVE') {
      const updatedOutbox = [output, ...outbox];
      setOutbox(updatedOutbox);
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(updatedOutbox));
    }

    // Optional online AI guidance enrichment
    if (isOnline) {
      fetch('/v1/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: incidentText,
          role: mode === 'election' ? 'officer' : mode === 'voter' ? 'voter' : 'trainee',
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.answer) setAiOfficerNote(String(d.answer));
        })
        .catch(() => {});
    }
  }

  async function handleSendChat(questionOverride?: string) {
    const q = (questionOverride ?? chatInput).trim();
    if (!q || chatLoading) return;
    const nextHistory: ChatMessage[] = [...chatHistory, { role: 'user', text: q }];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      if (isOnline) {
        const res = await fetch('/v1/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q,
            role: mode === 'voter' ? 'voter' : 'trainee',
            history: chatHistory.slice(-6),
          }),
        });
        const data = await res.json();
        if (res.ok && data.answer) {
          setChatHistory([...nextHistory, { role: 'assistant', text: String(data.answer) }]);
          return;
        }
      }

      // Offline / no-GEMINI_API_KEY fallback using on-device neural or keyword manual match
      const neural = await neuralMatchManual(q, manualItems).catch(() => null);
      if (neural) {
        const stepsText = neural.item.self_fix_steps.map((s, i) => `${i + 1}. ${s}`).join('\n');
        setChatHistory([
          ...nextHistory,
          {
            role: 'assistant',
            text: `[Offline Manual Match: ${neural.item.title}]\n${stepsText}`,
          },
        ]);
      } else {
        const fallback = await runOfflineTriage(q, null);
        const stepsText = fallback.self_fix_steps.map((s, i) => `${i + 1}. ${s}`).join('\n');
        setChatHistory([
          ...nextHistory,
          {
            role: 'assistant',
            text: `${fallback.explanation}\n${stepsText}`,
          },
        ]);
      }
    } catch {
      setChatHistory([
        ...nextHistory,
        {
          role: 'assistant',
          text: 'Unable to reach AI assistant right now. Use the offline INEC manual on the right.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  async function handleFieldAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthMsg('');
    setAuthBusy(true);
    try {
      if (authTab === 'forgot') {
        const res = await fetch('/v1/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authEmail.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(extractErrorMessage(data?.error, 'Password reset failed.'));
        } else {
          setAuthMsg(data.reset_url ? `Reset link: ${data.reset_url}` : data.message || 'Reset email sent.');
        }
        return;
      }

      const endpoint = authTab === 'register' ? '/v1/auth/register' : '/v1/auth/login';
      const payload =
        authTab === 'register'
          ? {
              name: authName.trim() || 'Civic User',
              email: authEmail.trim(),
              password: authPassword,
              role: mode === 'voter' ? 'VOTER' : 'TRAINEE',
            }
          : { email: authEmail.trim(), password: authPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(extractErrorMessage(data?.error, 'Authentication failed.'));
        return;
      }
      const nextAcc: FieldAccount = {
        email: data.user?.email || authEmail.trim(),
        name: data.user?.name || authName.trim() || 'Member',
        role: data.user?.role === 'VOTER' ? 'VOTER' : 'TRAINEE',
      };
      setAccount(nextAcc);
      localStorage.setItem(FIELD_USER_KEY, JSON.stringify(nextAcc));
      setAuthOpen(false);
      setAuthPassword('');
    } catch {
      setAuthError('Network error during authentication.');
    } finally {
      setAuthBusy(false);
    }
  }

  function handleDemoFieldAccount(role: 'VOTER' | 'TRAINEE') {
    const demo: FieldAccount = {
      email: role === 'VOTER' ? 'voter@pupulse.demo' : 'trainee@pupulse.demo',
      name: role === 'VOTER' ? 'Demo Voter' : 'Demo Ad-Hoc Trainee',
      role,
    };
    setAccount(demo);
    localStorage.setItem(FIELD_USER_KEY, JSON.stringify(demo));
    setAuthOpen(false);
  }

  async function syncOutbox() {
    if (!isOnline) return;
    const updated = [...outbox];
    for (let i = 0; i < updated.length; i++) {
      if (!updated[i].synced) {
        try {
          const res = await fetch(getOperationsEndpoint('/triage'), {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              text: `[SYNCED] ${updated[i].issue_code}: ${updated[i].explanation}`,
              pu_id: lockedPuId || 'SIM-00002',
            }),
          });
          if (res.ok) updated[i] = { ...updated[i], synced: true };
        } catch {}
      }
    }
    setOutbox(updated);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(updated));
  }

  const filteredGuide = manualItems.filter(
    (g) =>
      g.title.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.category.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.signals.some((s) => s.phrase.toLowerCase().includes(guideSearch.toLowerCase()))
  );

  const pendingCount = outbox.filter((o) => !o.synced).length;

  return (
    <main className="fieldapp">
      <header className="f-head">
        <div className="f-head-in">
          <div>
            <Brand pulse="#5fd08f" />
            {mode === 'election' && lockedPuId ? (
              <>
                <div className="f-pu">{lockedPuId}</div>
                <div className="f-sub">
                  {activePu
                    ? `${activePu.ward} · ${activePu.registered_voters.toLocaleString()} registered`
                    : 'Polling unit locked to this phone'}
                </div>
              </>
            ) : (
              <>
                <div className="f-pu">
                  {mode === 'voter'
                    ? 'Voter guide'
                    : mode === 'training'
                    ? 'Ad-hoc training'
                    : 'Not activated'}
                </div>
                <div className="f-sub">
                  {mode === 'voter'
                    ? 'Public civic Q&A and voting-day procedures'
                    : mode === 'training'
                    ? 'Practice with AI Q&A and the offline INEC manual'
                    : 'Enter your activation code or select a polling unit'}
                </div>
              </>
            )}
          </div>
          <div className="f-head-actions">
            <div className="seg" role="group" aria-label="Mode">
              <button
                type="button"
                aria-pressed={mode === 'election'}
                onClick={() => {
                  setMode('election');
                  setResult(null);
                }}
              >
                Election day
              </button>
              <button
                type="button"
                aria-pressed={mode === 'training'}
                onClick={() => {
                  setMode('training');
                  setResult(null);
                }}
              >
                Training
              </button>
              <button
                type="button"
                aria-pressed={mode === 'voter'}
                onClick={() => {
                  setMode('voter');
                  setResult(null);
                }}
              >
                Voter guide
              </button>
            </div>
            <Link href="/election-day" className="f-head-link">
              Officer portal
            </Link>
            <Link href="/dashboard" className="f-head-link">
              Ward desk
            </Link>
          </div>
        </div>
      </header>

      <div className={`f-conn ${isOnline ? 'on' : 'off'}`} role="status">
        <div className="f-conn-in">
          <span>
            {isOnline ? 'Online' : 'Offline · SMS still works'} · {neuralStatus}
          </span>
          {mode === 'election' ? (
            <span>
              {pendingCount === 0 ? 'Outbox empty' : `${pendingCount} waiting to sync`}
            </span>
          ) : account ? (
            <span>
              {account.name} ({account.role}){' '}
              <button
                type="button"
                onClick={() => {
                  setAccount(null);
                  localStorage.removeItem(FIELD_USER_KEY);
                }}
                style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', marginLeft: 6 }}
              >
                Sign out
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen((v) => !v)}
              style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}
            >
              {authOpen ? 'Close account' : 'Optional sign in / register'}
            </button>
          )}
        </div>
      </div>

      <div className="f-wrap">
        <div className="f-col">
          {/* OPTIONAL VOTER / TRAINEE ACCOUNT CARD */}
          {mode !== 'election' && authOpen && !account && (
            <section className="f-card">
              <div className="f-card-head">
                <h2>
                  <UserCheck size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2 }} />{' '}
                  {mode === 'voter' ? 'Voter' : 'Trainee'} account (optional)
                </h2>
                <div className="seg" role="group">
                  {(['login', 'register', 'forgot'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={authTab === t}
                      onClick={() => {
                        setAuthTab(t);
                        setAuthError('');
                        setAuthMsg('');
                      }}
                      style={{ padding: '4px 8px', fontSize: 12 }}
                    >
                      {t === 'login' ? 'Sign in' : t === 'register' ? 'Register' : 'Forgot'}
                    </button>
                  ))}
                </div>
              </div>
              <form onSubmit={handleFieldAuthSubmit} className="f-card-body">
                {authTab === 'register' && (
                  <input
                    type="text"
                    className="input"
                    placeholder="Full name"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    required
                  />
                )}
                <input
                  type="email"
                  className="input"
                  placeholder="Email address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                />
                {authTab !== 'forgot' && (
                  <input
                    type="password"
                    className="input"
                    placeholder="Password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    required
                  />
                )}
                {authError && <div className="callout callout-err">{authError}</div>}
                {authMsg && <div className="callout callout-info" style={{ wordBreak: 'break-all' }}>{authMsg}</div>}
                <div className="f-actions" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button type="submit" disabled={authBusy} className="btn btn-green">
                    {authBusy
                      ? 'Working…'
                      : authTab === 'login'
                      ? 'Sign in'
                      : authTab === 'register'
                      ? 'Create account'
                      : 'Send reset link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoFieldAccount(mode === 'voter' ? 'VOTER' : 'TRAINEE')}
                    className="btn btn-outline"
                  >
                    1-click Demo {mode === 'voter' ? 'Voter' : 'Trainee'}
                  </button>
                </div>
                <p className="f-note">
                  Have a reset token? <Link href="/reset-password" className="link">Reset password</Link>.
                </p>
              </form>
            </section>
          )}

          {/* MODE-SPECIFIC TOP PANEL */}
          {mode === 'voter' ? (
            <section className="f-card">
              <div className="f-card-head">
                <h2>
                  <MessageSquare size={17} aria-hidden="true" style={{ display: 'inline', verticalAlign: -3 }} />{' '}
                  Voter Education AI Chat
                </h2>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => setChatHistory([])}
                >
                  + New chat
                </button>
              </div>
              <div className="f-card-body">
                <p className="f-note" style={{ marginTop: 0 }}>
                  Ask any question about voting hours, PVC rules, BVAS accreditation, or ballot
                  procedures. Grounded strictly in INEC guidelines.
                </p>
                {chatHistory.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gap: 8,
                      maxHeight: 300,
                      overflowY: 'auto',
                      padding: 10,
                      border: '1px solid #c9cdd2',
                      borderRadius: 6,
                      background: '#fafbf9',
                    }}
                  >
                    {chatHistory.map((m, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 6,
                          fontSize: 14,
                          whiteSpace: 'pre-wrap',
                          background: m.role === 'user' ? '#14532d' : '#ffffff',
                          color: m.role === 'user' ? '#ffffff' : '#15171a',
                          border: m.role === 'user' ? 'none' : '1px solid #d7dbe0',
                          justifySelf: m.role === 'user' ? 'end' : 'start',
                          maxWidth: '92%',
                        }}
                      >
                        {m.text}
                      </div>
                    ))}
                    {chatLoading && <div className="f-note">Thinking…</div>}
                    <div ref={chatEndRef} />
                  </div>
                )}
                <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                  <input
                    type="text"
                    className="input"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendChat();
                      }
                    }}
                    placeholder="Ask a voter question (e.g. What time do polls close?)"
                  />
                  <button
                    type="button"
                    disabled={chatLoading || !chatInput.trim()}
                    onClick={() => handleSendChat()}
                    className="btn btn-green"
                  >
                    <Send size={16} aria-hidden="true" /> Ask
                  </button>
                </div>
              </div>
            </section>
          ) : mode === 'training' ? (
            <section className="f-card">
              <div className="f-card-head">
                <h2>
                  <Sparkles size={17} aria-hidden="true" style={{ display: 'inline', verticalAlign: -3 }} />{' '}
                  Ad-Hoc Staff Training AI Chat
                </h2>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => setChatHistory([])}
                >
                  + New chat
                </button>
              </div>
              <div className="f-card-body">
                <p style={{ marginTop: 0 }}>
                  Practice PO and APO procedures — signing ballots, Form EC8A reconciliation, BVAS
                  fault handling, and voter conduct. Nothing is locked to a polling unit and no live
                  SMS is sent.
                </p>
                {chatHistory.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gap: 8,
                      maxHeight: 260,
                      overflowY: 'auto',
                      padding: 10,
                      border: '1px solid #c9cdd2',
                      borderRadius: 6,
                      background: '#fafbf9',
                    }}
                  >
                    {chatHistory.map((m, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 6,
                          fontSize: 14,
                          whiteSpace: 'pre-wrap',
                          background: m.role === 'user' ? '#14532d' : '#ffffff',
                          color: m.role === 'user' ? '#ffffff' : '#15171a',
                          border: m.role === 'user' ? 'none' : '1px solid #d7dbe0',
                          justifySelf: m.role === 'user' ? 'end' : 'start',
                          maxWidth: '92%',
                        }}
                      >
                        {m.text}
                      </div>
                    ))}
                    {chatLoading && <div className="f-note">Thinking…</div>}
                    <div ref={chatEndRef} />
                  </div>
                )}
                <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                  <input
                    type="text"
                    className="input"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendChat();
                      }
                    }}
                    placeholder="Ask a training question (e.g. How do I fill Form EC40H?)"
                  />
                  <button
                    type="button"
                    disabled={chatLoading || !chatInput.trim()}
                    onClick={() => handleSendChat()}
                    className="btn btn-green"
                  >
                    <Send size={16} aria-hidden="true" /> Ask
                  </button>
                </div>
              </div>
            </section>
          ) : !lockedPuId ? (
            <section className="f-card">
              <div className="f-card-head">
                <h2>Activate this phone</h2>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => setShowCascade((v) => !v)}
                >
                  {showCascade ? 'Use activation code' : 'Pick State / LGA / PU'}
                </button>
              </div>
              {showCascade ? (
                <div className="f-card-body">
                  <p>Select your polling unit offline from the cached INEC register:</p>
                  <select
                    className="input"
                    value={selState}
                    onChange={(e) => {
                      setSelState(e.target.value);
                      setSelLga('');
                      setSelWard('');
                      setSelPu('');
                    }}
                  >
                    <option value="">1. Select State ({states.length})</option>
                    {states.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    value={selLga}
                    onChange={(e) => {
                      setSelLga(e.target.value);
                      setSelWard('');
                      setSelPu('');
                    }}
                  >
                    <option value="">2. Select LGA ({lgas.length})</option>
                    {lgas.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    value={selWard}
                    onChange={(e) => {
                      setSelWard(e.target.value);
                      setSelPu('');
                    }}
                  >
                    <option value="">3. Select Ward ({wards.length})</option>
                    {wards.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input"
                    value={selPu}
                    onChange={(e) => setSelPu(e.target.value)}
                  >
                    <option value="">4. Select Polling Unit ({wardPus.length})</option>
                    {wardPus.slice(0, 100).map((u) => (
                      <option key={u.pu_id} value={u.pu_id}>
                        {u.pu_id} — {u.ward} ({u.registered_voters} voters)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selPu}
                    onClick={() => handleLockSelectedPu(selPu)}
                    className="btn btn-lg btn-block"
                  >
                    Lock polling unit
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRedeemActivationCode} className="f-card-body">
                  <p>
                    Enter the one-time code from your admin or ward supervisor. It locks this phone
                    to your polling unit for election day.
                  </p>
                  <div>
                    <label htmlFor="act-code" className="field-label">
                      Activation code
                    </label>
                    <input
                      id="act-code"
                      type="text"
                      value={activationCodeInput}
                      onChange={(e) => setActivationCodeInput(e.target.value)}
                      placeholder="PU-DEMO-0002 or PU-SIM00002-2027"
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      className="input input-code"
                    />
                    {isDemoMode() && (
                      <p className="field-hint">
                        Demo codes: <span className="mono">PU-DEMO-0002</span>,{' '}
                        <span className="mono">PU-DEMO-0005</span> or{' '}
                        <span className="mono">PU-SIM00002-2027</span>
                      </p>
                    )}
                  </div>
                  {lockError && (
                    <div className="callout callout-err" role="alert">
                      {lockError}
                    </div>
                  )}
                  <button type="submit" disabled={activating} className="btn btn-lg btn-block">
                    {activating ? 'Activating…' : 'Activate and lock'}
                  </button>
                  {isDemoMode() && (
                    <button type="button" onClick={handleDemoLock} className="btn btn-outline btn-block">
                      Use demo unit SIM-00002 (rural, no network)
                    </button>
                  )}
                </form>
              )}
            </section>
          ) : (
            activePu && (
              <section className="f-card">
                <div className="f-card-head">
                  <h2>
                    {activePu.settlement === 'rural' ? 'Rural' : 'Urban'} unit · {activePu.lga}
                  </h2>
                  <button type="button" onClick={handleUnlockPu} className="btn btn-quiet btn-sm">
                    Change unit
                  </button>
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
            )
          )}

          {/* OFFLINE TRIAGE / MANUAL CHECK CARD (Election Day & Training) */}
          {mode !== 'voter' && (
            <section className="f-card">
              <div className="f-card-head">
                <h2>{mode === 'training' ? 'Offline manual triage' : 'Report an issue'}</h2>
                <span className="f-label">Works offline</span>
              </div>
              <div className="f-card-body">
                <div>
                  <label htmlFor="incident" className="field-label">
                    {mode === 'training' ? 'Your question' : 'What is happening?'}
                  </label>
                  <textarea
                    id="incident"
                    rows={3}
                    value={incidentText}
                    onChange={(e) => setIncidentText(e.target.value)}
                    placeholder={
                      mode === 'training'
                        ? 'e.g. Do I sign the back of the ballot paper?'
                        : 'e.g. BVAS is hanging for 5 minutes, should I restart it?'
                    }
                    className="textarea"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleTriage()}
                  disabled={(mode === 'election' && !lockedPuId) || !incidentText.trim()}
                  className="btn btn-lg btn-block"
                >
                  {mode === 'training' ? 'Search offline manual' : 'Check and prepare SMS'}
                </button>
                {mode === 'election' && !lockedPuId && (
                  <p className="f-note">Activate this phone first.</p>
                )}
              </div>
            </section>
          )}

          {result && mode !== 'voter' && (
            <section className="f-card" aria-live="polite">
              <div className="f-card-head">
                <div>
                  <div className="f-label">
                    {result.channel === 'SELF_RESOLVE' ? 'Handle it' : 'Route to'}
                  </div>
                  <div className="f-route">{channelLabel(result.channel)}</div>
                </div>
                <span className={sevClass(result.severity)}>{SEV_LABEL[result.severity]}</span>
              </div>
              <div className="f-card-body">
                <p style={{ fontWeight: 600 }}>{result.explanation}</p>

                {mode === 'election' && result.label === 'needs_review' && (
                  <div className="callout callout-warn" style={{ display: 'grid', gap: 10 }}>
                    <b>Not sure where this goes. Choose the channel:</b>
                    <div className="f-actions" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button type="button" onClick={() => handleTriage('RATECH')} className="btn btn-outline">
                        RATECH (BVAS)
                      </button>
                      <button type="button" onClick={() => handleTriage('SPO')} className="btn btn-outline">
                        SPO (materials, conduct)
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <div className="f-label">INEC steps to try now</div>
                  <ol className="f-steps">
                    {result.self_fix_steps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>

                {aiOfficerNote && (
                  <div className="callout callout-info" style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                    <strong>Online AI guidance:</strong>
                    <div style={{ marginTop: 4 }}>{aiOfficerNote}</div>
                  </div>
                )}

                {mode === 'election' && result.channel !== 'SELF_RESOLVE' && (
                  <>
                    <div>
                      <div className="f-label">
                        Signed SMS · {result.sms_payload.length} of 160 characters
                      </div>
                      <div className="packet">{result.sms_payload}</div>
                    </div>
                    <div className="f-actions">
                      <a
                        href={`sms:${GATEWAY_NUMBER}?body=${encodeURIComponent(result.sms_payload)}`}
                        className="btn btn-lg"
                      >
                        <Send size={18} aria-hidden="true" />
                        Send SMS
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(result.sms_payload);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="btn btn-lg btn-outline"
                      >
                        <Copy size={18} aria-hidden="true" />
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="f-note">
                      Sends to the ward gateway {GATEWAY_NUMBER}. Any phone with SMS will do.
                    </p>
                  </>
                )}
              </div>
              <div className="f-foot">
                <span>Confidence {(result.confidence * 100).toFixed(0)}%</span>
                <span>Below 65% it asks you to choose</span>
              </div>
            </section>
          )}

          <p className="f-note">
            Answers come only from the INEC 2026 guidelines and a person reviews every escalation.
            No voter details are stored on this phone.
          </p>
        </div>

        {/* RIGHT COLUMN */}
        <div className="f-col">
          {mode === 'voter' && (
            <section className="f-card">
              <div className="f-card-head">
                <h2>Quick voter topics</h2>
                <span className="f-label">Tap to ask</span>
              </div>
              <div className="f-card-body">
                <div style={{ display: 'grid', gap: 8 }}>
                  {QUICK_VOTER_TOPICS.map((topic, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="btn btn-outline"
                      style={{ textAlign: 'left', justifyContent: 'flex-start', fontSize: 13 }}
                      onClick={() => handleSendChat(topic)}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
                <div
                  style={{
                    marginTop: 8,
                    padding: '10px 12px',
                    borderRadius: 6,
                    border: '1px solid #c9cdd2',
                    fontSize: 13,
                  }}
                >
                  <strong>Election Day Quick Facts</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    <li>Accreditation &amp; voting: 8:30 AM – 2:30 PM (anyone in queue by 2:30 PM votes).</li>
                    <li>Original Permanent Voter&apos;s Card (PVC) is required — no photocopies.</li>
                    <li>BVAS verifies your PVC via fingerprint or facial accreditation.</li>
                  </ul>
                </div>
              </div>
            </section>
          )}

          {mode === 'election' && (
            <section className="f-card f-outbox">
              <div className="f-card-head">
                <h2>Outbox</h2>
                <button
                  type="button"
                  onClick={syncOutbox}
                  disabled={!isOnline || pendingCount === 0}
                  className="btn btn-outline btn-sm"
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  Sync
                </button>
              </div>
              {outbox.length === 0 ? (
                <p className="f-card-body f-note">Escalations you prepare are kept here until they sync.</p>
              ) : (
                <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                  {outbox.map((item) => (
                    <div key={item.id} className="r">
                      <span className="tag">{channelLabel(item.channel)}</span>
                      <span className="mono" style={{ fontSize: 14, overflowWrap: 'anywhere' }}>
                        {item.issue_code}
                      </span>
                      <span className={item.synced ? 'ok-text' : 'f-note'} style={{ fontWeight: 600 }}>
                        {item.synced ? 'Synced' : 'Waiting'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="f-card">
            <div className="f-card-head">
              <h2>INEC manual</h2>
              <span className="f-label">{filteredGuide.length} topics</span>
            </div>
            <div className="f-card-body" style={{ paddingBottom: 0 }}>
              <label htmlFor="guide-search" className="field-label">
                Search
              </label>
              <input
                id="guide-search"
                type="search"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder="BVAS, ballot, PVC, secrecy…"
                className="input"
              />
            </div>
            <div className="f-manual" style={{ marginTop: 12, borderTop: '1px solid #c9cdd2' }}>
              {filteredGuide.length === 0 && <p className="f-card-body f-note">No topic matches that search.</p>}
              {filteredGuide.map((item) => (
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
          </section>
        </div>
      </div>
    </main>
  );
}
