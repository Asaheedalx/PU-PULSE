'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Send, Copy, RefreshCw } from 'lucide-react';
import { Brand } from '@/components/Logo';
import { CommandChannel, PollingUnit, SeverityLevel } from '@/lib/types';
import {
  OFFLINE_INEC_GUIDE,
  OfflineTriageOutput,
  runOfflineTriage,
} from '@/lib/offline-guide';
import {
  getAuthHeaders,
  getOperationsEndpoint,
  getStoredSession,
  isDemoMode,
  redeemActivationCode,
} from '@/lib/api-client';

const PU_CACHE_KEY = 'populse_cached_pus_v1';
const OUTBOX_KEY = 'populse_offline_outbox_v1';
const LOCKED_PU_KEY = 'populse_locked_pu_v1';
const GATEWAY_NUMBER = '+2348000002027';


const SEV_LABEL: Record<SeverityLevel, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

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

export default function FieldCopilotPage() {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [mode, setMode] = useState<'election' | 'training'>('election');

  const [pus, setPus] = useState<PollingUnit[]>([]);
  const [lockedPuId, setLockedPuId] = useState<string | null>(null);
  const [activationCodeInput, setActivationCodeInput] = useState<string>('');
  const [activating, setActivating] = useState<boolean>(false);
  const [lockError, setLockError] = useState<string>('');

  const [incidentText, setIncidentText] = useState<string>('');
  const [result, setResult] = useState<OfflineTriageOutput | null>(null);
  const [outbox, setOutbox] = useState<OfflineTriageOutput[]>([]);
  const [guideSearch, setGuideSearch] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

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

    fetch(getOperationsEndpoint('/polling-units'), { headers: getAuthHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.units)) {
          setPus(data.units);
          localStorage.setItem(PU_CACHE_KEY, JSON.stringify(data.units));
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const activePu =
    mode === 'election' && lockedPuId
      ? pus.find((u) => u.pu_id.toUpperCase() === lockedPuId.toUpperCase()) || null
      : null;

  async function handleRedeemActivationCode(e: React.FormEvent) {
    e.preventDefault();
    setLockError('');
    const code = activationCodeInput.trim().toUpperCase();
    if (!code) {
      setLockError('Enter your one-time Election Day activation code (e.g. PU-XXXX-XXXX).');
      return;
    }
    setActivating(true);
    try {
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
    const output = await runOfflineTriage(incidentText, activePu, manualOverride);
    setResult(output);

    if (mode === 'election' && output.channel !== 'SELF_RESOLVE') {
      const updatedOutbox = [output, ...outbox];
      setOutbox(updatedOutbox);
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(updatedOutbox));
    }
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

  const filteredGuide = OFFLINE_INEC_GUIDE.filter(
    (g) =>
      g.title.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.category.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.signals.some((s) => s.phrase.includes(guideSearch.toLowerCase()))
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
                <div className="f-pu">{mode === 'training' ? 'Training' : 'Not activated'}</div>
                <div className="f-sub">
                  {mode === 'training'
                    ? 'Practice with the offline INEC manual'
                    : 'Enter your activation code to start'}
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
            </div>
            <Link href="/dashboard" className="f-head-link">
              Ward desk
            </Link>
          </div>
        </div>
      </header>

      <div className={`f-conn ${isOnline ? 'on' : 'off'}`} role="status">
        <div className="f-conn-in">
          <span>{isOnline ? 'Online' : 'Offline · SMS still works'}</span>
          {mode === 'election' && (
            <span>
              {pendingCount === 0
                ? 'Outbox empty'
                : `${pendingCount} waiting to sync`}
            </span>
          )}
        </div>
      </div>

      <div className="f-wrap">
        <div className="f-col">
          {mode === 'training' ? (
            <section className="f-card">
              <div className="f-card-body">
                <h2 style={{ fontSize: 19, fontWeight: 700 }}>Training mode</h2>
                <p>
                  Ask about any procedure, such as signing ballots, PO and APO roles or voters
                  without a PVC. Nothing is locked to a polling unit and no SMS is prepared.
                </p>
              </div>
            </section>
          ) : !lockedPuId ? (
            <section className="f-card">
              <div className="f-card-head">
                <h2>Activate this phone</h2>
              </div>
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
                    placeholder="PU-XXXX-XXXX"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    className="input input-code"
                  />
                  {isDemoMode() && (
                    <p className="field-hint">
                      Demo codes: <span className="mono">PU-DEMO-0002</span> or{' '}
                      <span className="mono">PU-DEMO-0005</span>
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

          <section className="f-card">
            <div className="f-card-head">
              <h2>{mode === 'training' ? 'Ask the manual' : 'Report an issue'}</h2>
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
                {mode === 'training' ? 'Search the manual' : 'Check and prepare SMS'}
              </button>
              {mode === 'election' && !lockedPuId && (
                <p className="f-note">Activate this phone first.</p>
              )}
            </div>
          </section>

          {result && (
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

        <div className="f-col">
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
