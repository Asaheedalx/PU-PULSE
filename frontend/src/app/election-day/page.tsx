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
} from 'lucide-react';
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

  /* ---------------- 1. POLLING UNIT ACTIVATION GATE ---------------- */
  if (!session) {
    return (
      <main className="min-h-screen bg-[#F4F6F3] text-[#111827] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#E2E8E4] rounded-xl p-7 space-y-5 shadow-sm">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#14532D]">
              <Lock className="w-4 h-4" /> PU-Pulse • Election Day Field Mode
            </div>
            <h1 className="text-xl font-bold text-[#111827] mt-1">Connect Your Polling Unit</h1>
            <p className="text-xs text-slate-500 mt-1">
              Select your location and enter the PU Access Code issued by your Ward RATECH. Works 100% offline once loaded.
            </p>
          </div>

          <form onSubmit={handleOfficerEnter} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={selState}
                onChange={(e) => {
                  setSelState(e.target.value);
                  setSelLga('');
                  setSelWard('');
                  setSelPuId('');
                }}
                className="bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs"
              >
                <option value="">1. Select State...</option>
                {states.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={selLga}
                disabled={!selState}
                onChange={(e) => {
                  setSelLga(e.target.value);
                  setSelWard('');
                  setSelPuId('');
                }}
                className="bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs disabled:opacity-50"
              >
                <option value="">2. Select LGA...</option>
                {lgas.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <select
                value={selWard}
                disabled={!selLga}
                onChange={(e) => {
                  setSelWard(e.target.value);
                  setSelPuId('');
                }}
                className="bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs disabled:opacity-50"
              >
                <option value="">3. Select Ward...</option>
                {wards.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
              <select
                value={selPuId}
                disabled={!selWard}
                onChange={(e) => setSelPuId(e.target.value)}
                className="bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs disabled:opacity-50"
              >
                <option value="">4. Select Polling Unit...</option>
                {wardPus.map((u) => (
                  <option key={u.pu_id} value={u.pu_id}>
                    {u.pu_id} ({u.registered_voters} voters)
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={puCode}
                onChange={(e) => setPuCode(e.target.value)}
                placeholder="PU Access Code (e.g. PU-SIM00002-2027)"
                className="w-full bg-[#F4F6F3] border border-[#D1D9D3] rounded-md pl-9 pr-3 py-2.5 text-xs font-mono"
              />
            </div>

            {officerError && <p className="text-xs text-[#B91C1C] font-medium">{officerError}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="submit"
                className="bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold py-2.5 rounded-md"
              >
                Enter Polling Unit
              </button>
              <button
                type="button"
                onClick={() => saveSession({ pu_id: 'SIM-00002' })}
                className="bg-[#E9EFEA] hover:bg-[#DCE7DF] text-[#14532D] border border-[#C5D6C8] text-xs font-semibold py-2.5 rounded-md"
              >
                Demo Officer (SIM-00002)
              </button>
            </div>
          </form>

          <p className="text-[11px] text-slate-400 text-center">
            Independent #AI4Elections prototype (synthetic data only). Not an official INEC portal.
          </p>
        </div>
      </main>
    );
  }

  /* ---------------- 2. ELECTION DAY OFFICER WORKSPACE ---------------- */
  return (
    <main className="min-h-screen bg-[#F4F6F3] text-[#111827] pb-12">
      <header className="sticky top-0 z-20 bg-white border-b border-[#E2E8E4] px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded bg-[#14532D] text-white flex items-center justify-center font-bold text-xs">
            PU
          </div>
          <div>
            <h1 className="text-sm font-bold text-[#111827]">
              PU-Pulse Election Day ({session.pu_id})
            </h1>
            <p className="text-[11px] text-slate-500">
              {activePu
                ? `${activePu.state} → ${activePu.lga} → ${activePu.ward}`
                : 'Offline Polling Unit Companion'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border ${
              isOnline
                ? 'bg-[#E9EFEA] text-[#14532D] border-[#C5D6C8]'
                : 'bg-amber-50 text-[#B45309] border-amber-200'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isOnline ? 'Online' : 'Offline (2G SMS Ready)'}
          </span>

          <button
            onClick={handleSignOut}
            className="flex items-center gap-1 bg-white hover:bg-slate-50 text-xs font-semibold px-3 py-1.5 rounded-md border border-[#D1D9D3] text-slate-700"
          >
            <LogOut className="w-3.5 h-3.5" /> Exit PU
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <HelpCircle className="w-4 h-4 text-[#14532D]" />
              Describe Your Polling Unit Issue (English or Pidgin)
            </div>

            <textarea
              rows={3}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="e.g. BVAS screen froze and thumbprint is not scanning..."
              className="w-full bg-[#F4F6F3] border border-[#D1D9D3] rounded-md p-3 text-sm text-[#111827] placeholder-slate-400"
            />

            <button
              onClick={() => handleReport()}
              disabled={isChecking}
              className="w-full bg-[#14532D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold py-2.5 rounded-md text-sm transition"
            >
              {isChecking
                ? 'Analyzing Polling Unit Procedure...'
                : 'Get Steps & Prepare Support SMS'}
            </button>

            {askError && (
              <div className="text-xs text-[#B91C1C] bg-rose-50 border border-rose-200 rounded-md p-3 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {askError}
              </div>
            )}
          </section>

          {result && (
            <section className="bg-white border border-[#14532D] rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase px-2.5 py-1 rounded bg-[#E9EFEA] text-[#14532D]">
                  {result.channel === 'SELF_RESOLVE'
                    ? 'Handle On-Site (No SMS Needed)'
                    : `Escalate to: ${result.channel}`}
                </span>
                <span className="text-xs text-slate-500">
                  Urgency: <strong className="text-[#B45309]">{result.severity}</strong>
                </span>
              </div>

              {result.label === 'needs_review' && (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
                    <AlertTriangle className="w-4 h-4" />
                    Choose who should handle this:
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleReport('RATECH')}
                      className="bg-white hover:bg-slate-50 text-xs font-semibold py-2 rounded border border-slate-300"
                    >
                      Send to RATECH (BVAS Tech)
                    </button>
                    <button
                      onClick={() => handleReport('SPO')}
                      className="bg-white hover:bg-slate-50 text-xs font-semibold py-2 rounded border border-slate-300"
                    >
                      Send to SPO (Materials / Conduct)
                    </button>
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
                      className="flex items-center justify-center gap-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold py-2 rounded-md"
                    >
                      <Send className="w-3.5 h-3.5" /> Open SMS App
                    </a>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(result.sms_payload);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-[#111827] border border-[#D1D9D3] text-xs font-semibold py-2 rounded-md"
                    >
                      <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Copy SMS'}
                    </button>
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
            <input
              type="text"
              value={guideSearch}
              onChange={(e) => setGuideSearch(e.target.value)}
              placeholder="Search BVAS, accreditation, ballot, EC8A..."
              className="w-full bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2 text-xs"
            />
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
            <section className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">
                  Saved SMS Outbox ({outbox.length})
                </span>
                <button
                  onClick={syncOutbox}
                  disabled={!isOnline}
                  className="flex items-center gap-1 text-xs font-semibold text-[#14532D] disabled:text-slate-400"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Sync Now
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {outbox.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between text-xs bg-[#F4F6F3] px-3 py-2 rounded border border-[#E2E8E4]"
                  >
                    <span className="font-mono text-[#111827] truncate max-w-[75%]">
                      {item.channel} • {item.issue_code}
                    </span>
                    <span className={item.synced ? 'text-[#14532D] font-semibold' : 'text-[#B45309]'}>
                      {item.synced ? <CheckCircle2 className="w-3.5 h-3.5 inline" /> : 'Saved'}
                    </span>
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