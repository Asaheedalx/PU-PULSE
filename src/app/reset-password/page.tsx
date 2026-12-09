'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { Brand } from '@/components/pu-pulse-logo';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [redirectTo, setRedirectTo] = useState('/guide');
  const [portalLabel, setPortalLabel] = useState('Continue to Sign In');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setStatus('error');
      setMessage('Missing reset token. Please use the link from your email.');
      return;
    }
    if (password.length < 6) {
      setStatus('error');
      setMessage('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setStatus('error');
      setMessage('Passwords do not match.');
      return;
    }

    setStatus('loading');
    const res = await fetch('/v1/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json();

    if (res.ok) {
      setStatus('done');
      setMessage(data.message || 'Password updated successfully.');
      if (typeof data.redirect_to === 'string') setRedirectTo(data.redirect_to);
      if (typeof data.portal_label === 'string') setPortalLabel(data.portal_label);
    } else {
      setStatus('error');
      setMessage(data?.error?.message || 'Reset failed.');
    }
  }

  return (
    <div className="authcard">
      <div className="head">
        <Brand />
        <span className="status-chip">
          <KeyRound size={14} aria-hidden="true" />
          Account recovery
        </span>
      </div>

      <div className="body">
        <div>
          <h1>Set new password</h1>
          <p className="lede">Choose a new password for your PU-Pulse account.</p>
        </div>

        {status === 'done' ? (
          <div className="form-grid">
            <div className="callout callout-ok" role="status">
              <strong>Password updated.</strong> {message}
            </div>
            <Link href={redirectTo} className="btn btn-block btn-green">
              {portalLabel}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="form-grid">
            <div>
              <label htmlFor="new-password" className="field-label">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter a new password"
                autoComplete="new-password"
                className="input"
              />
              <p className="field-hint">At least 6 characters.</p>
            </div>

            <div>
              <label htmlFor="confirm-password" className="field-label">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter the new password"
                autoComplete="new-password"
                className="input"
              />
            </div>

            {status === 'error' && (
              <div className="callout callout-err" role="alert">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={status === 'loading'}
              className="btn btn-block btn-green"
            >
              {status === 'loading' ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}
      </div>

      <div className="foot">
        <Link href="/" className="link" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <ArrowLeft size={15} aria-hidden="true" /> All workspaces
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="authpage">
      <Suspense fallback={<p className="mute">Loading recovery form…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
