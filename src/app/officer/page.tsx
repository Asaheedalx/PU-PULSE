'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Wifi,
  WifiOff,
  Send,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Lock,
  KeyRound,
  HelpCircle,
  LogOut,
  Clock,
  Cpu,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  buttonClasses,
  Card,
  FormField,
  getFieldDescribedBy,
  Input,
  Select,
  Textarea,
  type BadgeTone,
} from '@/components/ui';
import { PuPulseLogo } from '@/components/pu-pulse-logo';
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

function severityTone(severity: string): BadgeTone {
  const value = severity.trim().toLowerCase();
  if (value === 'critical' || value === 'high') return 'danger';
  if (value === 'medium') return 'warning';
  if (value === 'low') return 'info';
  return 'neutral';
}

function severityLabel(severity: string) {
  return severity.charAt(0).toUpperCase() + severity.slice(1).toLowerCase();
}

function channelTone(channel: string): BadgeTone {
  if (channel === 'SELF_RESOLVE') return 'success';
  if (channel === 'RATECH') return 'info';
  if (channel === 'SPO') return 'warning';
  return 'neutral';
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
      <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink sm:p-6">
        <Card className="w-full max-w-lg space-y-5 p-6 sm:p-7">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <PuPulseLogo className="h-9 w-9 shrink-0 shadow-sm" />
              <div>
                <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-brand">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" /> PU-Pulse Officer • Offline Mode
                </div>
                <h1 className="text-lg font-bold text-ink">Connect Your Polling Unit</h1>
              </div>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              Select your location and enter the PU Access Code issued by your Ward RATECH. Works
              100% offline once loaded.
            </p>
            <div
              role="status"
              aria-live="polite"
              className="mt-3 flex flex-wrap items-center gap-2"
            >
              <Badge
                tone={isOnline ? 'success' : 'warning'}
                icon={isOnline ? Wifi : WifiOff}
              >
                {isOnline ? 'Online' : 'Offline'}
              </Badge>
              <Badge tone={aiReady ? 'success' : 'warning'} icon={Cpu}>
                {aiReady ? 'Offline AI ready' : 'Offline AI not ready'}
              </Badge>
            </div>
          </div>

          <form onSubmit={handleOfficerEnter} className="space-y-4">
            <p className="text-xs text-ink-muted">
              Provide either a PU Access Code or the full State → LGA → Ward → Polling Unit
              selection.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField id="activation-state" label="State">
                <Select
                  id="activation-state"
                  value={selState}
                  onChange={(e) => {
                    setSelState(e.target.value);
                    setSelLga('');
                    setSelWard('');
                    setSelPuId('');
                  }}
                >
                  <option value="">Select state...</option>
                  {states.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="activation-lga" label="LGA">
                <Select
                  id="activation-lga"
                  value={selLga}
                  disabled={!selState}
                  onChange={(e) => {
                    setSelLga(e.target.value);
                    setSelWard('');
                    setSelPuId('');
                  }}
                >
                  <option value="">Select LGA...</option>
                  {lgas.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="activation-ward" label="Ward">
                <Select
                  id="activation-ward"
                  value={selWard}
                  disabled={!selLga}
                  onChange={(e) => {
                    setSelWard(e.target.value);
                    setSelPuId('');
                  }}
                >
                  <option value="">Select ward...</option>
                  {wards.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="activation-pu" label="Polling unit">
                <Select
                  id="activation-pu"
                  value={selPuId}
                  disabled={!selWard}
                  onChange={(e) => setSelPuId(e.target.value)}
                >
                  <option value="">Select polling unit...</option>
                  {wardPus.map((u) => (
                    <option key={u.pu_id} value={u.pu_id}>
                      {u.pu_id} ({u.registered_voters} voters)
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>

            <FormField
              id="pu-access-code"
              label="PU Access Code"
              hint="Optional if you selected a polling unit above."
            >
              <div className="relative">
                <KeyRound
                  className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <Input
                  id="pu-access-code"
                  type="text"
                  value={puCode}
                  onChange={(e) => setPuCode(e.target.value)}
                  placeholder="PU-SIM00002-2027"
                  autoComplete="off"
                  className="pl-9 font-mono"
                  aria-describedby={getFieldDescribedBy('pu-access-code', { hint: true })}
                />
              </div>
            </FormField>

            {officerError && (
              <Alert tone="error" heading="Could not connect">
                {officerError}
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <Button type="submit" className="w-full">
                Enter Polling Unit
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => saveSession({ pu_id: 'SIM-00002' })}
              >
                Demo Officer (SIM-00002)
              </Button>
            </div>
          </form>

          <p className="text-center text-xs text-ink-muted">
            Independent #AI4Elections prototype (synthetic data only). Not an official INEC portal.
          </p>
        </Card>
      </main>
    );
  }

  /* ---------------- 2. ELECTION DAY OFFICER WORKSPACE ---------------- */
  return (
    <main className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#F4F6F3] text-[#111827]">
      {/* TOP HEADER (LOCKED) */}
      <header className="sticky top-0 z-20 shrink-0 border-b border-line bg-surface px-3 py-2.5 sm:px-6 sm:py-3">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <PuPulseLogo className="h-7 w-7 shrink-0 shadow-sm sm:h-8 sm:w-8" />
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold text-ink">
                  PU-Pulse Officer ({session.pu_id})
                </h1>
                <p className="truncate text-[11px] text-ink-muted sm:text-xs">
                  {activePu
                    ? `${activePu.state} → ${activePu.lga} → ${activePu.ward}`
                    : 'Offline Polling Unit Companion'}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSignOut}
              className="shrink-0 sm:hidden"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Exit
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              <Badge
                tone={isOnline ? 'success' : 'warning'}
                icon={isOnline ? Wifi : WifiOff}
              >
                {isOnline ? 'Online' : 'Offline • SMS'}
              </Badge>
              <Badge tone={aiReady ? 'success' : 'warning'} icon={Cpu}>
                {aiReady ? 'AI ready' : 'Loading AI'}
              </Badge>
            </div>

            <button
              type="button"
              onClick={jumpToDrafts}
              title="Open saved SMS drafts"
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                rightTab === 'drafts'
                  ? 'border-brand bg-brand text-white'
                  : outbox.length > 0
                  ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                  : 'border-line bg-surface-subtle text-ink-secondary hover:bg-surface-muted'
              }`}
            >
              <Send className="h-3 w-3" aria-hidden="true" />
              Drafts: {outbox.length}
            </button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSignOut}
              className="hidden sm:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Exit PU
            </Button>
          </div>
        </div>
      </header>

      {/* 2-COLUMN INDEPENDENTLY SCROLLABLE WORKSPACE */}
      <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12 lg:overflow-hidden">
        {/* LEFT COLUMN (7 cols): Report Issue + Step-by-Step Resolution & 2G SMS */}
        <div className="space-y-4 lg:col-span-7 lg:h-full lg:overflow-y-auto lg:pr-1">
          <section className="rounded-xl border border-[#E2E8E4] bg-white p-5 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <HelpCircle className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              Report a polling unit issue
            </div>

            <FormField
              id="election-day-issue"
              label="Describe your polling unit issue"
              hint="English or Pidgin. Include what you see on the device."
            >
              <Textarea
                id="election-day-issue"
                rows={3}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="e.g. BVAS screen froze and thumbprint is not scanning..."
                aria-describedby={getFieldDescribedBy('election-day-issue', { hint: true })}
              />
            </FormField>

            <Button
              type="button"
              onClick={() => handleReport()}
              isLoading={isChecking}
              disabled={questionText.trim().length < 6}
              className="w-full"
            >
              {isChecking
                ? 'Analyzing Polling Unit Procedure...'
                : 'Get Steps & Prepare Support SMS'}
            </Button>

            {askError && (
              <Alert tone="error" heading="Could not prepare guidance">
                {askError}
              </Alert>
            )}
          </section>

          {result && (
            <section className="rounded-xl border border-[#14532D] bg-white p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={channelTone(result.channel)}>
                  {result.channel === 'SELF_RESOLVE'
                    ? 'Handle On-Site (No SMS Needed)'
                    : `Escalate to: ${result.channel}`}
                </Badge>
                <Badge tone={severityTone(result.severity)}>
                  Urgency: {severityLabel(result.severity)}
                </Badge>
              </div>

              {result.label === 'needs_review' && (
                <div className="space-y-2 rounded-control border border-warning-border bg-warning-bg p-3">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-warning">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Choose who should handle this:
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleReport('RATECH')}
                      className="w-full"
                    >
                      Prepare SMS for RATECH (BVAS Tech)
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleReport('SPO')}
                      className="w-full"
                    >
                      Prepare SMS for SPO (Materials / Conduct)
                    </Button>
                  </div>
                </div>
              )}

              <div className="rounded-md border border-[#E2E8E4] bg-[#F4F6F3] p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-[#14532D]">Steps to Try Right Now:</div>
                {aiAnswer ? (
                  <div className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                    {aiAnswer}
                  </div>
                ) : (
                  <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
                    {result.self_fix_steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                )}
              </div>

              {(result.channel === 'RATECH' || result.channel === 'SPO') && (
                <div className="rounded-md border border-[#D1D9D3] bg-[#F4F6F3] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="font-semibold">
                      Unresolved? Escalate via 2G SMS (Saved to Drafts)
                    </span>
                    <span className="font-mono">{result.sms_payload.length}/160 chars</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Try the steps above first. Only tap <strong>Open SMS App</strong> if the issue
                    is still not fixed—nothing is sent automatically.
                  </p>
                  <code className="block break-all rounded border border-[#E2E8E4] bg-white p-2.5 font-mono text-xs text-[#14532D]">
                    {result.sms_payload}
                  </code>
                  <div className="text-[11px] text-slate-500">
                    Official Gateway: <strong className="font-mono text-ink">{GATEWAY_NUMBER}</strong>
                  </div>
                  {desktopSmsNoticeId === result.id && (
                    <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                      <strong>Desktop browser detected:</strong> Computers do not have a cellular
                      SMS app. The signed packet has been <strong>copied to your clipboard</strong>{' '}
                      — paste it into <strong>PU-Pulse Ward → Simulate SMS</strong> or open{' '}
                      <code>/officer</code> on a phone to send over 2G.
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <a
                      href={buildSmsHref(GATEWAY_NUMBER, result.sms_payload)}
                      onClick={(e) => handleOpenSmsClick(e, result.id, result.sms_payload)}
                      className={buttonClasses({
                        size: 'sm',
                        className: 'w-full whitespace-nowrap px-2.5 text-xs',
                      })}
                    >
                      <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Open SMS App
                    </a>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full whitespace-nowrap px-2.5 text-xs"
                      onClick={() => handleCopySms(result.id, result.sms_payload)}
                    >
                      <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span aria-live="polite">
                        {copiedId === result.id ? 'Copied!' : 'Copy SMS'}
                      </span>
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (5 cols): Tabbed Reference Guide & Saved SMS Drafts */}
        <div
          ref={rightPanelRef}
          className="lg:col-span-5 lg:h-full lg:overflow-hidden flex flex-col"
        >
          <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[#E2E8E4] bg-white shadow-sm">
            {/* Panel Tab Header */}
            <div className="grid shrink-0 grid-cols-2 border-b border-line bg-surface-subtle p-1.5 gap-1.5">
              <button
                type="button"
                onClick={() => setRightTab('guide')}
                className={`flex items-center justify-center gap-1.5 rounded-control px-3 py-2 text-xs font-bold transition ${
                  rightTab === 'guide'
                    ? 'bg-white text-[#14532D] shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Reference Guide
              </button>
              <button
                type="button"
                onClick={() => setRightTab('drafts')}
                className={`flex items-center justify-center gap-1.5 rounded-control px-3 py-2 text-xs font-bold transition ${
                  rightTab === 'drafts'
                    ? 'bg-white text-[#14532D] shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                SMS Drafts ({outbox.length})
              </button>
            </div>

            {/* TAB 1: OFFICER FIELD REFERENCE GUIDE */}
            {rightTab === 'guide' && (
              <div className="flex flex-1 flex-col overflow-hidden p-4 sm:p-5 space-y-3">
                <FormField id="election-day-guide-search" label="Search the reference guide">
                  <Input
                    id="election-day-guide-search"
                    type="search"
                    value={guideSearch}
                    onChange={(e) => setGuideSearch(e.target.value)}
                    placeholder="Search BVAS, accreditation, ballot, EC8A..."
                  />
                </FormField>
                <div className="flex-1 space-y-2 overflow-y-auto pr-1 max-h-[420px] lg:max-h-none">
                  {filteredGuide.slice(0, 25).map((item) => (
                    <details
                      key={item.id}
                      className="rounded-md border border-[#E2E8E4] bg-[#F4F6F3] p-3 text-xs"
                    >
                      <summary className="cursor-pointer font-semibold text-[#111827]">
                        {item.title}
                      </summary>
                      <ul className="mt-2 list-disc list-inside space-y-1 text-slate-600">
                        {item.self_fix_steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: SAVED SMS DRAFTS (MANUAL 2G ONLY) */}
            {rightTab === 'drafts' && (
              <div className="flex flex-1 flex-col overflow-hidden p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-ink-muted">
                    Saved locally so you never retype. Nothing sends automatically—send only if
                    unresolved.
                  </p>
                  <Badge tone="neutral" icon={Clock}>
                    Gateway: {GATEWAY_NUMBER}
                  </Badge>
                </div>

                {outbox.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-10 text-center text-xs text-ink-muted">
                    No SMS drafts saved yet. Report an unresolved issue on the left to prepare a
                    signed 160-character SMS.
                  </div>
                ) : (
                  <div
                    className="flex-1 space-y-2.5 overflow-y-auto pr-1 max-h-[440px] lg:max-h-none"
                    aria-live="polite"
                  >
                    {outbox.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-control border border-line bg-surface-subtle p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block break-all font-mono text-xs font-bold text-ink">
                              {item.channel} • {item.issue_code}
                            </span>
                            <span className="text-[11px] text-ink-muted">
                              {formatDraftDateTime(item.saved_at)}
                            </span>
                          </div>
                          <Badge tone="neutral" className="shrink-0">
                            Draft
                          </Badge>
                        </div>

                        <code className="block break-all rounded border border-line bg-white p-2 font-mono text-[11px] text-brand">
                          {item.sms_payload}
                        </code>

                        {desktopSmsNoticeId === item.id && (
                          <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900">
                            <strong>Desktop browser detected:</strong> Copied to clipboard. Paste
                            into <strong>PU-Pulse Ward → Simulate SMS</strong> or open{' '}
                            <code>/officer</code> on a mobile phone to send via 2G SMS.
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={buildSmsHref(GATEWAY_NUMBER, item.sms_payload)}
                            onClick={(e) => handleOpenSmsClick(e, item.id, item.sms_payload)}
                            className={buttonClasses({
                              size: 'sm',
                              className: 'w-full whitespace-nowrap px-2.5 text-xs',
                            })}
                          >
                            <Send className="h-3 w-3 shrink-0" aria-hidden="true" /> Open SMS App
                          </a>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="w-full whitespace-nowrap px-2.5 text-xs"
                            onClick={() => handleCopySms(item.id, item.sms_payload)}
                          >
                            <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {copiedId === item.id ? 'Copied!' : 'Copy SMS'}
                          </Button>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-full text-xs text-ink-muted"
                          onClick={() => removeDraft(item.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Resolved On-Site (Remove Draft)
                        </Button>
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