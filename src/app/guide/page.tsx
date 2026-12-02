'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Wifi,
  WifiOff,
  Send,
  BookOpen,
  GraduationCap,
  HelpCircle,
  Users,
  LogOut,
  ArrowLeft,
} from 'lucide-react';
import {
  Button,
  Card,
  FormField,
  getFieldDescribedBy,
  Input,
  Textarea,
  Alert,
  Badge,
} from '@/components/ui';
import { GuideItem, OFFLINE_INEC_GUIDE } from '@/lib/offline-guide';
import { PuPulseLogo } from '@/components/pu-pulse-logo';

const MANUAL_CACHE_KEY = 'pupulse_cached_manual_v1';
const SESSION_KEY = 'pupulse_field_session_v1';

type UserRole = 'voter' | 'trainee';

interface GuideSession {
  role: UserRole;
  email?: string;
  username?: string;
}

export default function PuPulseGuidePage() {
  const [session, setSession] = useState<GuideSession | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<UserRole | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Email Auth State (Voter & Trainee)
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  // Manual & Q&A State
  const [manualItems, setManualItems] = useState<GuideItem[]>(OFFLINE_INEC_GUIDE);
  const [questionText, setQuestionText] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [askError, setAskError] = useState('');
  const [guideSearch, setGuideSearch] = useState('');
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

    const savedSession = localStorage.getItem(SESSION_KEY);
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession);
        if (parsed?.role === 'voter' || parsed?.role === 'trainee') {
          setSession(parsed);
        }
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

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  function saveSession(next: GuideSession) {
    setSession(next);
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setSelectedPortal(null);
  }

  function handleSignOut() {
    setSession(null);
    setSelectedPortal(null);
    setChatHistory([]);
    setAskError('');
    setQuestionText('');
    localStorage.removeItem(SESSION_KEY);
  }

  /* ---------------- VOTER / TRAINEE EMAIL AUTH ---------------- */
  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPortal) return;
    setAuthError('');
    setAuthNotice('');

    if (authMode === 'forgot') {
      if (!email.trim()) {
        setAuthError('Please enter your email address.');
        return;
      }
      setAuthLoading(true);
      try {
        const res = await fetch('/v1/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data?.error?.message || 'Unable to send password reset link.');
          return;
        }
        setAuthNotice(data?.message || 'If that email exists, a password reset link has been sent.');
      } catch {
        setAuthError('Internet connection required to reset your password.');
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (!email.trim() || !password.trim()) {
      setAuthError('Please enter your email and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/v1/auth/register' : '/v1/auth/login';
      const payload =
        authMode === 'register'
          ? {
              email: email.trim(),
              username: username.trim() || email.split('@')[0],
              password,
              role: selectedPortal === 'voter' ? 'VOTER' : 'TRAINEE',
            }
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

  /* ---------------- ONLINE AI CHAT HANDLER ---------------- */
  async function handleAsk() {
    if (!questionText.trim() || !session) return;
    if (!isOnline) {
      setAskError('An internet connection is required for Voter Guide and Ad-Hoc Training.');
      return;
    }

    const currentQ = questionText.trim();
    setQuestionText('');
    setIsChecking(true);
    setAskError('');

    try {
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
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', text: currentQ },
        { role: 'assistant', text: askData.answer },
      ]);
    } catch {
      setAskError('Could not reach the server. Please check your connection and try again.');
    } finally {
      setIsChecking(false);
    }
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
            <PuPulseLogo className="mx-auto h-11 w-11 shadow-sm" />
            <div className="inline-flex items-center gap-2 bg-[#E9EFEA] text-[#14532D] px-3 py-1 rounded-full text-xs font-bold">
              #AI4Elections Prototype • PU-Pulse Guide
            </div>
            <h1 className="text-2xl font-bold text-[#111827]">Welcome to PU-Pulse Guide</h1>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Select how you are using PU-Pulse today.
            </p>
            <p className="text-[11px] text-slate-400 max-w-md mx-auto">
              Independent prototype grounded in public electoral guidelines. Not an official INEC portal or approved for operational deployment.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto">
            <button
              type="button"
              onClick={() => setSelectedPortal('voter')}
              className="rounded-xl border border-[#E2E8E4] bg-white p-6 text-left space-y-3 shadow-sm transition hover:border-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2"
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
              type="button"
              onClick={() => setSelectedPortal('trainee')}
              className="rounded-xl border border-[#E2E8E4] bg-white p-6 text-left space-y-3 shadow-sm transition hover:border-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2"
            >
              <div className="w-10 h-10 rounded-lg bg-[#E9EFEA] text-[#14532D] flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#111827]">Ad-Hoc Staff Training</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                For prospective POs &amp; APOs. Sign in with email to practice official polling procedures.
              </p>
              <div className="text-xs font-semibold text-[#14532D] pt-1">Sign In / Register →</div>
            </button>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- 2. SIGN-IN / REGISTER SCREEN ---------------- */
  if (!session && selectedPortal) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink sm:p-6">
        <Card className="w-full max-w-md space-y-5 p-6 sm:p-7">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2"
            onClick={() => {
              setSelectedPortal(null);
              setAuthError('');
              setAuthNotice('');
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Back
          </Button>

          <div className="flex items-center gap-2.5">
            <PuPulseLogo className="h-9 w-9 shrink-0 shadow-sm" />
            <div>
              <h1 className="text-xl font-bold text-ink">
                {authMode === 'forgot'
                  ? 'Reset Your Password'
                  : selectedPortal === 'voter'
                  ? 'PU-Pulse Voter Guide'
                  : 'Ad-Hoc Staff Training'}
              </h1>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">
                {authMode === 'login'
                  ? 'Sign in with your email to continue.'
                  : authMode === 'register'
                  ? 'Create a free account with your email.'
                  : 'Enter your email address to receive a password reset link.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {authMode === 'register' && (
              <FormField
                id="field-name"
                label="Full name"
                hint="Optional; defaults to your email prefix."
              >
                <Input
                  id="field-name"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  aria-describedby={getFieldDescribedBy('field-name', { hint: true })}
                />
              </FormField>
            )}
            <FormField id="field-email" label="Email address" required>
              <Input
                id="field-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                aria-required="true"
              />
            </FormField>
            {authMode !== 'forgot' && (
              <>
                <FormField
                  id="field-password"
                  label="Password"
                  hint="At least 6 characters."
                  required
                >
                  <Input
                    id="field-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                    aria-required="true"
                    aria-describedby={getFieldDescribedBy('field-password', { hint: true })}
                  />
                </FormField>
                {authMode === 'login' && (
                  <div className="-mt-2 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAuthMode('forgot');
                        setAuthError('');
                        setAuthNotice('');
                      }}
                    >
                      Forgot password?
                    </Button>
                  </div>
                )}
              </>
            )}
            {authError && (
              <Alert tone="error" heading="Unable to continue">
                {authError}
              </Alert>
            )}
            {authNotice && <Alert tone="success">{authNotice}</Alert>}
            <Button type="submit" isLoading={authLoading} className="w-full">
              {authLoading
                ? 'Please wait...'
                : authMode === 'login'
                ? 'Sign In'
                : authMode === 'register'
                ? 'Create Account'
                : 'Send Reset Link'}
            </Button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setAuthError('');
                setAuthNotice('');
              }}
            >
              {authMode === 'login' ? 'Need an account? Sign Up' : 'Back to Sign In'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleDemoEmailLogin(selectedPortal)}
            >
              Demo Sign In
            </Button>
          </div>
        </Card>
      </main>
    );
  }

  /* ---------------- 3. ACTIVE VOTER / TRAINEE WORKSPACE ---------------- */
  const activeSession = session!;
  const roleTitle =
    activeSession.role === 'voter' ? 'PU-Pulse Voter Guide' : 'PU-Pulse Ad-Hoc Training';
  const roleSubtitle =
    activeSession.role === 'voter'
      ? `Signed in as ${activeSession.username || activeSession.email}`
      : `Trainee: ${activeSession.username || activeSession.email}`;

  return (
    <main className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#F4F6F3] text-[#111827]">
      <header className="shrink-0 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <PuPulseLogo className="h-8 w-8 shrink-0 shadow-sm" />
            <div className="min-w-0">
              <h1 className="break-words text-sm font-bold text-ink">{roleTitle}</h1>
              <p className="text-xs text-ink-muted">{roleSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              role="status"
              aria-live="polite"
              tone={isOnline ? 'success' : 'warning'}
              icon={isOnline ? Wifi : WifiOff}
            >
              {isOnline ? 'Online' : 'Offline'}
            </Badge>

            <Button type="button" variant="secondary" size="sm" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign Out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-6 px-4 pt-6 pb-6 sm:px-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Interactive Grounded AI Chat */}
        <div className="lg:col-span-7">
          <section className="bg-white border border-[#E2E8E4] rounded-xl flex flex-col h-[calc(100vh-120px)] shadow-sm overflow-hidden">
            {/* Chat Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                <HelpCircle className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 break-words">
                  {activeSession.role === 'voter'
                    ? 'PU-Pulse Voter Assistant'
                    : 'PU-Pulse Ad-Hoc Training Assistant'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  role="status"
                  aria-live="polite"
                  tone={isOnline ? 'success' : 'warning'}
                  icon={isOnline ? Wifi : WifiOff}
                >
                  {isOnline ? 'Chat online' : 'Chat offline'}
                </Badge>
                <Button
                  type="button"
                  variant="subtle"
                  size="sm"
                  onClick={() => {
                    setChatHistory([]);
                    setAskError('');
                    setQuestionText('');
                  }}
                >
                  + New Chat
                </Button>
              </div>
            </div>

            {/* Scrollable Messages Area */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {!isOnline && (
                <Alert tone="warning" heading="You are offline">
                  An internet connection is required for Voter Guide and Ad-Hoc Training. Existing
                  messages remain visible.
                </Alert>
              )}
              {chatHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                  <PuPulseLogo className="h-10 w-10 shadow-sm" />
                  <h2 className="text-sm font-bold text-[#111827]">
                    {activeSession.role === 'voter'
                      ? 'Ask anything about voting in Nigeria'
                      : 'Practice official INEC Polling Unit procedures'}
                  </h2>
                  <p className="text-xs text-slate-500 max-w-sm">
                    {activeSession.role === 'voter'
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
                      className={`max-w-[85%] break-words rounded-xl px-4 py-3 text-xs whitespace-pre-line leading-relaxed ${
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
                <Alert tone="error" heading="Could not send">
                  {askError}
                </Alert>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Pinned Bottom Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="space-y-2 border-t border-[#E2E8E4] bg-white p-3.5"
            >
              <label
                htmlFor="field-chat-input"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Ask a question
              </label>
              <div className="flex items-end gap-2">
                <Textarea
                  id="field-chat-input"
                  rows={1}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAsk();
                    }
                  }}
                  placeholder="Type your question and press Enter..."
                  className="min-w-0 flex-1 resize-none rounded-control border border-line-strong bg-surface-muted px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <Button
                  type="submit"
                  size="md"
                  isLoading={isChecking}
                  disabled={!questionText.trim()}
                  className="shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" /> Send
                </Button>
              </div>
            </form>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Role-Specific Companion Panel */}
        <div className="lg:col-span-5 space-y-4">
          {activeSession.role === 'voter' ? (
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
                    className="w-full text-left text-xs font-medium text-[#111827] bg-[#F4F6F3] hover:bg-[#E9EFEA] hover:text-[#14532D] border border-[#E2E8E4] rounded-lg px-3.5 py-2.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2"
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
              <FormField id="field-guide-search" label="Search the reference guide">
                <Input
                  id="field-guide-search"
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
          )}
        </div>
      </div>
    </main>
  );
}