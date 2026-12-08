'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Brand } from '@/components/Logo';
import {
  demoQuickLogin,
  isDemoMode,
  loginTraining,
  UserRole,
} from '@/lib/api-client';
import { BackendUrlSwitcher } from '@/components/BackendUrlSwitcher';

const ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'Admin',
  SUPERVISOR: 'Supervisor (SPO)',
  RATECH: 'RATECH',
  POLLING_AGENT: 'Polling officer',
};

function routeForRole(role: UserRole): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'POLLING_AGENT') return '/field';
  return '/dashboard';
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const demoMode = isDemoMode();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await loginTraining(email, password);
      router.push(routeForRole(session.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleDemoRole(role: UserRole) {
    const session = demoQuickLogin(role);
    router.push(routeForRole(session.role));
  }

  return (
    <main className="authpage">
      <div className="authcard">
        <div className="head">
          <Brand />
          <span className="status-chip">
            <i className={`dot ${demoMode ? 'dot-warn' : ''}`} />
            {demoMode ? 'Demo mode' : 'Live backend'}
          </span>
        </div>

        <div className="body">
          <div>
            <h1>Sign in for training</h1>
            <p className="lede">
              Use the email and password from your invitation. On election day, polling officers
              use a{' '}
              <Link href="/field" className="link">
                one-time activation code
              </Link>{' '}
              instead.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="form-grid">
            <div>
              <label htmlFor="login-email" className="field-label">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@populse.local"
                className="input"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="field-label">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
              />
            </div>

            {error && (
              <div className="callout callout-err" role="alert">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn btn-block btn-green">
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          {demoMode && (
            <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--rule)', paddingTop: 16 }}>
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 600 }}>Try a role</h2>
                <p className="mute" style={{ fontSize: 14 }}>
                  Demo mode only. No backend or password needed.
                </p>
              </div>
              <div className="form-row">
                {(['ADMIN', 'SUPERVISOR', 'RATECH', 'POLLING_AGENT'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleDemoRole(r)}
                    className="btn btn-outline btn-sm"
                  >
                    {ROLE_LABEL[r]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <BackendUrlSwitcher />
        </div>
        <div className="foot">
          <Link href="/" className="link" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ArrowLeft size={16} aria-hidden="true" /> All workspaces
          </Link>
        </div>
      </div>
    </main>
  );
}
