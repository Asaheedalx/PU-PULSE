'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  KeyRound,
  LogOut,
  AlertTriangle,
  Radio,
  X,
  Lock,
  Wrench,
  ClipboardCheck,
  BookOpen,
  Send,
  MapPin,
  Menu,
  RefreshCw,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  FormField,
  getFieldDescribedBy,
  Input,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  type BadgeTone,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { GuideItem } from '@/lib/offline-guide';
import { PuPulseLogo } from '@/components/pu-pulse-logo';

interface WardSession {
  role: 'RATECH' | 'SPO';
  code: string;
  ward: string;
}

interface FieldAlert {
  id: string;
  pu_id: string;
  state?: string | null;
  lga?: string | null;
  ward?: string | null;
  channel: string;
  severity: string;
  issue_code: string;
  issue_title: string;
  explanation: string;
  pu_context?: {
    state?: string;
    lga?: string;
    ward?: string;
    settlement?: string;
    registered_voters?: number;
    network_coverage?: string;
    distance_to_lga_hq_km?: number;
  } | null;
  raw_sms: string;
  status: 'OPEN' | 'DISPATCHED';
  claimed_by?: string | null;
  claimed_at?: string | null;
  timestamp_utc: string;
}

interface PriorityUnit {
  pu_id: string;
  state: string;
  lga: string;
  ward: string;
  registered_voters: number;
  distance_to_lga_hq_km: number;
  network_coverage: string;
  risk_probability: number;
  risk_tier: 'HIGH' | 'MEDIUM' | 'LOW';
  top_drivers: string[];
}

interface PollingUnit {
  pu_id: string;
  state: string;
  lga: string;
  ward: string;
  registered_voters: number;
}

const WARD_SESSION_KEY = 'populse_ward_officer_v1';

const QUICK_SMS_REPLIES = [
  'Hold BVAS power button 10s to hard-reboot, then retry.',
  'Switch BVAS to Facial Accreditation mode under shade.',
  'Officer en route to your Polling Unit — ETA 20 mins.',
];

function formatTime(iso?: string | null) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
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

function AlertStatusBadge({ alert }: { alert: FieldAlert }) {
  if (alert.status !== 'DISPATCHED') {
    return (
      <Badge tone="warning" icon={AlertTriangle} className="shrink-0 whitespace-nowrap">
        Pending
      </Badge>
    );
  }
  const isSiteVisit = alert.claimed_by?.includes('Site Visit');
  return (
    <Badge tone="success" icon={CheckCircle2} className="shrink-0 whitespace-nowrap">
      {isSiteVisit ? 'Resolved' : 'Responded'} {formatTime(alert.claimed_at)}
    </Badge>
  );
}

export default function WardSupportDesk() {
  const [session, setSession] = useState<WardSession | null>(null);
  const [wardCodeInput, setWardCodeInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<'alerts' | 'priority' | 'codes' | 'manual'>('alerts');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [spoFilter, setSpoFilter] = useState<'ALL' | 'SPO' | 'RATECH'>('ALL');
  const [alerts, setAlerts] = useState<FieldAlert[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [priorityUnits, setPriorityUnits] = useState<PriorityUnit[]>([]);
  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [manual, setManual] = useState<GuideItem[]>([]);
  const [manualSearch, setManualSearch] = useState('');

  const [replyText, setReplyText] = useState('');
  const [handlingId, setHandlingId] = useState<string | null>(null);

  const [selectedPuForCode, setSelectedPuForCode] = useState('');
  const [issuedCodeMsg, setIssuedCodeMsg] = useState('');

  const [showDemoSms, setShowDemoSms] = useState(false);
  const [smsInput, setSmsInput] = useState('');
  const [smsError, setSmsError] = useState('');
  const [savingSms, setSavingSms] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(WARD_SESSION_KEY);
    if (saved) {
      try {
        setSession(JSON.parse(saved));
      } catch {}
    }
  }, []);

  async function loadData() {
    setRefreshing(true);
    try {
      const [aRes, lRes, pRes, mRes] = await Promise.all([
        fetch('/v1/alerts').then((r) => r.json()).catch(() => ({ alerts: [] })),
        fetch('/v1/logistics/predict?limit=10').then((r) => r.json()).catch(() => ({})),
        fetch('/v1/polling-units').then((r) => r.json()).catch(() => ({ units: [] })),
        fetch('/v1/manual').then((r) => r.json()).catch(() => ({ items: [] })),
      ]);

      if (Array.isArray(aRes.alerts)) setAlerts(aRes.alerts);
      if (Array.isArray(lRes.predictions)) setPriorityUnits(lRes.predictions);
      if (Array.isArray(pRes.units)) setPus(pRes.units);
      if (Array.isArray(mRes.items)) setManual(mRes.items);
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!session) return;
    loadData();
    const timer = setInterval(() => {
      fetch('/v1/alerts')
        .then((r) => r.json())
        .then((aRes) => {
          if (Array.isArray(aRes.alerts)) setAlerts(aRes.alerts);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [session]);

  const visibleAlerts = useMemo(() => {
    if (!session) return [];
    if (session.role === 'RATECH') {
      return alerts.filter((a) => a.channel?.toUpperCase() === 'RATECH');
    }
    if (spoFilter === 'ALL') return alerts;
    return alerts.filter((a) => a.channel?.toUpperCase() === spoFilter);
  }, [alerts, session, spoFilter]);

  const selectedAlert = useMemo(
    () => visibleAlerts.find((a) => a.id === selectedId) || visibleAlerts[0] || null,
    [visibleAlerts, selectedId]
  );

  const pendingCount = useMemo(
    () => visibleAlerts.filter((a) => a.status === 'OPEN').length,
    [visibleAlerts]
  );
  const handledCount = visibleAlerts.length - pendingCount;
  const responseRate = visibleAlerts.length
    ? Math.round((handledCount / visibleAlerts.length) * 100)
    : 100;

  const wardPus = useMemo(() => {
    if (!session) return [];
    const exact = pus.filter((u) => u.ward.toLowerCase() === session.ward.toLowerCase());
    return exact.length > 0 ? exact : pus.slice(0, 30);
  }, [pus, session]);

  const filteredManual = useMemo(() => {
    const q = manualSearch.toLowerCase();
    return manual.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.self_fix_steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [manual, manualSearch]);

  async function handleCodeLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    if (!wardCodeInput.trim()) {
      setLoginError('Enter your Ward Access Code issued by INEC ICT.');
      return;
    }
    try {
      const res = await fetch('/v1/field/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: wardCodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data?.error?.message || 'Invalid or revoked access code.');
        return;
      }
      const role = data.activation.role;
      if (role !== 'RATECH' && role !== 'SPO') {
        setLoginError('This code is for a Polling Unit Officer. Please use PU-Pulse Officer.');
        return;
      }
      const nextSession: WardSession = {
        role,
        code: data.activation.code,
        ward: data.activation.scope_id,
      };
      setSession(nextSession);
      localStorage.setItem(WARD_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      setLoginError('Unable to verify code. Try the Demo Sign-In buttons below.');
    }
  }

  function handleDemoSignIn(role: 'RATECH' | 'SPO') {
    const nextSession: WardSession = {
      role,
      code: role === 'RATECH' ? 'RAT-BENUE-2027' : 'SPO-BENUE-2027',
      ward: 'Benue L1-W1',
    };
    setSession(nextSession);
    localStorage.setItem(WARD_SESSION_KEY, JSON.stringify(nextSession));
    setActiveTab('alerts');
  }

  function handleSignOut() {
    setSession(null);
    localStorage.removeItem(WARD_SESSION_KEY);
  }

  function handleSelectAlert(id: string) {
    setSelectedId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        document
          .getElementById('ward-alert-detail')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  /* ---------------- WARD OFFICER SIGN-IN SCREEN ---------------- */
  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas-command p-4 text-ink sm:p-6">
        <Card className="w-full max-w-md space-y-5 p-6 sm:p-7">
          <div className="flex items-center gap-2.5">
            <PuPulseLogo className="h-9 w-9 shrink-0 shadow-sm" />
            <div className="flex items-center gap-1.5 text-brand">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-wider">
                PU-Pulse Ward • Support Desk
              </span>
            </div>
          </div>
          <div>
            <h1 className="text-xl font-bold text-ink">RATECH &amp; SPO Sign In</h1>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              Sign in with your Ward Access Code to manage Polling Unit support in your Ward.
            </p>
          </div>

          <form onSubmit={handleCodeLogin} className="space-y-4">
            <FormField
              id="ward-access-code"
              label="Ward Access Code"
              hint="Issued by INEC ICT for your ward."
              error={loginError}
              required
            >
              <Input
                id="ward-access-code"
                type="text"
                value={wardCodeInput}
                onChange={(e) => setWardCodeInput(e.target.value)}
                placeholder="e.g. RAT-BENUE-A1B2"
                className="font-mono"
                aria-invalid={loginError ? true : undefined}
                aria-required="true"
                aria-describedby={getFieldDescribedBy('ward-access-code', {
                  hint: !loginError,
                  error: loginError,
                })}
                autoComplete="off"
              />
            </FormField>
            <Button type="submit" className="w-full">
              Sign In to Ward Desk
            </Button>
          </form>

          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-center text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Quick Demo Access (Benue L1-W1)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="subtle"
                onClick={() => handleDemoSignIn('RATECH')}
                className="w-full"
              >
                <Wrench className="h-4 w-4" aria-hidden="true" /> Sign in as RATECH
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleDemoSignIn('SPO')}
                className="w-full"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Sign in as SPO
              </Button>
            </div>
          </div>
        </Card>
      </main>
    );
  }

  /* ---------------- ACTION HANDLERS ---------------- */
  async function handleResolve(alertId: string, method: 'SITE_VISIT' | 'SMS_REPLY') {
    if (!session) return;
    setHandlingId(alertId);
    const note =
      method === 'SITE_VISIT'
        ? `${session.role} • Resolved on Site Visit`
        : `${session.role} • SMS Sent: "${replyText.trim() || 'Support dispatched'}"`;

    try {
      const res = await fetch(`/v1/alerts/${alertId}/claim`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimed_by: note }),
      });
      if (res.ok) {
        const data = await res.json();
        setAlerts((prev) =>
          prev.map((a) =>
            a.id === alertId
              ? {
                  ...a,
                  status: 'DISPATCHED',
                  claimed_by: data.claimed_by || note,
                  claimed_at: data.claimed_at || new Date().toISOString(),
                }
              : a
          )
        );
        setReplyText('');
      }
    } finally {
      setHandlingId(null);
    }
  }

  async function handleIssuePuCode(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPuForCode || !session) return;
    const pu = pus.find((u) => u.pu_id === selectedPuForCode);
    const res = await fetch('/v1/admin/codes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'PO',
        scope_id: selectedPuForCode,
        state: pu?.state || '',
        lga: pu?.lga || '',
        issued_by: `RATECH (${session.ward})`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setIssuedCodeMsg(`Access Code for ${selectedPuForCode}: ${data.code}`);
      setSelectedPuForCode('');
    }
  }

  async function handleDemoSmsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!smsInput.trim()) return;
    setSavingSms(true);
    setSmsError('');
    try {
      const res = await fetch('/v1/sms/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sms: smsInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSmsError(data?.error?.message || 'Could not verify this SMS.');
      } else {
        setSmsInput('');
        setShowDemoSms(false);
        await loadData();
        if (data?.decoded?.id) setSelectedId(data.decoded.id);
      }
    } catch {
      setSmsError('Network error.');
    } finally {
      setSavingSms(false);
    }
  }

  const navItems = [
    {
      id: 'alerts',
      label: session.role === 'RATECH' ? 'BVAS & Tech Alerts' : 'Ward Alerts',
      icon: Radio,
      badge: pendingCount,
      show: true,
    },
    {
      id: 'codes',
      label: 'Issue PU Code',
      icon: KeyRound,
      badge: null,
      show: session.role === 'RATECH',
    },
    {
      id: 'priority',
      label: 'Priority Units',
      icon: MapPin,
      badge: priorityUnits.length,
      show: true,
    },
    {
      id: 'manual',
      label: 'INEC Manual',
      icon: BookOpen,
      badge: null,
      show: true,
    },
  ].filter((n) => n.show);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas-command text-ink">
      {/* MOBILE OVERLAY */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* LOCKED DARK EXECUTIVE SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col justify-between bg-navy text-slate-200 transition-transform duration-200 motion-reduce:transition-none lg:static ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
            <div className="flex items-center gap-2.5">
              <PuPulseLogo className="h-8 w-8 shrink-0 shadow-sm" />
              <span className="text-sm font-bold tracking-wide text-white">PU-Pulse Ward</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-control p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 lg:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2 p-4">
            <p className="mb-2 px-3 text-xs font-bold uppercase tracking-widest text-slate-400">
              {session.role} Operations
            </p>
            <nav className="space-y-1" aria-label="Ward desk sections">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setActiveTab(item.id as any);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-control px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                      active
                        ? 'bg-brand text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" aria-hidden="true" /> {item.label}
                    </span>
                    {item.badge !== null && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-xs ${
                          active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-control border border-rose-900/60 bg-rose-950/60 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-900/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign Out
          </button>
        </div>
      </aside>

      {/* MAIN SHELL (HEADER LOCKED, ONLY MAIN CONTENT SCROLLS) */}
      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3 sm:px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-control p-1.5 text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-ink">
                {session.role === 'RATECH'
                  ? 'RATECH Technical Support Desk'
                  : 'SPO Ward Supervision Desk'}
              </h1>
              <p className="truncate text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Ward: {session.ward} • SMS Gateway Connected
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={loadData}
              aria-label="Refresh alerts"
              title="Refresh alerts"
              className="rounded-full border border-line p-2 text-ink-secondary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
                aria-hidden="true"
              />
            </button>

            <Button
              type="button"
              size="sm"
              onClick={() => setShowDemoSms((v) => !v)}
              aria-expanded={showDemoSms}
              aria-controls={showDemoSms ? 'demo-sms-simulator' : undefined}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Simulate SMS (Demo)</span>
              <span className="sr-only sm:hidden">Simulate SMS (Demo)</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-3 pb-6 sm:px-4 lg:px-8">
          <div className="mx-auto w-full max-w-7xl space-y-4">
            {/* DEMO SMS SIMULATOR DRAWER */}
            {showDemoSms && (
              <Card id="demo-sms-simulator" className="border-brand-border p-4">
                <form onSubmit={handleDemoSmsSubmit} className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-ink">Demo SMS simulator</h2>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        Paste an SMS from PU-Pulse Officer. Live 2G SMS alerts also appear here
                        automatically every 5 seconds.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDemoSms(false)}
                      aria-label="Close demo SMS simulator"
                      className="rounded-control p-1.5 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <FormField
                      id="demo-sms-text"
                      label="SMS text"
                      className="min-w-0 flex-1"
                      required
                    >
                      <Input
                        id="demo-sms-text"
                        type="text"
                        value={smsInput}
                        onChange={(e) => setSmsInput(e.target.value)}
                        placeholder="Paste SMS copied from PU-Pulse Officer..."
                        className="font-mono"
                        aria-required="true"
                      />
                    </FormField>
                    <Button
                      type="submit"
                      isLoading={savingSms}
                      disabled={!smsInput.trim()}
                      className="w-full sm:w-auto"
                    >
                      {savingSms ? 'Verifying...' : 'Deliver'}
                    </Button>
                  </div>

                  {smsError && <Alert tone="error">{smsError}</Alert>}
                </form>
              </Card>
            )}

            {/* TAB 1: ALERTS */}
            {activeTab === 'alerts' && (
              <>
                <section className="grid grid-cols-3 gap-2 bg-canvas-command pb-2 pt-4 sm:gap-4 lg:sticky lg:top-0 lg:z-10">
                  <Card className="border-l-4 border-l-brand px-3 py-2.5 sm:px-4 sm:py-3">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-xs">
                      {session.role === 'SPO' ? 'Ward Alerts' : 'RATECH Alerts'}
                    </p>
                    <p className="mt-1 text-xl font-bold text-ink sm:text-2xl">
                      {visibleAlerts.length}
                    </p>
                  </Card>
                  <Card className="border-l-4 border-l-warning px-3 py-2.5 sm:px-4 sm:py-3">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-xs">
                      Pending
                    </p>
                    <p className="mt-1 text-xl font-bold text-warning sm:text-2xl">
                      {pendingCount}
                    </p>
                  </Card>
                  <Card className="border-l-4 border-l-success px-3 py-2.5 sm:px-4 sm:py-3">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-xs">
                      Responded ({responseRate}%)
                    </p>
                    <p className="mt-1 text-xl font-bold text-success sm:text-2xl">
                      {handledCount}
                    </p>
                  </Card>
                </section>

                <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                  <Card className="flex min-w-0 flex-col overflow-hidden lg:col-span-7 lg:h-[calc(100vh-14.5rem)]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-card py-3.5">
                      <h2 className="text-base font-bold text-ink">
                        {session.role === 'SPO'
                          ? 'Ward Field Alerts (SPO Oversight)'
                          : 'Incoming RATECH Alerts'}
                      </h2>
                      {session.role === 'SPO' && (
                        <div
                          role="group"
                          aria-label="Filter alerts by desk"
                          className="flex rounded-control border border-line bg-surface-subtle p-0.5"
                        >
                          {(['ALL', 'SPO', 'RATECH'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              aria-pressed={spoFilter === f}
                              onClick={() => setSpoFilter(f)}
                              className={cn(
                                'rounded px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30',
                                spoFilter === f
                                  ? 'bg-brand text-white'
                                  : 'text-ink-secondary hover:bg-surface hover:text-ink'
                              )}
                            >
                              {f === 'ALL' ? 'All Ward' : f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Mobile: stacked alert cards */}
                    <div className="divide-y divide-line lg:hidden">
                      {visibleAlerts.length === 0 ? (
                        <p className="px-card py-10 text-center text-sm text-ink-muted">
                          No alerts right now.
                        </p>
                      ) : (
                        visibleAlerts.map((a) => {
                          const isSelected = selectedAlert?.id === a.id;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => handleSelectAlert(a.id)}
                              aria-pressed={isSelected}
                              className={cn(
                                'w-full min-w-0 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand',
                                isSelected ? 'bg-brand-tint' : 'hover:bg-surface-subtle'
                              )}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-mono text-sm font-bold text-ink">
                                  {a.pu_id}
                                </p>
                                <AlertStatusBadge alert={a} />
                              </div>
                              <p className="mt-1.5 break-words text-sm font-semibold leading-snug text-ink">
                                {a.issue_title || a.issue_code}
                              </p>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <Badge tone="neutral">Desk: {a.channel}</Badge>
                                {a.severity ? (
                                  <Badge tone={severityTone(a.severity)}>
                                    Severity: {severityLabel(a.severity)}
                                  </Badge>
                                ) : null}
                                <span className="text-xs text-ink-muted">
                                  Received {formatTime(a.timestamp_utc)}
                                </span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Desktop: existing alert table */}
                    <TableContainer className="hidden min-h-0 flex-1 overflow-y-auto lg:block">
                      <Table className="min-w-[720px]" aria-label="Ward field alerts">
                        <TableHead>
                          <TableRow className="hover:bg-transparent">
                            <TableHeaderCell>Date &amp; Time</TableHeaderCell>
                            <TableHeaderCell>Unit</TableHeaderCell>
                            <TableHeaderCell>Reported Problem</TableHeaderCell>
                            <TableHeaderCell>Desk</TableHeaderCell>
                            <TableHeaderCell>Status</TableHeaderCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {visibleAlerts.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={5}
                                className="py-10 text-center text-sm text-ink-muted"
                              >
                                No alerts right now.
                              </TableCell>
                            </TableRow>
                          ) : (
                            visibleAlerts.map((a) => {
                              const isSelected = selectedAlert?.id === a.id;
                              return (
                                <TableRow
                                  key={a.id}
                                  onClick={() => setSelectedId(a.id)}
                                  className={cn(
                                    'cursor-pointer transition-colors',
                                    isSelected ? 'bg-brand-tint' : 'hover:bg-surface-subtle'
                                  )}
                                >
                                  <TableCell className="font-mono text-sm text-ink-secondary">
                                    {formatTime(a.timestamp_utc)}
                                  </TableCell>
                                  <TableCell className="font-mono text-sm font-semibold text-ink">
                                    {a.pu_id}
                                  </TableCell>
                                  <TableCell
                                    className="max-w-[220px] truncate text-sm font-medium text-ink"
                                    title={a.issue_title || a.issue_code}
                                  >
                                    {a.issue_title || a.issue_code}
                                  </TableCell>
                                  <TableCell>
                                    <Badge tone="neutral">{a.channel}</Badge>
                                  </TableCell>
                                  <TableCell>
                                    <AlertStatusBadge alert={a} />
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </Card>

                  {/* RIGHT DETAIL & 2-WAY RESOLUTION PANEL */}
                  <Card
                    id="ward-alert-detail"
                    className="min-w-0 scroll-mt-20 p-card lg:col-span-5 lg:h-[calc(100vh-14.5rem)] lg:overflow-y-auto"
                  >
                    {selectedAlert ? (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                          <span className="break-all font-mono text-base font-bold text-ink">
                            {selectedAlert.pu_id}
                          </span>
                          <span className="text-xs text-ink-muted">
                            Received {formatTime(selectedAlert.timestamp_utc)}
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h2 className="text-base font-bold leading-snug text-ink">
                              {selectedAlert.issue_title || selectedAlert.issue_code}
                            </h2>
                            <AlertStatusBadge alert={selectedAlert} />
                          </div>
                          <div className="rounded-control border border-line bg-surface-subtle p-3 text-sm leading-relaxed text-ink-secondary">
                            {selectedAlert.explanation}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-secondary">
                            <span>
                              {selectedAlert.pu_context?.registered_voters?.toLocaleString() || '—'}{' '}
                              voters
                            </span>
                            <span aria-hidden="true">•</span>
                            <span>{selectedAlert.pu_context?.network_coverage || 'no'} network</span>
                            <span aria-hidden="true">•</span>
                            <span>{selectedAlert.pu_context?.distance_to_lga_hq_km ?? '—'} km to LGA</span>
                          </div>
                          {selectedAlert.severity ? (
                            <Badge tone={severityTone(selectedAlert.severity)}>
                              Severity: {severityLabel(selectedAlert.severity)}
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1.5 text-sm font-semibold text-brand">
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Verified Official
                          Polling Unit SMS
                        </div>

                        {selectedAlert.status === 'DISPATCHED' ? (
                          <Alert
                            tone="success"
                            heading={`${
                              selectedAlert.claimed_by?.includes('Site Visit')
                                ? 'Resolved'
                                : 'Responded'
                            } at ${formatTime(selectedAlert.claimed_at)}`}
                          >
                            {selectedAlert.claimed_by || 'Response recorded.'}
                          </Alert>
                        ) : (
                          <div className="space-y-3 border-t border-line pt-3">
                            <h3 className="text-sm font-bold text-ink">
                              Option 1: Reply by SMS (Remote Fix)
                            </h3>
                            <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
                              {QUICK_SMS_REPLIES.map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => setReplyText(q)}
                                  className="w-full rounded-control border border-line bg-surface-subtle px-2.5 py-1.5 text-left text-sm leading-relaxed text-ink-secondary transition-colors hover:bg-brand-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 sm:w-auto"
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                            <FormField id="alert-sms-reply" label="SMS reply">
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <Input
                                  id="alert-sms-reply"
                                  type="text"
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  placeholder="Type a short SMS reply to the PO..."
                                  className="min-w-0 flex-1"
                                />
                                <Button
                                  type="button"
                                  onClick={() => handleResolve(selectedAlert.id, 'SMS_REPLY')}
                                  disabled={handlingId === selectedAlert.id}
                                  className="w-full sm:w-auto"
                                >
                                  <Send className="h-3.5 w-3.5" aria-hidden="true" /> Send
                                </Button>
                              </div>
                            </FormField>

                            <div className="border-t border-line pt-3">
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => handleResolve(selectedAlert.id, 'SITE_VISIT')}
                                disabled={handlingId === selectedAlert.id}
                                className="w-full"
                              >
                                <MapPin className="h-4 w-4" aria-hidden="true" />
                                Option 2: Mark Resolved (Site Visit Completed)
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-12 text-center text-sm text-ink-muted">
                        Select an alert to read the PO&apos;s message and respond.
                      </div>
                    )}
                  </Card>
                </section>
              </>
            )}

            {/* TAB 2: RATECH ISSUES PU ACCESS CODES */}
            {activeTab === 'codes' && session.role === 'RATECH' && (
              <Card className="max-w-xl space-y-4 p-card">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    Issue Polling Unit Access Code ({session.ward})
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                    Only Polling Units assigned to your Ward ({wardPus.length} units) are shown
                    below.
                  </p>
                </div>
                <form onSubmit={handleIssuePuCode} className="space-y-3">
                  <FormField id="pu-code-select" label="Polling Unit" required>
                    <Select
                      id="pu-code-select"
                      value={selectedPuForCode}
                      onChange={(e) => setSelectedPuForCode(e.target.value)}
                      aria-required="true"
                    >
                      <option value="">Select Polling Unit in {session.ward}...</option>
                      {wardPus.map((u) => (
                        <option key={u.pu_id} value={u.pu_id}>
                          {u.pu_id} — {u.ward} ({u.registered_voters} voters)
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <Button type="submit" disabled={!selectedPuForCode}>
                    Generate PU Access Code
                  </Button>
                </form>
                {issuedCodeMsg && (
                  <Alert tone="success" heading="Access code issued">
                    <span className="break-all font-mono text-sm font-bold">{issuedCodeMsg}</span>
                  </Alert>
                )}
              </Card>
            )}

            {/* TAB 3: PRIORITY UNITS */}
            {activeTab === 'priority' && (
              <Card className="space-y-4 p-card">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    Hard-to-Reach Polling Units (Deployment Priority)
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                    Units with poor network, long distance, or no grid power—prioritize backup
                    batteries and early check-ins here.
                  </p>
                </div>
                <div className="divide-y divide-line">
                  {priorityUnits.map((u) => (
                    <div
                      key={u.pu_id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <p className="break-all font-mono text-sm font-bold text-ink">{u.pu_id}</p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          {u.state} • {u.ward} • {u.distance_to_lga_hq_km} km
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {u.top_drivers.join(' • ')}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-bold text-danger">
                        {Math.round(u.risk_probability * 100)}% delay risk
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* TAB 4: INEC MANUAL */}
            {activeTab === 'manual' && (
              <Card className="space-y-4 p-card">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <h2 className="text-base font-bold text-ink">
                    Official INEC Guidelines &amp; Reference Manual
                  </h2>
                  <FormField
                    id="manual-search"
                    label="Search guidelines"
                    className="w-full sm:w-72"
                  >
                    <Input
                      id="manual-search"
                      type="text"
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                      placeholder="Search title or self-fix step..."
                    />
                  </FormField>
                </div>
                <div className="space-y-2">
                  {filteredManual.slice(0, 30).map((item) => (
                    <details
                      key={item.id}
                      className="min-w-0 rounded-control border border-line bg-surface-subtle p-3 text-sm"
                    >
                      <summary className="cursor-pointer break-words font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30">
                        {item.title}{' '}
                        <span className="font-normal text-brand">({item.category})</span>
                      </summary>
                      <ul className="mt-2 list-disc space-y-1 break-words pl-5 leading-relaxed text-ink-secondary">
                        {item.self_fix_steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </details>
                  ))}
                  {filteredManual.length === 0 ? (
                    <p className="py-8 text-center text-sm text-ink-muted">
                      No guidelines match your search.
                    </p>
                  ) : null}
                </div>
              </Card>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}