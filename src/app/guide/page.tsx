'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  GraduationCap,
  HelpCircle,
  LogOut,
  Send,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Brand, LogoMark } from '@/components/pu-pulse-logo';
import { GuideItem, OFFLINE_INEC_GUIDE } from '@/lib/offline-guide';

const MANUAL_CACHE_KEY = 'pupulse_cached_manual_v1';
const SESSION_KEY = 'pupulse_field_session_v1';

type UserRole = 'voter' | 'trainee';

interface GuideSession {
  role: UserRole;
  email?: string;
  username?: string;
}

const QUICK_VOTER_TOPICS = [
  'What time does voting start and close?',
  'Can I vote with a downloadable copy of my PVC?',
  'What happens if BVAS fails to read my fingerprint?',
  'What if I accidentally spoil my ballot paper?',
  'Can I stay at the polling unit after casting my vote?',
  'Who gets priority voting on the queue?',
];

export default function PuPulseGuidePage() {
  const [session, setSession] = useState<GuideSession | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<UserRole | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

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
      <main className="authpage">
        <div className="authcard authcard-wide" style={{ maxWidth: 680 }}>
          <div className="head">
            <Brand />
            <span className="status-chip">
              <i className="dot" />
              #AI4Elections · Public Guide
            </span>
          </div>

          <div className="body">
            <div>
              <h1>Welcome to PU-Pulse Guide</h1>
              <p className="lede" style={{ marginTop: 6 }}>
                Select how you are using PU-Pulse today. Grounded strictly in uploaded 2026
                electoral guidelines.
              </p>
            </div>

            <div className="route-list">
              <button
                type="button"
                onClick={() => setSelectedPortal('voter')}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  alignItems: 'center',
                  gap: '4px 16px',
                  padding: '16px 18px',
                  textAlign: 'left',
                  background: 'var(--bg)',
                  border: '1px solid var(--rule)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  color: 'inherit',
                }}
              >
                <div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 16 }}>
                    <Users size={18} style={{ color: 'var(--green)' }} aria-hidden="true" />
                    Voter Guide
                  </div>
                  <div className="mute" style={{ fontSize: 14, marginTop: 4 }}>
                    For citizens. Sign in with email to ask questions about voting hours, PVC, BVAS,
                    and your rights.
                  </div>
                </div>
                <ArrowRight size={20} style={{ color: 'var(--green)' }} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setSelectedPortal('trainee')}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  alignItems: 'center',
                  gap: '4px 16px',
                  padding: '16px 18px',
                  textAlign: 'left',
                  background: 'var(--bg)',
                  border: '1px solid var(--rule)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  color: 'inherit',
                }}
              >
                <div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 16 }}>
                    <GraduationCap size={18} style={{ color: 'var(--green)' }} aria-hidden="true" />
                    Ad-Hoc Staff Training
                  </div>
                  <div className="mute" style={{ fontSize: 14, marginTop: 4 }}>
                    For prospective POs &amp; APOs. Sign in with email to practice official polling
                    unit procedures.
                  </div>
                </div>
                <ArrowRight size={20} style={{ color: 'var(--green)' }} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="foot">
            <span>
              Independent prototype grounded in public electoral guidelines. Not an official INEC
              portal.
            </span>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- 2. SIGN-IN / REGISTER SCREEN ---------------- */
  if (!session && selectedPortal) {
    return (
      <main className="authpage">
        <div className="authcard">
          <div className="head">
            <Brand />
            <span className="status-chip">
              {selectedPortal === 'voter' ? 'Voter guide' : 'Ad-hoc training'}
            </span>
          </div>

          <div className="body">
            <div>
              <button
                type="button"
                className="link"
                style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, marginBottom: 8 }}
                onClick={() => {
                  setSelectedPortal(null);
                  setAuthError('');
                  setAuthNotice('');
                }}
              >
                <ArrowLeft size={14} aria-hidden="true" /> Choose role
              </button>
              <h1>
                {authMode === 'forgot'
                  ? 'Reset your password'
                  : selectedPortal === 'voter'
                  ? 'PU-Pulse Voter Guide'
                  : 'Ad-Hoc Staff Training'}
              </h1>
              <p className="lede" style={{ marginTop: 4 }}>
                {authMode === 'login'
                  ? 'Sign in with your email to continue.'
                  : authMode === 'register'
                  ? 'Create a free account with your email.'
                  : 'Enter your email address to receive a password reset link.'}
              </p>
            </div>

            <form onSubmit={handleEmailAuth} className="form-grid">
              {authMode === 'register' && (
                <div>
                  <label htmlFor="field-name" className="field-label">
                    Full name
                  </label>
                  <input
                    id="field-name"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className="input"
                  />
                  <p className="field-hint">Optional; defaults to your email prefix.</p>
                </div>
              )}

              <div>
                <label htmlFor="field-email" className="field-label">
                  Email address
                </label>
                <input
                  id="field-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="input"
                />
              </div>

              {authMode !== 'forgot' && (
                <div>
                  <label htmlFor="field-password" className="field-label">
                    Password
                  </label>
                  <input
                    id="field-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                    className="input"
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span className="field-hint" style={{ margin: 0 }}>At least 6 characters.</span>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        className="link"
                        style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: 13 }}
                        onClick={() => {
                          setAuthMode('forgot');
                          setAuthError('');
                          setAuthNotice('');
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                </div>
              )}

              {authError && (
                <div className="callout callout-err" role="alert">
                  {authError}
                </div>
              )}
              {authNotice && (
                <div className="callout callout-ok" role="status">
                  {authNotice}
                </div>
              )}

              <button type="submit" disabled={authLoading} className="btn btn-block btn-green">
                {authLoading
                  ? 'Please wait…'
                  : authMode === 'login'
                  ? 'Sign in'
                  : authMode === 'register'
                  ? 'Create account'
                  : 'Send reset link'}
              </button>
            </form>

            <div className="form-row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ flex: 1 }}
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setAuthError('');
                  setAuthNotice('');
                }}
              >
                {authMode === 'login' ? 'Need an account? Sign up' : 'Back to sign in'}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleDemoEmailLogin(selectedPortal)}
              >
                Demo sign in
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  /* ---------------- 3. ACTIVE VOTER / TRAINEE WORKSPACE (SUNLIGHT-FIRST) ---------------- */
  const activeSession = session!;
  const roleTitle =
    activeSession.role === 'voter' ? 'PU-Pulse Voter Guide' : 'PU-Pulse Ad-Hoc Training';
  const roleSubtitle =
    activeSession.role === 'voter'
      ? `Signed in as ${activeSession.username || activeSession.email}`
      : `Trainee: ${activeSession.username || activeSession.email}`;

  return (
    <main className="fieldapp">
      <header className="f-head">
        <div className="f-head-in">
          <div>
            <Brand pulse="#5fd08f" />
            <div className="f-pu">{roleTitle}</div>
            <div className="f-sub">{roleSubtitle}</div>
          </div>
          <div className="f-head-actions">
            <button
              type="button"
              onClick={handleSignOut}
              className="f-head-link"
              style={{ background: 'none', border: '1px solid rgba(255,255,255,0.28)', borderRadius: 6, padding: '6px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <div className={`f-conn ${isOnline ? 'on' : 'off'}`} role="status" aria-live="polite">
        <div className="f-conn-in">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {isOnline ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
            {isOnline ? 'Online · Grounded INEC AI active' : 'Offline · Internet required for AI chat'}
          </span>
          <span>Zero voter PII stored</span>
        </div>
      </div>

      <div className="f-wrap">
        {/* LEFT COLUMN: Interactive Grounded AI Chat */}
        <div className="f-col">
          <section className="f-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 540 }}>
            <div className="f-card-head">
              <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <HelpCircle size={17} aria-hidden="true" />
                {activeSession.role === 'voter'
                  ? 'PU-Pulse Voter Assistant'
                  : 'PU-Pulse Ad-Hoc Training Assistant'}
              </h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setChatHistory([]);
                  setAskError('');
                  setQuestionText('');
                }}
              >
                + New chat
              </button>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                padding: 16,
                overflowY: 'auto',
                maxHeight: 460,
                background: '#fafbf9',
              }}
            >
              {!isOnline && (
                <div className="callout callout-warn" style={{ fontSize: 13 }}>
                  <strong>You are offline.</strong> An internet connection is required for Voter
                  Guide and Ad-Hoc Training. Existing messages remain visible.
                </div>
              )}

              {chatHistory.length === 0 ? (
                <div style={{ margin: 'auto', textAlign: 'center', padding: '24px 12px', maxWidth: 400 }}>
                  <div style={{ display: 'inline-flex', padding: 10, borderRadius: 8, background: '#15171a', color: '#fff', marginBottom: 10 }}>
                    <LogoMark size={24} pulse="#5fd08f" />
                  </div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
                    {activeSession.role === 'voter'
                      ? 'Ask anything about voting in Nigeria'
                      : 'Practice official INEC Polling Unit procedures'}
                  </h3>
                  <p className="f-note">
                    {activeSession.role === 'voter'
                      ? 'Try: "Can I vote with a downloadable copy of my PVC?" or "What happens if I accidentally spoil my ballot paper?"'
                      : 'Try: "What are my duties as APO III?" or "How should the polling unit be arranged?"'}
                  </p>
                </div>
              ) : (
                chatHistory.map((msg, i) => (
                  <div
                    key={i}
                    style={{
                      alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '86%',
                      padding: '10px 14px',
                      borderRadius: 8,
                      fontSize: 14,
                      lineHeight: 1.5,
                      whiteSpace: 'pre-line',
                      wordBreak: 'break-word',
                      background: msg.role === 'user' ? 'var(--green)' : '#ffffff',
                      color: msg.role === 'user' ? '#ffffff' : 'var(--ink)',
                      border: msg.role === 'user' ? 'none' : '1px solid #c9cdd2',
                    }}
                  >
                    {msg.text}
                  </div>
                ))
              )}

              {isChecking && (
                <div
                  style={{
                    alignSelf: 'flex-start',
                    padding: '10px 14px',
                    borderRadius: 8,
                    fontSize: 13,
                    background: '#ffffff',
                    border: '1px solid #c9cdd2',
                    color: 'var(--mute)',
                  }}
                >
                  PU-Pulse is checking the official INEC manual…
                </div>
              )}

              {askError && (
                <div className="callout callout-err" role="alert">
                  {askError}
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              style={{
                borderTop: '1px solid #c9cdd2',
                padding: 14,
                background: '#ffffff',
                display: 'grid',
                gap: 8,
              }}
            >
              <label htmlFor="field-chat-input" className="field-label" style={{ margin: 0 }}>
                Ask a question
              </label>
              <div className="toolbar" style={{ flexWrap: 'nowrap' }}>
                <textarea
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
                  placeholder="Type your question and press Enter…"
                  className="input"
                  style={{ resize: 'none', minHeight: 42 }}
                />
                <button
                  type="submit"
                  disabled={isChecking || !questionText.trim()}
                  className="btn btn-green"
                >
                  <Send size={15} aria-hidden="true" /> Send
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* RIGHT COLUMN: Quick Voter Topics OR INEC Reference Guide */}
        <div className="f-col">
          {activeSession.role === 'voter' ? (
            <section className="f-card">
              <div className="f-card-head">
                <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={16} aria-hidden="true" /> Quick voter topics
                </h2>
                <span className="f-label">Tap to fill</span>
              </div>
              <div className="f-card-body">
                <p className="f-note" style={{ marginTop: 0 }}>
                  Tap any question below to ask PU-Pulse immediately:
                </p>
                <div style={{ display: 'grid', gap: 8 }}>
                  {QUICK_VOTER_TOPICS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuestionText(q)}
                      className="btn btn-outline"
                      style={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: 13 }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <div
                  style={{
                    borderTop: '1px solid #c9cdd2',
                    paddingTop: 12,
                    fontSize: 13,
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <div>
                    <strong style={{ color: 'var(--green)' }}>Voting Hours:</strong> 8:30 AM – 2:30 PM
                  </div>
                  <div>
                    <strong style={{ color: 'var(--green)' }}>Requirement:</strong> Valid PVC / Downloadable Copy + BVAS
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className="f-card">
              <div className="f-card-head">
                <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={16} aria-hidden="true" /> INEC officer reference guide
                </h2>
                <span className="f-label">{filteredGuide.length} topics</span>
              </div>
              <div className="f-card-body" style={{ paddingBottom: 0 }}>
                <label htmlFor="field-guide-search" className="field-label">
                  Search the reference guide
                </label>
                <input
                  id="field-guide-search"
                  type="search"
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  placeholder="Search BVAS, accreditation, ballot, EC8A…"
                  className="input"
                />
              </div>
              <div className="f-manual" style={{ marginTop: 12, borderTop: '1px solid #c9cdd2', maxHeight: 440, overflowY: 'auto' }}>
                {filteredGuide.length === 0 && (
                  <p className="f-card-body f-note">No topic matches that search.</p>
                )}
                {filteredGuide.slice(0, 25).map((item) => (
                  <details key={item.id}>
                    <summary>
                      <span>{item.title}</span>
                      <span className="ch">{item.category}</span>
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
          )}
        </div>
      </div>
    </main>
  );
}
