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
  RefreshCw,
  Lock,
  GraduationCap,
  Radio,
  KeyRound,
  HelpCircle,
  Users,
  LogOut,
  ArrowLeft,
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
const SESSION_KEY = 'pupulse_field_session_v1';
const GATEWAY_NUMBER = '+2348000002027';

type UserRole = 'voter' | 'trainee' | 'officer';

interface FieldSession {
  role: UserRole;
  email?: string;
  username?: string;
  pu_id?: string;
}

export default function PuPulseFieldPage() {
  const [session, setSession] = useState<FieldSession | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<UserRole | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Email Auth State (Voter & Trainee)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Election Day Officer State (State -> LGA -> Ward -> PU + Code)
  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [manualItems, setManualItems] = useState<GuideItem[]>(OFFLINE_INEC_GUIDE);
  const [selState, setSelState] = useState('');
  const [selLga, setSelLga] = useState('');
  const [selWard, setSelWard] = useState('');
  const [selPuId, setSelPuId] = useState('');
  const [puCode, setPuCode] = useState('');
  const [officerError, setOfficerError] = useState('');

  // Q&A / Triage State
  const [questionText, setQuestionText] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [askError, setAskError] = useState('');
  const [result, setResult] = useState<OfflineTriageOutput | null>(null);
  const [outbox, setOutbox] = useState<OfflineTriageOutput[]>([]);
  const [guideSearch, setGuideSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const [aiReady, setAiReady] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isChecking]);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    // Restore saved session so refresh never resets the user
    const savedSession = localStorage.getItem(SESSION_KEY);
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
    session?.role === 'officer' && session.pu_id
      ? pus.find((u) => u.pu_id.toUpperCase() === session.pu_id!.toUpperCase()) || null
      : null;

  function saveSession(next: FieldSession) {
    setSession(next);
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setSelectedPortal(null);
  }

  function handleSignOut() {
    setSession(null);
    setSelectedPortal(null);
    setResult(null);
    setAiAnswer('');
    setAskError('');
    setQuestionText('');
    localStorage.removeItem(SESSION_KEY);
  }

  /* ---------------- VOTER / TRAINEE EMAIL AUTH ---------------- */
  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPortal) return;
    setAuthError('');
    if (!email.trim() || !password.trim()) {
      setAuthError('Please enter your email and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/v1/auth/register' : '/v1/auth/login';
      const payload =
        authMode === 'register'
          ? { email: email.trim(), username: username.trim() || email.split('@')[0], password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error?.message || 'Authentication failed.');
        return;
      }
      saveSession({
        role: selectedPortal,
        email: data.user?.email || email.trim(),
        username: data.user?.username || username.trim() || email.split('@')[0],
      });
    } catch {
      setAuthError('Internet connection required to sign in.');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleDemoEmailLogin(role: 'voter' | 'trainee') {
    saveSession({
      role,
      email: role === 'voter' ? 'voter.demo@pupulse.ng' : 'trainee.demo@pupulse.ng',
      username: role === 'voter' ? 'Demo Voter' : 'Demo Ad-Hoc Trainee',
    });
  }

  /* ---------------- ELECTION DAY OFFICER ACCESS ---------------- */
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
        saveSession({ role: 'officer', pu_id: data.activation.scope_id });
        return;
      } catch {
        // Offline fallback if they also selected a PU
        if (selPuId) {
          saveSession({ role: 'officer', pu_id: selPuId });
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
    saveSession({ role: 'officer', pu_id: selPuId });
  }

  /* ---------------- ASK / REPORT HANDLER ---------------- */
  async function handleAskOrReport(manualOverride?: CommandChannel) {
    if (!questionText.trim() || !session) return;
    setIsChecking(true);
    setAiAnswer('');
    setAskError('');

    try {
      // VOTER & TRAINEE: Interactive multi-turn chat strictly grounded in uploaded INEC manual
      if (session.role === 'voter' || session.role === 'trainee') {
        if (!isOnline) {
          setAskError('An internet connection is required for Voter Guide and Ad-Hoc Training.');
          return;
        }
        const currentQ = questionText.trim();
        setQuestionText('');
        const askRes = await fetch('/v1/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: currentQ,
            role: session.role,
            history: chatHistory,
          }),
        });
        const askData = await askRes.json();
        if (!askRes.ok || !askData?.answer) {
          setAskError(askData?.error?.message || 'Could not get an answer right now. Please try again.');
          return;
        }
        setAiAnswer(askData.answer);
        setChatHistory((prev) => [
          ...prev,
          { role: 'user', text: currentQ },
          { role: 'assistant', text: askData.answer },
        ]);
        return;
      }

      // ELECTION DAY OFFICER: Hybrid (Online AI if available + 100% Offline Triage & 2G SMS)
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

  /* ---------------- 1. WELCOME PORTAL CHOOSER ---------------- */
  if (!session && !selectedPortal) {
    return (
      <main className="min-h-screen bg-[#F4F6F3] text-[#111827] flex items-center justify-center p-6">
        <div className="max-w-3xl w-full space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 bg-[#E9EFEA] text-[#14532D] px-3 py-1 rounded-full text-xs font-bold">
              #AI4Elections Prototype • PU-Pulse
            </div>
            <h1 className="text-2xl font-bold text-[#111827]">Welcome to PU-Pulse</h1>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Select how you are using PU-Pulse today.
            </p>
            <p className="text-[11px] text-slate-400 max-w-md mx-auto">
              Independent prototype grounded in public electoral guidelines. Not an official INEC portal or approved for operational deployment.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => setSelectedPortal('voter')}
              className="bg-white hover:border-[#14532D] border border-[#E2E8E4] rounded-xl p-6 text-left space-y-3 transition shadow-sm"
            >
              <div className="w-10 h-10 rounded-lg bg-[#E9EFEA] text-[#14532D] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#111827]">Voter Guide</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                For citizens. Sign in with email to ask questions about voting hours, PVC, BVAS, and your rights.
              </p>
              <div className="text-xs font-semibold text-[#14532D] pt-1">Sign In / Register →</div>
            </button>

            <button
              onClick={() => setSelectedPortal('trainee')}
              className="bg-white hover:border-[#14532D] border border-[#E2E8E4] rounded-xl p-6 text-left space-y-3 transition shadow-sm"
            >
              <div className="w-10 h-10 rounded-lg bg-[#E9EFEA] text-[#14532D] flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#111827]">Ad-Hoc Staff Training</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                For prospective POs & APOs. Sign in with email to practice official INEC polling procedures.
              </p>
              <div className="text-xs font-semibold text-[#14532D] pt-1">Sign In / Register →</div>
            </button>

            <button
              onClick={() => setSelectedPortal('officer')}
              className="bg-[#14532D] hover:bg-[#166534] text-white rounded-xl p-6 text-left space-y-3 transition shadow-sm"
            >
              <div className="w-10 h-10 rounded-lg bg-white/15 text-white flex items-center justify-center">
                <Radio className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold">Election Day Officer</h2>
              <p className="text-xs text-emerald-100 leading-relaxed">
                For assigned Polling Unit officials. Enter your PU Access Code—works 100% offline with 2G SMS.
              </p>
              <div className="text-xs font-semibold text-white pt-1">Enter with PU Code →</div>
            </button>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- 2. SIGN-IN / ACTIVATION SCREEN ---------------- */
  if (!session && selectedPortal) {
    if (selectedPortal === 'voter' || selectedPortal === 'trainee') {
      return (
        <main className="min-h-screen bg-[#F4F6F3] text-[#111827] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E8E4] rounded-xl p-7 space-y-5 shadow-sm">
            <button
              onClick={() => {
                setSelectedPortal(null);
                setAuthError('');
              }}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-[#111827]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            <div>
              <h1 className="text-xl font-bold text-[#111827]">
                {selectedPortal === 'voter' ? 'PU-Pulse Voter Guide' : 'Ad-Hoc Staff Training'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {authMode === 'login'
                  ? 'Sign in with your email to continue.'
                  : 'Create a free account with your email.'}
              </p>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3">
              {authMode === 'register' && (
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Full Name"
                  className="w-full bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs"
                />
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (6+ characters)"
                className="w-full bg-[#F4F6F3] border border-[#D1D9D3] rounded-md px-3 py-2.5 text-xs"
              />
              {authError && <p className="text-xs text-[#B91C1C] font-medium">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold py-2.5 rounded-md disabled:opacity-50"
              >
                {authLoading
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-[#EEF2EF]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setAuthError('');
                }}
                className="text-slate-600 hover:text-[#111827]"
              >
                {authMode === 'login' ? 'Need an account? Sign Up' : 'Have an account? Sign In'}
              </button>
              <button
                type="button"
                onClick={() => handleDemoEmailLogin(selectedPortal)}
                className="text-[#14532D] font-semibold hover:underline"
              >
                Demo Sign In
              </button>
            </div>
          </div>
        </main>
      );
    }

    // Election Day Officer Gate (State -> LGA -> Ward -> PU + PU Code)
    return (
      <main className="min-h-screen bg-[#F4F6F3] text-[#111827] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#E2E8E4] rounded-xl p-7 space-y-5 shadow-sm">
          <button
            onClick={() => {
              setSelectedPortal(null);
              setOfficerError('');
            }}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-[#111827]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#14532D]">
              <Lock className="w-4 h-4" /> Election Day Polling Unit Access
            </div>
            <h1 className="text-xl font-bold text-[#111827] mt-1">Connect Your Polling Unit</h1>
            <p className="text-xs text-slate-500 mt-1">
              Select your location and enter the PU Access Code issued by your Ward RATECH.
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
                onClick={() => saveSession({ role: 'officer', pu_id: 'SIM-00002' })}
                className="bg-[#E9EFEA] hover:bg-[#DCE7DF] text-[#14532D] border border-[#C5D6C8] text-xs font-semibold py-2.5 rounded-md"
              >
                Demo Officer (SIM-00002)
              </button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  /* ---------------- 3. ACTIVE WORKSPACE ---------------- */
  const roleTitle =
    session!.role === 'voter'
      ? 'PU-Pulse Voter Guide'
      : session!.role === 'trainee'
      ? 'PU-Pulse Ad-Hoc Training'
      : `PU-Pulse Election Day (${session!.pu_id})`;

  const roleSubtitle =
    session!.role === 'voter'
      ? `Signed in as ${session!.username || session!.email}`
      : session!.role === 'trainee'
      ? `Trainee: ${session!.username || session!.email}`
      : activePu
      ? `${activePu.state} → ${activePu.lga} → ${activePu.ward}`
      : 'Offline Polling Unit Companion';

  return (
    <main className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#F4F6F3] text-[#111827]">
      <header className="shrink-0 bg-white border-b border-[#E2E8E4] px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded bg-[#14532D] text-white flex items-center justify-center font-bold text-xs">
            PU
          </div>
          <div>
            <h1 className="text-sm font-bold text-[#111827]">{roleTitle}</h1>
            <p className="text-[11px] text-slate-500">{roleSubtitle}</p>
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
            {isOnline ? 'Online' : session!.role === 'officer' ? 'Offline (SMS Ready)' : 'Offline'}
          </span>

          <button
            onClick={handleSignOut}
            className="flex items-center gap-1 bg-white hover:bg-slate-50 text-xs font-semibold px-3 py-1.5 rounded-md border border-[#D1D9D3] text-slate-700"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* VOTER & TRAINEE: FULL CHAT INTERFACE (INPUT PINNED AT BOTTOM) */}
          {session!.role === 'voter' || session!.role === 'trainee' ? (
            <section className="bg-white border border-[#E2E8E4] rounded-xl flex flex-col h-[calc(100vh-120px)] shadow-sm overflow-hidden">
              {/* Chat Header */}
              <div className="px-5 py-3.5 border-b border-[#E2E8E4] flex items-center justify-between bg-[#FAFBFA]">
                <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                  <HelpCircle className="w-4 h-4 text-[#14532D]" />
                  {session!.role === 'voter'
                    ? 'PU-Pulse Voter Assistant'
                    : 'PU-Pulse Ad-Hoc Training Assistant'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setChatHistory([]);
                    setAiAnswer('');
                    setAskError('');
                    setQuestionText('');
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-md bg-[#E9EFEA] hover:bg-[#DCE7DF] text-[#14532D] transition"
                >
                  + New Chat
                </button>
              </div>

              {/* Scrollable Messages Area */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {chatHistory.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                    <div className="w-10 h-10 rounded-full bg-[#E9EFEA] text-[#14532D] flex items-center justify-center font-bold text-sm">
                      PU
                    </div>
                    <h2 className="text-sm font-bold text-[#111827]">
                      {session!.role === 'voter'
                        ? 'Ask anything about voting in Nigeria'
                        : 'Practice official INEC Polling Unit procedures'}
                    </h2>
                    <p className="text-xs text-slate-500 max-w-sm">
                      {session!.role === 'voter'
                        ? 'Try: "Can I vote with a downloadable copy of my PVC?" or "What happens if I accidentally spoil my ballot paper?"'
                        : 'Try: "What are my duties as APO III?" or "How should the polling unit be arranged?"'}
                    </p>
                  </div>
                ) : (
                  chatHistory.map((msg, i) => (
                    <div
                      key={i}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-xs whitespace-pre-line leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#14532D] text-white'
                            : 'bg-[#F4F6F3] text-slate-800 border border-[#E2E8E4]'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))
                )}

                {isChecking && (
                  <div className="flex justify-start">
                    <div className="bg-[#F4F6F3] border border-[#E2E8E4] rounded-xl px-4 py-3 text-xs text-slate-500">
                      PU-Pulse is checking the official INEC manual...
                    </div>
                  </div>
                )}

                {askError && (
                  <div className="text-xs text-[#B91C1C] bg-rose-50 border border-rose-200 rounded-md p-3 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" /> {askError}
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {/* Pinned Bottom Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskOrReport();
                }}
                className="p-3.5 border-t border-[#E2E8E4] bg-white flex items-end gap-2"
              >
                <textarea
                  rows={1}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAskOrReport();
                    }
                  }}
                  placeholder="Type your question and press Enter..."
                  className="flex-1 bg-[#F4F6F3] border border-[#D1D9D3] rounded-lg px-3.5 py-2.5 text-sm text-[#111827] placeholder-slate-400 resize-none focus:outline-none focus:border-[#14532D]"
                />
                <button
                  type="submit"
                  disabled={isChecking || !questionText.trim()}
                  className="bg-[#14532D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold px-4 py-2.5 rounded-lg text-xs flex items-center gap-1.5 transition shrink-0"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
            </section>
          ) : (
            /* ELECTION DAY OFFICER: ISSUE REPORT & 2G SMS BUILDER */
            <section className="bg-white border border-[#E2E8E4] rounded-lg p-5 space-y-3">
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
                onClick={() => handleAskOrReport()}
                disabled={isChecking}
                className="w-full bg-[#14532D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold py-2.5 rounded-md text-sm transition"
              >
                {isChecking
                  ? 'Checking Official INEC Guidelines...'
                  : 'Get Steps & Prepare Support SMS'}
              </button>

              {askError && (
                <div className="text-xs text-[#B91C1C] bg-rose-50 border border-rose-200 rounded-md p-3 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {askError}
                </div>
              )}
            </section>
          )}

          {/* ELECTION DAY OFFICER ANSWER + 2G SMS CARD */}
          {session!.role === 'officer' && result && (
            <section className="bg-white border border-[#14532D] rounded-lg p-5 space-y-4 shadow-sm">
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
                      onClick={() => handleAskOrReport('RATECH')}
                      className="bg-white hover:bg-slate-50 text-xs font-semibold py-2 rounded border border-slate-300"
                    >
                      Send to RATECH (BVAS Tech)
                    </button>
                    <button
                      onClick={() => handleAskOrReport('SPO')}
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

        {/* RIGHT COLUMN (5 cols): Role-Specific Companion Panel */}
        <div className="lg:col-span-5 space-y-4">
          {session!.role === 'voter' ? (
            <section className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                <BookOpen className="w-4 h-4 text-[#14532D]" />
                Quick Voter Topics
              </div>
              <p className="text-xs text-slate-500">
                Tap any question below to ask PU-Pulse immediately:
              </p>
              <div className="space-y-2">
                {[
                  'What time does voting start and close?',
                  'Can I vote with a downloadable copy of my PVC?',
                  'What happens if BVAS fails to read my fingerprint?',
                  'What if I accidentally spoil my ballot paper?',
                  'Can I stay at the polling unit after casting my vote?',
                  'Who gets priority voting on the queue?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuestionText(q)}
                    className="w-full text-left text-xs font-medium text-[#111827] bg-[#F4F6F3] hover:bg-[#E9EFEA] hover:text-[#14532D] border border-[#E2E8E4] rounded-lg px-3.5 py-2.5 transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className="border-t border-[#EEF2EF] pt-3 text-[11px] text-slate-500 space-y-1">
                <div><strong className="text-[#14532D]">Voting Hours:</strong> 8:30 AM – 2:30 PM</div>
                <div><strong className="text-[#14532D]">Requirement:</strong> Valid PVC / Downloadable Copy + BVAS</div>
              </div>
            </section>
          ) : (
            <section className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                <BookOpen className="w-4 h-4 text-[#14532D]" />
                INEC Officer Reference Guide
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
          )}

          {session!.role === 'officer' && outbox.length > 0 && (
            <section className="bg-white border border-[#E2E8E4] rounded-lg p-5 space-y-3">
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