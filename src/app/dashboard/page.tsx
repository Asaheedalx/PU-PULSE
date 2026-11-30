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
import { GuideItem } from '@/lib/offline-guide';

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
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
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
    if (session) loadData();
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
        setLoginError('This code is for a Polling Unit Officer. Please use the Field App.');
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

  /* ---------------- WARD OFFICER SIGN-IN SCREEN ---------------- */
  if (!session) {
    return (
      <main className="min-h-screen bg-[#F4F6F8] text-[#111827] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 space-y-5 shadow-sm">
          <div className="flex items-center gap-2 text-[#14532D]">
            <Lock className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              PU-Pulse Ward Support Desk
            </span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#111827]">RATECH & SPO Sign In</h1>
            <p className="text-xs text-slate-500 mt-1">
              Sign in with your Ward Access Code to manage Polling Unit support in your Ward.
            </p>
          </div>

          <form onSubmit={handleCodeLogin} className="space-y-3">
            <input
              type="text"
              value={wardCodeInput}
              onChange={(e) => setWardCodeInput(e.target.value)}
              placeholder="Ward Access Code (e.g. RAT-BENUE-A1B2)"
              className="w-full bg-[#F4F6F8] border border-slate-200 rounded-lg px-3 py-2.5 text-xs font-mono text-[#111827]"
            />
            {loginError && <p className="text-xs text-[#B91C1C] font-medium">{loginError}</p>}
            <button
              type="submit"
              className="w-full bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold py-2.5 rounded-lg"
            >
              Sign In to Ward Desk
            </button>
          </form>

          <div className="border-t border-slate-100 pt-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
              Quick Demo Access (Benue L1-W1)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDemoSignIn('RATECH')}
                className="flex items-center justify-center gap-1.5 bg-[#E9EFEA] hover:bg-[#DCE7DF] text-[#14532D] border border-[#C5D6C8] text-xs font-semibold py-2.5 rounded-lg"
              >
                <Wrench className="w-3.5 h-3.5" /> Sign in as RATECH
              </button>
              <button
                type="button"
                onClick={() => handleDemoSignIn('SPO')}
                className="flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-[#111827] border border-slate-200 text-xs font-semibold py-2.5 rounded-lg"
              >
                <ClipboardCheck className="w-3.5 h-3.5" /> Sign in as SPO
              </button>
            </div>
          </div>
        </div>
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
    <div className="h-screen overflow-hidden bg-[#F4F6F8] text-[#111827] flex">
      {/* MOBILE OVERLAY */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
        />
      )}

      {/* LOCKED DARK EXECUTIVE SIDEBAR */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-60 shrink-0 bg-[#0F172A] text-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#14532D] text-white flex items-center justify-center font-bold text-xs shadow">
                PU
              </div>
              <span className="font-bold tracking-wide text-sm text-white">PU-PULSE</span>
            </div>
            <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-slate-400">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 space-y-2">
            <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {session.role} Operations
            </div>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id as any);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition ${
                      active
                        ? 'bg-[#14532D] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" /> {item.label}
                    </span>
                    {item.badge !== null && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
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

        <div className="p-4 border-t border-slate-800">
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-900/60 text-xs font-semibold py-2.5 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* MAIN SHELL (HEADER LOCKED, ONLY MAIN CONTENT SCROLLS) */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="h-16 shrink-0 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-[#111827]">
                {session.role === 'RATECH'
                  ? 'RATECH Technical Support Desk'
                  : 'SPO Ward Supervision Desk'}
              </h1>
              <p className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                Ward: {session.ward} • SMS Gateway Connected
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadData}
              title="Refresh alerts"
              className="p-2 rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => setShowDemoSms((v) => !v)}
              className="flex items-center gap-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold px-3.5 py-2 rounded-lg"
            >
              <Radio className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Simulate SMS (Demo)</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 lg:px-8 pb-6">
          <div className="max-w-7xl w-full mx-auto space-y-4">
            {/* DEMO SMS SIMULATOR DRAWER */}
            {showDemoSms && (
              <form
                onSubmit={handleDemoSmsSubmit}
                className="bg-white border border-[#14532D] rounded-xl p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#14532D]">
                    Demo Simulator: Paste an SMS from the Field App (in live deployment, SMS arrives automatically)
                  </div>
                  <button type="button" onClick={() => setShowDemoSms(false)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={smsInput}
                    onChange={(e) => setSmsInput(e.target.value)}
                    placeholder="Paste SMS copied from Field App..."
                    className="flex-1 bg-[#F4F6F8] border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={savingSms}
                    className="bg-[#14532D] text-white text-xs font-semibold px-4 py-2 rounded-lg"
                  >
                    {savingSms ? 'Verifying...' : 'Deliver'}
                  </button>
                </div>
                {smsError && (
                  <div className="text-xs text-[#B91C1C] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> {smsError}
                  </div>
                )}
              </form>
            )}

            {/* TAB 1: ALERTS */}
            {activeTab === 'alerts' && (
              <>
                <section className="sticky top-0 z-10 bg-[#F4F6F8] pt-4 pb-2 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-[#14532D] px-4 py-3 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {session.role === 'SPO' ? 'All Ward Alerts' : 'RATECH Alerts'}
                    </div>
                    <div className="text-xl font-bold text-[#111827] mt-1">
                      {visibleAlerts.length}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-amber-500 px-4 py-3 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Pending Response
                    </div>
                    <div className="text-xl font-bold text-amber-600 mt-1">{pendingCount}</div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-emerald-500 px-4 py-3 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Resolved ({responseRate}%)
                    </div>
                    <div className="text-xl font-bold text-emerald-700 mt-1">{handledCount}</div>
                  </div>
                </section>

                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#111827]">
                        {session.role === 'SPO'
                          ? 'Ward Field Alerts (SPO Oversight)'
                          : 'Incoming RATECH Alerts'}
                      </h2>
                      {session.role === 'SPO' && (
                        <div className="flex gap-1 bg-[#F4F6F8] p-0.5 rounded-lg border border-slate-200 text-[11px]">
                          {(['ALL', 'SPO', 'RATECH'] as const).map((f) => (
                            <button
                              key={f}
                              onClick={() => setSpoFilter(f)}
                              className={`px-2.5 py-1 rounded-md font-semibold ${
                                spoFilter === f ? 'bg-[#14532D] text-white' : 'text-slate-600'
                              }`}
                            >
                              {f === 'ALL' ? 'All Ward' : f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-[11px] text-slate-500 border-b border-slate-200 bg-[#F8FAFC]">
                          <tr>
                            <th className="py-2.5 px-4 font-medium">Time</th>
                            <th className="py-2.5 px-3 font-medium">Unit</th>
                            <th className="py-2.5 px-3 font-medium">Reported Problem</th>
                            <th className="py-2.5 px-3 font-medium">Desk</th>
                            <th className="py-2.5 px-4 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleAlerts.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-10 text-center text-slate-400">
                                No alerts right now.
                              </td>
                            </tr>
                          ) : (
                            visibleAlerts.map((a) => {
                              const isSelected = selectedAlert?.id === a.id;
                              return (
                                <tr
                                  key={a.id}
                                  onClick={() => setSelectedId(a.id)}
                                  className={`cursor-pointer ${
                                    isSelected ? 'bg-[#E9EFEA]' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="py-3 px-4 font-mono text-slate-600">
                                    {formatTime(a.timestamp_utc)}
                                  </td>
                                  <td className="py-3 px-3 font-mono font-semibold text-[#111827]">
                                    {a.pu_id}
                                  </td>
                                  <td className="py-3 px-3 text-[#111827] max-w-[200px] truncate">
                                    {a.issue_title || a.issue_code}
                                  </td>
                                  <td className="py-3 px-3">
                                    <span className="px-2 py-0.5 border border-slate-300 rounded text-[10px] font-bold">
                                      {a.channel}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 font-semibold">
                                    {a.status === 'DISPATCHED' ? (
                                      <span className="text-emerald-700">
                                        Resolved {formatTime(a.claimed_at)}
                                      </span>
                                    ) : (
                                      <span className="text-amber-600">Pending</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* RIGHT DETAIL & 2-WAY RESOLUTION PANEL */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                    {selectedAlert ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                          <span className="font-mono font-bold text-sm">{selectedAlert.pu_id}</span>
                          <span className="text-xs text-slate-400">
                            Received {formatTime(selectedAlert.timestamp_utc)}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="font-bold text-[#111827] text-sm">
                            {selectedAlert.issue_title || selectedAlert.issue_code}
                          </div>
                          <div className="bg-[#F4F6F8] border border-slate-200 rounded-lg p-3 text-slate-700 leading-relaxed">
                            {selectedAlert.explanation}
                          </div>
                          <div className="text-slate-500">
                            {selectedAlert.pu_context?.registered_voters?.toLocaleString() || '—'}{' '}
                            voters • {selectedAlert.pu_context?.network_coverage || 'no'} network •{' '}
                            {selectedAlert.pu_context?.distance_to_lga_hq_km ?? '—'} km to LGA
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                          <ShieldCheck className="w-4 h-4" /> Verified Official Polling Unit SMS
                        </div>

                        {selectedAlert.status === 'DISPATCHED' ? (
                          <div className="bg-[#E9EFEA] border border-[#14532D] rounded-lg p-3 text-xs text-[#14532D] space-y-1">
                            <div className="font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" /> Resolved at{' '}
                              {formatTime(selectedAlert.claimed_at)}
                            </div>
                            <div>{selectedAlert.claimed_by}</div>
                          </div>
                        ) : (
                          <div className="space-y-3 border-t border-slate-100 pt-3">
                            <div className="text-xs font-bold text-[#111827]">
                              Option 1: Reply by SMS (Remote Fix)
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {QUICK_SMS_REPLIES.map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => setReplyText(q)}
                                  className="text-[11px] bg-[#F4F6F8] hover:bg-[#E9EFEA] border border-slate-200 rounded-md px-2.5 py-1 text-left text-slate-700"
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Type short SMS reply to PO..."
                                className="flex-1 bg-[#F4F6F8] border border-slate-200 rounded-lg px-3 py-2 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleResolve(selectedAlert.id, 'SMS_REPLY')}
                                disabled={handlingId === selectedAlert.id}
                                className="flex items-center gap-1 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold px-3.5 py-2 rounded-lg"
                              >
                                <Send className="w-3.5 h-3.5" /> Send
                              </button>
                            </div>

                            <div className="border-t border-slate-100 pt-3">
                              <button
                                type="button"
                                onClick={() => handleResolve(selectedAlert.id, 'SITE_VISIT')}
                                disabled={handlingId === selectedAlert.id}
                                className="w-full flex items-center justify-center gap-1.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-lg"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                Option 2: Mark Resolved (Site Visit Completed)
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 text-center py-12">
                        Select an alert to read the PO's message and respond.
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}

            {/* TAB 2: RATECH ISSUES PU ACCESS CODES */}
            {activeTab === 'codes' && session.role === 'RATECH' && (
              <section className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl shadow-sm space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Issue Polling Unit Access Code ({session.ward})
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Only Polling Units assigned to your Ward ({wardPus.length} units) are shown below.
                  </p>
                </div>
                <form onSubmit={handleIssuePuCode} className="space-y-3">
                  <select
                    value={selectedPuForCode}
                    onChange={(e) => setSelectedPuForCode(e.target.value)}
                    className="w-full bg-[#F4F6F8] border border-slate-200 rounded-lg px-3 py-2.5 text-xs"
                  >
                    <option value="">Select Polling Unit in {session.ward}...</option>
                    {wardPus.map((u) => (
                      <option key={u.pu_id} value={u.pu_id}>
                        {u.pu_id} — {u.ward} ({u.registered_voters} voters)
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold px-4 py-2.5 rounded-lg"
                  >
                    Generate PU Access Code
                  </button>
                </form>
                {issuedCodeMsg && (
                  <div className="bg-[#E9EFEA] border border-[#14532D] text-[#14532D] text-xs font-bold p-3 rounded-lg font-mono">
                    {issuedCodeMsg}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: PRIORITY UNITS */}
            {activeTab === 'priority' && (
              <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Hard-to-Reach Polling Units (Deployment Priority)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Units with poor network, long distance, or no grid power—prioritize backup batteries and early check-ins here.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {priorityUnits.map((u) => (
                    <div
                      key={u.pu_id}
                      className="py-3 flex items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#111827]">{u.pu_id}</span>{' '}
                        <span className="text-slate-500">
                          ({u.state} • {u.ward} • {u.distance_to_lga_hq_km} km)
                        </span>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {u.top_drivers.join(' • ')}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-rose-600 shrink-0">
                        {Math.round(u.risk_probability * 100)}% delay risk
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TAB 4: INEC MANUAL */}
            {activeTab === 'manual' && (
              <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#111827]">
                    Official INEC Guidelines & Reference Manual
                  </h2>
                  <input
                    type="text"
                    value={manualSearch}
                    onChange={(e) => setManualSearch(e.target.value)}
                    placeholder="Search guidelines..."
                    className="bg-[#F4F6F8] border border-slate-200 rounded-lg px-3 py-1.5 text-xs w-64"
                  />
                </div>
                <div className="space-y-2">
                  {filteredManual.slice(0, 30).map((item) => (
                    <details
                      key={item.id}
                      className="bg-[#F4F6F8] border border-slate-200 rounded-lg p-3 text-xs"
                    >
                      <summary className="font-semibold text-[#111827] cursor-pointer">
                        {item.title}{' '}
                        <span className="text-[#14532D] font-normal">({item.category})</span>
                      </summary>
                      <ul className="list-disc list-inside text-slate-600 mt-2 space-y-1">
                        {item.self_fix_steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}