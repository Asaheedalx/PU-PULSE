import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, Lock, Shield } from 'lucide-react';
import { Brand } from '@/components/pu-pulse-logo';

type Portal = {
  href: string;
  stepTag?: string;
  title: string;
  label: string;
  description: string;
  access: ReactNode;
};

const CORE_PORTALS: Portal[] = [
  {
    href: '/officer',
    stepTag: 'Step 1 · At the Polling Unit',
    title: 'PU-Pulse Officer',
    label: 'PO / APO · Offline PWA',
    description:
      'Look up INEC procedures offline in English or Nigerian Pidgin and escalate unresolved BVAS or operational faults to SPO or RATECH via signed 160-character 2G SMS.',
    access: (
      <>
        Demo PU code: <code className="mono">PU-SIM00002-2027</code>
      </>
    ),
  },
  {
    href: '/ward',
    stepTag: 'Step 2 · At the Ward Desk',
    title: 'PU-Pulse Ward',
    label: 'RATECH & SPO · Live Desk',
    description:
      'Verify incoming HMAC-signed PU SMS alerts, resolve via SMS reply or recorded site visit, issue PU access codes, and monitor hard-to-reach priority units.',
    access: '1-click demo RATECH or SPO sign-in',
  },
];

const SUPPORTING_PORTALS: Portal[] = [
  {
    href: '/guide',
    title: 'PU-Pulse Guide',
    label: 'Public · Online AI',
    description:
      'Interactive online Voter Guide and Ad-Hoc Staff Training grounded strictly in uploaded 2026 electoral guidelines (temperature: 0.0) with explicit abstention.',
    access: '1-click demo sign-in or email account',
  },
  {
    href: '/admin',
    title: 'PU-Pulse Command',
    label: 'National / State / LGA ICT',
    description:
      'Track State → LGA → Ward readiness and No-Network units, upload INEC manuals and PU registers, manage ICT accounts, monitor public reach, and review activity logs.',
    access: (
      <>
        Demo login: <code className="mono">admin@pupulse.demo / Admin2027!</code>
      </>
    ),
  },
];

function PortalLink({ portal }: { portal: Portal }) {
  return (
    <Link href={portal.href}>
      <span className="t" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {portal.title}
        <span className="tag" style={{ fontWeight: 600 }}>
          {portal.label}
        </span>
      </span>
      <span className="s" style={{ display: 'grid', gap: 4 }}>
        {portal.stepTag && (
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--green)' }}>
            {portal.stepTag}
          </span>
        )}
        <span>{portal.description}</span>
        <span className="mute" style={{ fontSize: 12 }}>
          {portal.access}
        </span>
      </span>
      <ArrowRight className="go" size={20} aria-hidden="true" />
    </Link>
  );
}

export default function ReviewerShowcasePage() {
  return (
    <main className="authpage">
      <div className="authcard authcard-wide" style={{ maxWidth: 820 }}>
        <div className="head">
          <Brand />
          <span className="status-chip">
            <i className="dot" />
            #AI4Elections 2026 · Track 2
          </span>
        </div>

        <div className="body" style={{ gap: 22 }}>
          <div>
            <h1>End-to-end electoral support — from voter guidance to offline 2G SMS escalation</h1>
            <p className="lede" style={{ marginTop: 8 }}>
              <strong>PU-Pulse</strong> pairs grounded online voter education and ad-hoc training
              with 100% offline polling-unit triage, HMAC-signed 2G SMS escalation to SPO &amp;
              RATECH, and Ward-to-National readiness analytics across 900 synthetic polling units.
            </p>
          </div>

          {/* Metrics strip */}
          <div className="kpis kpis-3" style={{ margin: 0 }}>
            <div className="kpi kpi-lead">
              <div className="l">Isolated PWAs</div>
              <div className="v">4 Roles</div>
              <div className="d">Officer · Ward · Guide · Command</div>
            </div>
            <div className="kpi">
              <div className="l">2G SMS Protocol</div>
              <div className="v">160ch</div>
              <div className="d">Per-PU HMAC-SHA256 signed</div>
            </div>
            <div className="kpi">
              <div className="l">Synthetic Dataset</div>
              <div className="v">900</div>
              <div className="d">Polling units · Zero voter PII</div>
            </div>
          </div>

          {/* Tier 1: Core Election-Day Operations */}
          <section aria-labelledby="core-portals-heading" style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <h2 id="core-portals-heading" style={{ fontSize: 16, fontWeight: 700 }}>
                Core Election-Day Operations
              </h2>
              <span className="tag">PU-Pulse Officer ↔ 2G SMS ↔ PU-Pulse Ward</span>
            </div>
            <nav className="route-list" aria-label="Core Election-Day Portals">
              {CORE_PORTALS.map((portal) => (
                <PortalLink key={portal.href} portal={portal} />
              ))}
            </nav>
          </section>

          {/* Tier 2: Pre-Election Education & Command Oversight */}
          <section aria-labelledby="supporting-portals-heading" style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <h2 id="supporting-portals-heading" style={{ fontSize: 16, fontWeight: 700 }}>
                Pre-Election Guidance &amp; Command Oversight
              </h2>
              <span className="mute" style={{ fontSize: 12 }}>
                Civic education, guideline publishing, and readiness analytics
              </span>
            </div>
            <nav className="route-list" aria-label="Supporting Portals">
              {SUPPORTING_PORTALS.map((portal) => (
                <PortalLink key={portal.href} portal={portal} />
              ))}
            </nav>
          </section>

          {/* Disclaimer & Routing Note */}
          <div className="callout callout-warn" style={{ fontSize: 13 }}>
            <strong>Independent #AI4Elections prototype — not an official INEC system.</strong> Built
            solely on synthetic operational datasets and public electoral guidelines. Not connected
            to INEC systems, not endorsed by INEC, and not approved for live electoral deployment.
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '12px 14px',
              border: '1px solid var(--rule)',
              borderRadius: 6,
              background: 'var(--soft)',
              fontSize: 13,
            }}
          >
            <Lock size={16} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0, color: 'var(--green)' }} />
            <div>
              <strong>Evaluation hub vs. live deployment routing:</strong> All four portals are
              indexed on this root domain strictly for #AI4Elections hackathon evaluation. In live
              deployment, root redirects to the public Voter &amp; Training portal (<code>/guide</code>),
              while <code>/officer</code>, <code>/ward</code>, and <code>/admin</code> remain on
              separate, unlisted URLs with zero cross-links from public pages.
            </div>
          </div>

          <details
            style={{
              border: '1px solid var(--rule)',
              borderRadius: 6,
              background: 'var(--bg)',
              padding: '10px 14px',
              fontSize: 13,
            }}
          >
            <summary style={{ cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              Technical architecture &amp; security notes for evaluators
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <ul style={{ margin: '10px 0 4px', paddingLeft: 18, display: 'grid', gap: 6, color: 'var(--mute)' }}>
              <li>
                <strong style={{ color: 'var(--ink)' }}>Offline Edge AI:</strong> Browser-cached
                quantized ONNX embeddings (<code className="mono">all-MiniLM-L6-v2</code>) triage
                English and Nigerian Pidgin faults with zero mobile data and a 0.65 abstention floor.
              </li>
              <li>
                <strong style={{ color: 'var(--ink)' }}>Tamper-Evident 2G SMS:</strong> Escalations
                pack into 160-character HMAC-SHA256 signed packets with per-PU revocable secrets
                verified at <code className="mono">/v1/sms/ingest</code>.
              </li>
              <li>
                <strong style={{ color: 'var(--ink)' }}>Logistics ML &amp; Human-in-the-Loop:</strong>{' '}
                Trained Logistic Regression scores Hard-to-Reach Priority Units; every alert requires
                an SPO or RATECH SMS reply or site visit.
              </li>
              <li>
                <strong style={{ color: 'var(--ink)' }}>Grounded Public Q&amp;A &amp; Auth Hardening:</strong>{' '}
                Voter and Trainee answers run strictly on uploaded 2026 guidelines at{' '}
                <code className="mono">temperature: 0.0</code>, with rate-limited auth and role-scoped
                password recovery.
              </li>
            </ul>
          </details>
        </div>

        <div className="foot">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Shield size={14} aria-hidden="true" style={{ color: 'var(--green)' }} /> Zero voter PII ·{' '}
            <CheckCircle2 size={14} aria-hidden="true" style={{ color: 'var(--green)' }} /> Human in the loop
          </span>
          <span>
            <Link href="/v1/health" className="link">
              API health
            </Link>
          </span>
        </div>
      </div>
    </main>
  );
}
