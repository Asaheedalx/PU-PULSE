'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import {
  Alert,
  Button,
  buttonClasses,
  Card,
  FormField,
  getFieldDescribedBy,
  Input,
} from '@/components/ui';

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

  const hasError = status === 'error';

  return (
    <Card className="w-full max-w-md space-y-5 p-6 sm:p-7">
      <div className="flex items-center gap-2 text-brand">
        <KeyRound className="h-5 w-5" aria-hidden="true" />
        <span className="text-xs font-bold uppercase tracking-wider">
          PU-Pulse Account Recovery
        </span>
      </div>

      <div>
        <h1 className="text-xl font-bold text-ink">Set New Password</h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
          Choose a new password for your PU-Pulse account.
        </p>
      </div>

      {status === 'done' ? (
        <div className="space-y-4">
          <Alert tone="success" heading="Password updated">
            {message}
          </Alert>
          <Link href={redirectTo} className={buttonClasses({ className: 'w-full' })}>
            {portalLabel}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            id="new-password"
            label="New password"
            hint="At least 6 characters."
            required
          >
            <Input
              id="new-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter a new password"
              autoComplete="new-password"
              aria-invalid={hasError ? true : undefined}
              aria-describedby={getFieldDescribedBy('new-password', { hint: !hasError })}
            />
          </FormField>

          <FormField id="confirm-password" label="Confirm new password" required>
            <Input
              id="confirm-password"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter the new password"
              autoComplete="new-password"
              aria-invalid={hasError ? true : undefined}
            />
          </FormField>

          {hasError && (
            <Alert id="reset-password-error" tone="error">
              {message}
            </Alert>
          )}

          <Button type="submit" isLoading={status === 'loading'} className="w-full">
            {status === 'loading' ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      )}
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink sm:p-6">
      <Suspense fallback={<p className="text-sm text-ink-muted">Loading recovery form...</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
