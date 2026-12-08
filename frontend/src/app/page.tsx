import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BackendUrlSwitcher } from '@/components/BackendUrlSwitcher';
import { Brand } from '@/components/Logo';

const isLiveBackend = Boolean(process.env.NEXT_PUBLIC_API_URL);

const ROUTES = [
  {
    href: '/field',
    title: 'Field app',
    sub: 'Presiding and assistant presiding officers. Offline INEC manual, issue triage and signed SMS escalation.',
  },
  {
    href: '/dashboard',
    title: 'Ward desk',
    sub: 'SPO and RATECH supervisors. Verify field SMS, send ACKs, logistics risk (Track 2C) and result review (Track 2D).',
  },
  {
    href: '/admin',
    title: 'Admin console',
    sub: 'Invite officials, assign roles and issue one-time polling unit activation codes.',
  },
  {
    href: '/login',
    title: 'Training sign-in',
    sub: 'Sign in with an invited email and password, or try any role in demo mode.',
  },
];

export default function HomePage() {
  return (
    <main className="authpage">
      <div className="authcard authcard-wide">
        <div className="head">
          <Brand />
          <span className="status-chip">
            <i className={`dot ${isLiveBackend ? '' : 'dot-warn'}`} />
            {isLiveBackend ? 'Live API' : 'Demo mode'}
          </span>
        </div>
        <div className="body">
          <div>
            <h1>Election-day field copilot and ward desk</h1>
            <p className="lede">
              Works offline at the polling unit, escalates over plain 2G SMS, and gives ward
              supervisors one verified queue. Built for #AI4Elections Track 2C and 2D.
            </p>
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

          <BackendUrlSwitcher />
        </div>
        <div className="foot">
          <span>
            {isLiveBackend
              ? 'Connected to the Node.js and MongoDB backend.'
              : 'Running on built-in synthetic data. No backend needed.'}
          </span>
          <span>
            No voter PII collected · <Link href="/v1/health" className="link">API health</Link>
          </span>
        </div>
      </div>
    </main>
  );
}
