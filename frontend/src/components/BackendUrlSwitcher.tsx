'use client';

import React, { useEffect, useState } from 'react';
import { Server, Plug, RotateCcw, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  getApiBaseUrl,
  getRuntimeApiOverride,
  setRuntimeApiBaseUrl,
  testBackendHealth,
} from '@/lib/api-client';

export function BackendUrlSwitcher() {
  const [open, setOpen] = useState(false);
  const [currentUrl, setCurrentUrl] = useState('');
  const [inputUrl, setInputUrl] = useState('');
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const active = getApiBaseUrl();
    setCurrentUrl(active);
    setInputUrl(getRuntimeApiOverride() || active || '');
  }, []);

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    const trimmed = inputUrl.trim().replace(/\/$/, '');
    if (!trimmed) {
      setRuntimeApiBaseUrl('');
      setCurrentUrl('');
      setStatus({ type: 'ok', text: 'Switched to demo mode.' });
      return;
    }

    setTesting(true);
    const check = await testBackendHealth(trimmed);
    setTesting(false);

    if (!check.ok) {
      setStatus({
        type: 'err',
        text: `Could not reach ${trimmed}/api/v1/health (${check.error}). Check that the backend and tunnel are running.`,
      });
      return;
    }

    setRuntimeApiBaseUrl(trimmed);
    setCurrentUrl(trimmed);
    setStatus({ type: 'ok', text: `Connected to ${trimmed} (healthy).` });
  }

  function handleResetDemo() {
    setRuntimeApiBaseUrl('');
    setInputUrl('');
    setCurrentUrl('');
    setStatus({ type: 'ok', text: 'Cleared the backend URL. Using demo mode.' });
  }

  return (
    <div className="callout" style={{ display: 'grid', gap: 10 }}>
      <div className="row-top">
        <span className="status-chip" style={{ gap: 6, whiteSpace: 'normal' }}>
          <Server size={16} aria-hidden="true" />
          {currentUrl ? (
            <>
              Live backend: <code className="mono" style={{ overflowWrap: 'anywhere' }}>{currentUrl}</code>
            </>
          ) : (
            'Demo mode, no backend needed'
          )}
        </span>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="link"
          aria-expanded={open}
          style={{ fontSize: 14 }}
        >
          {open ? 'Hide' : 'Connect a backend'}
        </button>
      </div>

      {open && (
        <form onSubmit={handleConnect} className="form-grid" style={{ borderTop: '1px solid var(--rule)', paddingTop: 10 }}>
          <p className="mute" style={{ fontSize: 14 }}>
            Paste a deployed backend, <code className="mono">ngrok</code> or{' '}
            <code className="mono">Cloudflare Tunnel</code> URL (for example{' '}
            <code className="mono">https://abc.trycloudflare.com</code>) to point this frontend at a
            live MongoDB without redeploying.
          </p>
          <div>
            <label htmlFor="backend-url" className="field-label">
              Backend URL
            </label>
            <input
              id="backend-url"
              type="url"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              placeholder="https://your-tunnel.ngrok-free.app"
              className="input"
            />
          </div>
          <div className="toolbar">
            <button type="submit" disabled={testing} className="btn btn-sm">
              <Plug size={16} aria-hidden="true" />
              {testing ? 'Testing…' : 'Test and connect'}
            </button>
            {currentUrl && (
              <button type="button" onClick={handleResetDemo} className="btn btn-sm btn-outline">
                <RotateCcw size={16} aria-hidden="true" />
                Back to demo mode
              </button>
            )}
          </div>
          {status && (
            <div className={`callout ${status.type === 'ok' ? 'callout-ok' : 'callout-err'}`} role="status">
              <span className="status-chip" style={{ gap: 6, whiteSpace: 'normal', fontWeight: 500 }}>
                {status.type === 'ok' ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <AlertCircle size={16} aria-hidden="true" />
                )}
                {status.text}
              </span>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
