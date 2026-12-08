'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Brand } from '@/components/Logo';
import { acceptInvite, UserRole } from '@/lib/api-client';

function routeForRole(role: UserRole): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'POLLING_AGENT') return '/field';
  return '/dashboard';
}

function AcceptInviteForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await acceptInvite({
        token,
        fullName: fullName.trim() || undefined,
        password,
      });
      router.push(routeForRole(session.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form-grid">
      <div>
        <label htmlFor="inv-token" className="field-label">
          Invitation token
        </label>
        <input
          id="inv-token"
          type="text"
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste the token from your invitation email"
          className="input mono"
        />
      </div>

      <div>
        <label htmlFor="inv-name" className="field-label">
          Full name
        </label>
        <input
          id="inv-name"
          type="text"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. Amina Bello"
          className="input"
        />
        <p className="field-hint">Leave blank if your admin already filled it in.</p>
      </div>

      <div>
        <label htmlFor="inv-password" className="field-label">
          Create a password
        </label>
        <input
          id="inv-password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="input"
        />
        <p className="field-hint">At least 8 characters.</p>
      </div>

      {error && (
        <div className="callout callout-err" role="alert">
          {error}
        </div>
      )}

      <button type="submit" disabled={loading} className="btn btn-block btn-green">
        {loading ? 'Activating account…' : 'Activate account'}
      </button>
    </form>
  );
}

export default function AcceptInvitePage() {
  return (
    <main className="authpage">
      <div className="authcard">
        <div className="head">
          <Brand />
        </div>
        <div className="body">
          <div>
            <h1>Accept your invitation</h1>
            <p className="lede">Set a password to activate your PO-Pulse training account.</p>
          </div>
          <Suspense fallback={<p className="mute">Loading invitation…</p>}>
            <AcceptInviteForm />
          </Suspense>
        </div>
        <div className="foot">
          <Link href="/login" className="link" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ArrowLeft size={16} aria-hidden="true" /> Back to sign-in
          </Link>
        </div>
      </div>
    </main>
  );
}
