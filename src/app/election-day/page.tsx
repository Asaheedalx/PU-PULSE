'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Wifi,
  WifiOff,
  Send,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Copy,
  RefreshCw,
  Lock,
  KeyRound,
  HelpCircle,
  LogOut,
  Clock,
  Cpu,
} from 'lucide-react';
import { Alert, Badge, Button, buttonClasses, Card, FormField, getFieldDescribedBy, Input, Select, Textarea, type BadgeTone } from '@/components/ui';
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
const GATEWAY_NUMBER = '+2348000002027';

interface OfficerSession {
  pu_id: string;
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
  const [outbox, setOutbox] = useState<OfflineTriageOutput[]>([]);
  const [guideSearch, setGuideSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const [aiReady, setAiReady] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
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
    if (!questionText.trim() || !session) return;
    setIsChecking(true);
    setAiAnswer('');
    setAskError('');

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

      if (output.channel !== 'SELF_RESOLVE') {
        const updatedOutbox = [output, ...outbox];
        setOutbox(updatedOutbox);
        localStorage.setItem(OUTBOX_KEY, JSON.stringify(updatedOutbox));
      }
    } finally {
      setIsChecking(false);
    }
  }

  async function syncOutbox() {
    if (!isOnline || !session?.pu_id) return;
    const updated = [...outbox];
    for (let i = 0; i < updated.length; i++) {
      if (!updated[i].synced) {
        try {
          const res = await fetch('/v1/triage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: `[SYNCED] ${updated[i].issue_code}: ${updated[i].explanation}`,
              pu_id: session.pu_id,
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
      g.category.toLowerCase().includes(guideSearch.toLowerCase())
  );

  const unsyncedCount = outbox.filter((item) => !item.synced).length;
  const outboxTone: BadgeTone =
    outbox.length === 0 ? 'neutral' : unsyncedCount > 0 ? 'warning' : 'success';

  /* ---------------- 1. POLLING UNIT ACTIVATION GATE ---------------- */
  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink sm:p-6">
        <Card className="w-full max-w-lg space-y-5 p-6 sm:p-7">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand">
              <Lock className="w-4 h-4" aria-hidden="true" /> PU-Pulse • Election Day Field Mode
            </div>
            <h1 className="mt-1 text-xl font-bold text-ink">Connect Your Polling Unit</h1>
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
    <main className="min-h-screen bg-[#F4F6F3] text-[#111827] pb-12">
      <header className="sticky top-0 z-20 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-brand text-xs font-bold text-white">
              PU
            </div>
            <div className="min-w-0">
              <h1 className="break-words text-sm font-bold text-ink">
                PU-Pulse Election Day ({session.pu_id})
              </h1>
              <p className="text-xs text-ink-muted">
                {activePu
                  ? `${activePu.state} → ${activePu.lga} → ${activePu.ward}`
                  : 'Offline Polling Unit Companion'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-2"
            >
              <Badge
                tone={isOnline ? 'success' : 'warning'}
                icon={isOnline ? Wifi : WifiOff}
              >
                {isOnline ? 'Online' : 'Offline • SMS ready'}
              </Badge>
              <Badge tone={aiReady ? 'success' : 'warning'} icon={Cpu}>
                {aiReady ? 'Offline AI ready' : 'Offline AI not ready'}
              </Badge>
              <Badge
                tone={outboxTone}
                icon={Send}
                title={
                  outbox.length === 0
                    ? 'No saved SMS'
                    : unsyncedCount > 0
                    ? `${unsyncedCount} of ${outbox.length} saved SMS waiting to sync`
                    : `All ${outbox.length} saved SMS synced`
                }
              >
                Outbox: {outbox.length}
              </Badge>
            </div>

            <Button type="button" variant="secondary" size="sm" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Exit PU
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <HelpCircle className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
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
            <section className="bg-white border border-[#14532D] rounded-xl p-5 space-y-4 shadow-sm">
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
                      Send to RATECH (BVAS Tech)
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleReport('SPO')}
                      className="w-full"
                    >
                      Send to SPO (Materials / Conduct)
                    </Button>
                  </div>
                </div>
              )}

              <div className="bg-[#F4F6F3] rounded-md p-3.5 border border-[#E2E8E4] space-y-1.5">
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

              {result.channel !== 'SELF_RESOLVE' && (
                <div className="bg-[#F4F6F3] rounded-md p-3.5 border border-[#D1D9D3] space-y-2">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span className="font-semibold">Ready-to-Send Support SMS</span>
                    <span className="font-mono">{result.sms_payload.length}/160 chars</span>
                  </div>
                  <code className="block text-xs font-mono text-[#14532D] break-all bg-white border border-[#E2E8E4] p-2.5 rounded">
                    {result.sms_payload}
                  </code>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href={`sms:${GATEWAY_NUMBER}?body=${encodeURIComponent(result.sms_payload)}`}
                      className={buttonClasses({ size: 'sm', className: 'w-full' })}
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" /> Open SMS App
                    </a>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        navigator.clipboard.writeText(result.sms_payload);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span aria-live="polite">{copied ? 'Copied!' : 'Copy SMS'}</span>
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (5 cols): Officer Reference Guide + Saved SMS Outbox */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
          <section className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <BookOpen className="w-4 h-4 text-[#14532D]" />
              Officer Field Reference Guide
            </div>
            <FormField id="election-day-guide-search" label="Search the reference guide">
              <Input
                id="election-day-guide-search"
                type="search"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder="Search BVAS, accreditation, ballot, EC8A..."
              />
            </FormField>
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {filteredGuide.slice(0, 25).map((item) => (
                <details
                  key={item.id}
                  className="bg-[#F4F6F3] border border-[#E2E8E4] rounded-md p-3 text-xs"
                >
                  <summary className="font-semibold text-[#111827] cursor-pointer">
                    {item.title}
                  </summary>
                  <ul className="list-disc list-inside text-slate-600 mt-2 space-y-1">
                    {item.self_fix_steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </section>

          {outbox.length > 0 && (
            <section className="space-y-3 rounded-card border border-line bg-surface p-card shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-ink">
                    Saved SMS Outbox ({outbox.length})
                  </h2>
                  <Badge
                    tone={outboxTone}
                    icon={unsyncedCount > 0 ? Clock : CheckCircle2}
                  >
                    {unsyncedCount > 0 ? `${unsyncedCount} waiting` : 'All synced'}
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={syncOutbox}
                  disabled={!isOnline}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Sync Now
                </Button>
              </div>
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1" aria-live="polite">
                {outbox.map((item) => (
                  <div
                    key={item.id}
                    className="min-w-0 rounded-control border border-line bg-surface-subtle px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-all font-mono text-xs font-semibold text-ink">
                        {item.channel} • {item.issue_code}
                      </span>
                      <Badge
                        tone={item.synced ? 'success' : 'warning'}
                        icon={item.synced ? CheckCircle2 : Clock}
                        className="shrink-0"
                        title={
                          item.synced
                            ? 'Synced to the ward desk'
                            : 'Saved on this device until synced'
                        }
                      >
                        {item.synced ? 'Synced' : 'Saved'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}