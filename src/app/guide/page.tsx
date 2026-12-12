'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  GraduationCap,
  LogOut,
  Menu,
  Plus,
  Send,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Brand } from '@/components/pu-pulse-logo';
import { GuideItem, OFFLINE_INEC_GUIDE } from '@/lib/offline-guide';

const MANUAL_CACHE_KEY = 'pupulse_cached_manual_v1';
const SESSION_KEY = 'pupulse_field_session_v1';

type UserRole = 'voter' | 'trainee';

interface GuideSession {
  role: UserRole;
  email?: string;
  username?: string;
}

const VOTER_TOPICS = [
  'What time does voting start and close?',
  'Can I vote with a downloadable copy of my PVC?',
  'What happens if BVAS fails to read my fingerprint?',
  'What if I accidentally spoil my ballot paper?',
  'Can I stay at the polling unit after casting my vote?',
  'Who gets priority voting on the queue?',
];

const TRAINEE_STARTERS = [
  'What are my duties as APO III?',
  'How should the polling unit be arranged before 8:30 AM?',
  'What do I do if BVAS cannot scan a voter fingerprint?',
  'How is Form EC8A completed after counting?',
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

  // Collapsible sidebar (desktop open by default, mobile drawer closed by default)
  const [desktopSideCollapsed, setDesktopSideCollapsed] = useState(false);
  const [mobileSideOpen, setMobileSideOpen] = useState(false);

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
    setMobileSideOpen(false);
    localStorage.removeItem(SESSION_KEY);
  }

  function toggleSidebar() {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setMobileSideOpen((v) => !v);
    } else {
      setDesktopSideCollapsed((v) => !v);
    }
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

  async function handleAsk(overrideText?: string) {
    const currentQ = (overrideText ?? questionText).trim();
    if (!currentQ || !session || isChecking) return;
    if (!isOnline) {
      setAskError('An internet connection is required for Voter Guide and Ad-Hoc Training.');
      return;
    }

    setQuestionText('');
    setMobileSideOpen(false);
    setIsChecking(true);
    setAskError('');

    const priorHistory = chatHistory;
    setChatHistory((prev) => [...prev, { role: 'user', text: currentQ }]);

    try {
      const askRes = await fetch('/v1/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: currentQ,
          role: session.role,
          history: priorHistory,
        }),
      });
      const askData = await askRes.json();
      if (!askRes.ok || !askData?.answer) {
        setAskError(askData?.error?.message || 'Could not get an answer right now. Please try again.');
        return;
      }
      setChatHistory((prev) => [...prev, { role: 'assistant', text: askData.answer }]);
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
        <div className="authcard authcard-wide" style={{ maxWidth: 580 }}>
          <div className="head">
            <Brand />
            <span className="status-chip">
              <i className="dot" /> #AI4Elections · Public Guide
            </span>
          </div>
          <div className="body">
            <div>
              <h1>Welcome to PU-Pulse Guide</h1>
              <p className="lede">
                Select how you are using PU-Pulse today. Grounded strictly in uploaded 2026
                electoral guidelines.
              </p>
            </div>

            <div className="route-list">
              <a
                href="#voter"
                onClick={(e) => {
                  e.preventDefault();
                  setSelectedPortal('voter');
                }}
              >
                <span className="t" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Users size={18} aria-hidden="true" style={{ color: 'var(--green)' }} />
                  Voter Guide
                </span>
                <span className="s">
                  For citizens. Sign in with email to ask questions about voting hours, PVC, BVAS,
                  and your rights.
                </span>
                <span className="go">→</span>
              </a>

              <a
                href="#trainee"
                onClick={(e) => {
                  e.preventDefault();
                  setSelectedPortal('trainee');
                }}
              >
                <span className="t" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <GraduationCap size={18} aria-hidden="true" style={{ color: 'var(--green)' }} />
                  Ad-Hoc Staff Training
                </span>
                <span className="s">
                  For prospective POs &amp; APOs. Sign in with email to practice official polling
                  unit procedures.
                </span>
                <span className="go">→</span>
              </a>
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
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => {
                setSelectedPortal(null);
                setAuthError('');
                setAuthNotice('');
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" /> Back
            </button>
          </div>
          <div className="body">
            <div>
              <h1>
                {authMode === 'forgot'
                  ? 'Reset your password'
                  : selectedPortal === 'voter'
                  ? 'PU-Pulse Voter Guide'
                  : 'Ad-Hoc Staff Training'}
              </h1>
              <p className="lede">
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
                  <label htmlFor="field-name" className="field-label">Full name</label>
                  <input
                    id="field-name"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className="input"
                  />
                </div>
              )}
              <div>
                <label htmlFor="field-email" className="field-label">Email address</label>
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
                  <label htmlFor="field-password" className="field-label">Password</label>
                  <input
                    id="field-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                    className="input"
                  />
                  {authMode === 'login' && (
                    <div style={{ textAlign: 'right', marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        onClick={() => {
                          setAuthMode('forgot');
                          setAuthError('');
                          setAuthNotice('');
                        }}
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}
                </div>
              )}
              {authError && <div className="callout callout-err" role="alert">{authError}</div>}
              {authNotice && <div className="callout callout-ok">{authNotice}</div>}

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

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--rule)', paddingTop: 12 }}>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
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

  /* ---------------- 3. GEMINI-STYLE CHAT + COLLAPSIBLE REFERENCE SIDEBAR ---------------- */
  const activeSession = session!;
  const isVoter = activeSession.role === 'voter';
  const roleTitle = isVoter ? 'PU-Pulse Voter Guide' : 'PU-Pulse Ad-Hoc Training';
  const starterPrompts = isVoter ? VOTER_TOPICS.slice(0, 4) : TRAINEE_STARTERS;

  return (
    <main className="chat-shell">
      {mobileSideOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMobileSideOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* COLLAPSIBLE LEFT SIDEBAR (Like Gemini Sidebar) */}
      <aside
        className={`chat-side ${desktopSideCollapsed ? 'collapsed' : ''} ${
          mobileSideOpen ? 'open' : ''
        }`}
        aria-label="Guide reference sidebar"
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
          <button
            type="button"
            className="btn btn-green btn-sm btn-block"
            style={{ borderRadius: 10 }}
            onClick={() => {
              setChatHistory([]);
              setAskError('');
              setQuestionText('');
              setMobileSideOpen(false);
            }}
          >
            <Plus size={15} aria-hidden="true" /> New chat
          </button>

          {isVoter ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--mute)' }}>
                <BookOpen size={13} aria-hidden="true" /> Quick voter topics
              </div>
              {VOTER_TOPICS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAsk(q)}
                  style={{
                    textAlign: 'left',
                    fontSize: 13,
                    lineHeight: 1.4,
                    padding: '9px 11px',
                    borderRadius: 8,
                    border: '1px solid var(--rule)',
                    background: '#ffffff',
                    color: 'var(--ink)',
                    cursor: 'pointer',
                  }}
                >
                  {q}
                </button>
              ))}
              <div
                style={{
                  marginTop: 6,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--rule)',
                  background: '#ffffff',
                  fontSize: 12,
                  color: 'var(--mute)',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div>
                  <strong style={{ color: '#1d5c3d' }}>Voting Hours:</strong> 8:30 AM – 2:30 PM
                </div>
                <div>
                  <strong style={{ color: '#1d5c3d' }}>ID Required:</strong> Valid PVC / Downloadable Copy + BVAS
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--mute)' }}>
                <BookOpen size={13} aria-hidden="true" /> INEC Reference Guide
              </div>
              <input
                type="search"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder="Search BVAS, ballot, EC8A…"
                className="input"
                style={{ borderRadius: 8, minHeight: 38, fontSize: 14, padding: '6px 10px' }}
              />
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
                    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{item.title}</summary>
                    <ol style={{ margin: '8px 0 2px', paddingLeft: 18, color: 'var(--mute)', fontSize: 12 }}>
                      {item.self_fix_steps.map((step, i) => (
                        <li key={i} style={{ marginBottom: 3 }}>{step}</li>
                      ))}
                    </ol>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="chat-side-foot">
          <div style={{ fontSize: 12, color: 'var(--mute)' }}>
            Signed in as <strong style={{ color: 'var(--ink)' }}>{activeSession.username || activeSession.email}</strong>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm btn-block"
            style={{ borderRadius: 8, color: 'var(--red)', borderColor: 'var(--rule)' }}
            onClick={handleSignOut}
          >
            <LogOut size={14} aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      {/* MAIN FULL-HEIGHT CHAT COLUMN */}
      <div className="chat-main">
        <header className="chat-top">
          <div className="chat-top-left">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleSidebar}
              aria-label="Toggle reference sidebar"
              title="Toggle reference sidebar"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <div style={{ minWidth: 0 }}>
              <div className="chat-top-title">{roleTitle}</div>
              <div className="chat-top-sub">Grounded in uploaded 2026 INEC guidelines</div>
            </div>
          </div>

          <div className="chat-top-right">
            <span className={`pill-chip ${isOnline ? 'ok' : 'warn'}`} role="status" aria-live="polite">
              {isOnline ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
        </header>

        {/* SCROLLABLE MESSAGES (TOP TO BOTTOM) */}
        <div className="chat-feed">
          <div className="chat-feed-in">
            {!isOnline && (
              <div className="callout callout-warn">
                <strong>You are offline.</strong> An internet connection is required to ask new
                questions. Existing messages and the reference sidebar remain available.
              </div>
            )}

            {chatHistory.length === 0 ? (
              <div className="chat-empty">
                <Brand />
                <h1 style={{ fontSize: 'clamp(20px, 3vw, 26px)', fontWeight: 700 }}>
                  {isVoter
                    ? 'Ask anything about voting in Nigeria'
                    : 'Practice official INEC Polling Unit procedures'}
                </h1>
                <p className="mute" style={{ maxWidth: 460, fontSize: 14 }}>
                  {isVoter
                    ? 'Answers are strictly grounded in uploaded INEC electoral guidelines — zero voter PII stored.'
                    : 'Ask about PO and APO duties, BVAS accreditation, ballot rules, or open the sidebar for the reference manual.'}
                </p>
                <div className="chat-starters">
                  {starterPrompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="chat-starter-chip"
                      onClick={() => handleAsk(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatHistory.map((msg, i) => (
                <div
                  key={i}
                  className={msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}
                >
                  {msg.text}
                </div>
              ))
            )}

            {isChecking && (
              <div className="chat-bubble-ai" style={{ color: 'var(--mute)' }}>
                Checking official INEC guidelines…
              </div>
            )}

            {askError && (
              <div className="callout callout-err" role="alert">
                {askError}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </div>

        {/* PINNED BOTTOM INPUT BAR (Always Anchored Like Gemini) */}
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
        >
          <div className="chat-composer-in">
            <div className="chat-input-box">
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
                placeholder={
                  isVoter
                    ? 'Ask a question about voting, PVC, or BVAS…'
                    : 'Ask about Polling Unit procedures or APO duties…'
                }
              />
              <button
                type="submit"
                disabled={isChecking || !questionText.trim()}
                className="chat-send-btn"
              >
                <Send size={15} aria-hidden="true" />
                <span className="hide-xs">Send</span>
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--mute)', textAlign: 'center' }}>
              Zero voter PII stored · Open ☰ sidebar anytime for topics &amp; INEC manual
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}