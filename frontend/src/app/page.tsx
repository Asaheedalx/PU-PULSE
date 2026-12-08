import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BackendUrlSwitcher } from '@/components/BackendUrlSwitcher';
import { Brand } from '@/components/Logo';

const isLiveBackend = Boolean(process.env.NEXT_PUBLIC_API_URL);

const ROUTES = [
  {
    href: '/field',
    title: 'Field app & voter guide',
    sub: 'Public voter guide, ad-hoc staff training with AI chat, offline INEC manual, issue triage and signed SMS escalation.',
  },
  {
    href: '/election-day',
    title: 'Election day officer companion',
    sub: 'Dedicated unlisted officer portal with offline neural triage, cascading PU selector and 2G HMAC-signed SMS.',
  },
  {
    href: '/dashboard',
    title: 'Ward desk',
    sub: 'SPO and RATECH supervisors. Verify field SMS, 2-way ACK dispatch, issue PU codes, logistics risk (Track 2C) and result review (Track 2D).',
  },
  {
    href: '/admin',
    title: 'Admin console',
    sub: 'Executive analytics, state/LGA/ward directory, invitations, roles, activation codes, INEC guidelines & CSV upload. Demo: admin@pupulse.demo / Admin2027!',
  },
  {
    href: '/login',
    title: 'Training sign-in',
    sub: 'Sign in with an invited email and password, reset your password, or try any role in demo mode.',
  },
];

export default function HomePage() {
  return (
    <main className="authpage">
      <div className="authcard authcard-wide">
        <div className="head">
          <Brand />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="status-chip" style={{ fontWeight: 600 }}>
              #AI4ELECTIONS · TRACK 2 PROTOTYPE
            </span>
            <span className="status-chip">
              <i className={`dot ${isLiveBackend ? '' : 'dot-warn'}`} />
              {isLiveBackend ? 'Live API' : 'Demo mode'}
            </span>
          </div>
        </div>
        <div className="body">
          <div>
            <h1>Election-day field copilot and ward desk</h1>
            <p className="lede">
              Works offline at the polling unit, escalates over plain 2G SMS, and gives ward
              supervisors one verified queue. Built for #AI4Elections Track 2C and 2D.
            </p>
          </div>

          <div className="callout callout-info" style={{ fontSize: 13 }}>
            <strong>Production architecture (role separation):</strong> Public voter education &amp;
            training (<code>/field</code>), unlisted Election Day officer companion (<code>/election-day</code>),
            Ward Support Desk (<code>/dashboard</code>), and Operations Admin Console (<code>/admin</code>)
            are isolated by role and activation scope.
          </div>

          <nav className="route-list" aria-label="Choose a workspace">
            {ROUTES.map((r) => (
              <Link key={r.href} href={r.href}>
                <span className="t">{r.title}</span>
                <span className="s">{r.sub}</span>
                <ArrowRight className="go" size={20} aria-hidden="true" />
              </Link>
            ))}
          </nav>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 10,
              padding: '12px 14px',
              border: '1px solid var(--rule)',
              borderRadius: 6,
              background: 'var(--bg-2, rgba(0,0,0,0.02))',
              fontSize: 12,
            }}
          >
            <div>
              <strong>Zero voter PII</strong>
              <div className="mute">900 synthetic polling units · anonymized counts only</div>
            </div>
            <div>
              <strong>Human-in-the-loop</strong>
              <div className="mute">Every anomaly &amp; SMS dispatch requires officer review</div>
            </div>
            <div>
              <strong>Signed 2G SMS &amp; auth</strong>
              <div className="mute">Per-PU HMAC-SHA256 verification &amp; rate-limited auth</div>
            </div>
          </div>

          <BackendUrlSwitcher />
        </div>
        <div className="foot">
          <span>
            Not an official INEC portal — independent #AI4Elections Track 2 prototype.{' '}
            {isLiveBackend
              ? 'Connected to the Node.js and MongoDB backend.'
              : 'Running on built-in synthetic data.'}
          </span>
          <span>
            No voter PII collected · <Link href="/v1/health" className="link">API health</Link>
          </span>
        </div>
      </div>
    </main>
  );
}
