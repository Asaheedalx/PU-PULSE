import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Lock,
  Radio,
  Shield,
  Users,
  WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Alert, Badge, Card, buttonClasses } from '@/components/ui';
import { PuPulseLogo } from '@/components/pu-pulse-logo';
import { cn } from '@/lib/cn';

type Portal = {
  href: string;
  icon: LucideIcon;
  iconClassName: string;
  accentBorder: string;
  label: string;
  badgeTone: 'brand' | 'neutral';
  primaryCta?: boolean;
  stepTag?: string;
  title: string;
  audience: string;
  description: string;
  access: ReactNode;
  cta: string;
};

const codeClassName =
  'break-all rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink';

const corePortals: Portal[] = [
  {
    href: '/officer',
    icon: WifiOff,
    iconClassName: 'bg-brand text-white',
    accentBorder: 'border-t-4 border-t-brand',
    label: 'PO / APO · Offline PWA',
    badgeTone: 'brand',
    primaryCta: true,
    stepTag: 'Step 1 · At the Polling Unit',
    title: 'PU-Pulse Officer',
    audience: 'Presiding Officers (PO & APOs)',
    description:
      'Look up INEC procedures offline in English or Nigerian Pidgin and escalate unresolved BVAS or operational faults to SPO or RATECH via signed 160-character 2G SMS.',
    access: (
      <>
        Demo PU code: <code className={codeClassName}>PU-SIM00002-2027</code>
      </>
    ),
    cta: 'Open PU-Pulse Officer',
  },
  {
    href: '/ward',
    icon: Radio,
    iconClassName: 'bg-info-bg text-info',
    accentBorder: 'border-t-4 border-t-info',
    label: 'RATECH & SPO · Live Desk',
    badgeTone: 'brand',
    primaryCta: true,
    stepTag: 'Step 2 · At the Ward Desk',
    title: 'PU-Pulse Ward',
    audience: 'Ward RATECH & Supervisory Presiding Officers',
    description:
      'Verify incoming HMAC-signed PU SMS alerts, resolve via SMS reply or recorded site visit, issue PU access codes, and monitor hard-to-reach priority units.',
    access: 'Access: 1-click demo RATECH or SPO sign-in',
    cta: 'Open PU-Pulse Ward',
  },
];

const supportingPortals: Portal[] = [
  {
    href: '/guide',
    icon: Users,
    iconClassName: 'bg-brand-tint text-brand',
    accentBorder: '',
    label: 'Public · Online AI',
    badgeTone: 'neutral',
    title: 'PU-Pulse Guide',
    audience: 'Voters & Prospective Ad-Hoc Staff Trainees',
    description:
      'Interactive online Voter Guide and Ad-Hoc Staff Training grounded strictly in uploaded 2026 electoral guidelines (temperature: 0.0) with explicit abstention.',
    access: 'Access: 1-click demo sign-in or email account',
    cta: 'Open PU-Pulse Guide',
  },
  {
    href: '/admin',
    icon: BarChart3,
    iconClassName: 'bg-navy text-white',
    accentBorder: '',
    label: 'National / State / LGA ICT',
    badgeTone: 'neutral',
    title: 'PU-Pulse Command',
    audience: 'National, State & LGA ICT Teams',
    description:
      'Track State → LGA → Ward readiness and No-Network units, upload INEC manuals and PU registers, manage ICT accounts, monitor public reach, and review activity logs.',
    access: (
      <>
        Demo login: <code className={codeClassName}>admin@pupulse.demo / Admin2027!</code>
      </>
    ),
    cta: 'Open PU-Pulse Command',
  },
];

function PortalCard({ portal }: { portal: Portal }) {
  const Icon = portal.icon;

  return (
    <Link
      href={portal.href}
      className="group rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
    >
      <Card
        className={cn(
          'flex h-full flex-col overflow-hidden transition-[border-color,box-shadow,transform] duration-150 group-hover:-translate-y-0.5 group-hover:border-brand-border group-hover:shadow-raised motion-reduce:transition-none',
          portal.accentBorder
        )}
      >
        <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
          {portal.stepTag && (
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand">
              {portal.stepTag}
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-control',
                  portal.iconClassName
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold leading-snug tracking-tight text-ink">
                  {portal.title}
                </h3>
                <p className="text-xs text-ink-muted">{portal.audience}</p>
              </div>
            </div>
            <Badge tone={portal.badgeTone} className="shrink-0">
              {portal.label}
            </Badge>
          </div>

          <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
            {portal.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-muted/40 px-4 py-3 sm:px-5">
          <div className="text-xs text-ink-muted">{portal.access}</div>
          <span
            className={buttonClasses({
              size: 'sm',
              variant: portal.primaryCta ? undefined : 'secondary',
            })}
          >
            {portal.cta}
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </span>
        </div>
      </Card>
    </Link>
  );
}

export default function ReviewerShowcasePage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <PuPulseLogo className="h-8 w-8 shadow-sm" />
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-ink">PU-Pulse</p>
              <p className="text-[11px] text-ink-muted">Polling Unit Pulse · Installable PWA</p>
            </div>
          </div>

          <Badge tone="brand">#AI4Elections 2026 · Track 2</Badge>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-5 sm:px-6 sm:py-6">
        {/* Executive Hero Banner — Full Electoral Lifecycle */}
        <section className="rounded-card bg-gradient-to-br from-[#0F172A] via-[#122620] to-[#14532D] p-5 text-white shadow-raised sm:p-7">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="max-w-3xl space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                #AI4Elections 2026 · Track 2 Evaluation Hub
              </div>
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                End-to-end electoral support—from voter guidance &amp; staff training to offline
                polling-unit escalation.
              </h1>
              <p className="max-w-2xl text-xs leading-relaxed text-slate-200 sm:text-sm">
                <strong className="text-white">PU-Pulse</strong> combines{' '}
                <strong className="text-emerald-200">online voter education &amp; ad-hoc training</strong>{' '}
                grounded in official guidelines with{' '}
                <strong className="text-emerald-200">
                  100% offline polling-unit triage and signed 2G SMS escalation to SPO &amp; RATECH
                </strong>
                , backed by Ward-to-National readiness analytics.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:w-auto lg:shrink-0">
              <div className="rounded-control border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
                <div className="text-base font-bold text-white sm:text-lg">4 Roles</div>
                <div className="text-[11px] text-emerald-100">Isolated PWAs</div>
              </div>
              <div className="rounded-control border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
                <div className="text-base font-bold text-white sm:text-lg">160ch</div>
                <div className="text-[11px] text-emerald-100">HMAC 2G SMS</div>
              </div>
              <div className="rounded-control border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
                <div className="text-base font-bold text-white sm:text-lg">900</div>
                <div className="text-[11px] text-emerald-100">Synthetic PUs</div>
              </div>
            </div>
          </div>
        </section>

        {/* Tier 1: Core Election-Day Operations Loop */}
        <section aria-labelledby="core-portals-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="core-portals-heading" className="text-base font-bold tracking-tight text-ink">
                Core Election-Day Operations
              </h2>
              <p className="text-xs text-ink-muted">
                Offline-capable Polling Unit triage linked directly to Ward SPO &amp; RATECH
                response over 2G SMS
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              PU-Pulse Officer ↔ 2G SMS ↔ PU-Pulse Ward
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {corePortals.map((portal) => (
              <PortalCard key={portal.href} portal={portal} />
            ))}
          </div>
        </section>

        {/* Tier 2: Pre-Election Education & Command Oversight */}
        <section aria-labelledby="supporting-portals-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="supporting-portals-heading"
              className="text-sm font-bold uppercase tracking-wider text-ink-muted"
            >
              Pre-Election Guidance &amp; Command Oversight
            </h2>
            <p className="text-xs text-ink-muted">
              Online civic education, ad-hoc staff training, guideline publishing, and readiness
              analytics
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {supportingPortals.map((portal) => (
              <PortalCard key={portal.href} portal={portal} />
            ))}
          </div>
        </section>

        {/* Bottom Strip: Disclaimer, Post-Evaluation Routing & Technical Notes */}
        <section className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Alert
              tone="warning"
              heading="Independent #AI4Elections prototype — not an official INEC system"
              className="h-full"
            >
              Built solely on synthetic operational datasets and public electoral guidelines. It is
              not connected to INEC systems, not endorsed by INEC, and not approved for live
              electoral deployment.
            </Alert>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <Card className="p-4">
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                <div className="text-xs leading-relaxed text-ink-secondary">
                  <span className="font-bold text-ink">
                    Evaluation hub vs. live deployment routing:{' '}
                  </span>
                  All four portals are indexed on this root domain strictly for #AI4Elections
                  hackathon evaluation. After evaluation and in live deployment, the root domain
                  will redirect directly to the public Voter &amp; Training portal (
                  <code className={codeClassName}>/guide</code>), while{' '}
                  <code className={codeClassName}>/officer</code>,{' '}
                  <code className={codeClassName}>/ward</code>, and{' '}
                  <code className={codeClassName}>/admin</code> remain on separate, unlisted URLs
                  with zero cross-links from public pages.
                </div>
              </div>
            </Card>

            <details className="group rounded-card border border-line bg-surface shadow-card">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 py-3 text-xs font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 [&::-webkit-details-marker]:hidden">
                Technical architecture &amp; security notes for evaluators
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <ul className="list-disc space-y-1.5 border-t border-line py-3 pl-8 pr-4 text-xs leading-relaxed text-ink-secondary marker:text-ink-faint">
                <li>
                  <strong>Offline Edge AI:</strong> Browser-cached quantized ONNX embeddings (
                  <code className={codeClassName}>all-MiniLM-L6-v2</code>) triage English and
                  Nigerian Pidgin faults with zero mobile data and a 0.65 abstention floor.
                </li>
                <li>
                  <strong>Tamper-Evident 2G SMS:</strong> Escalations pack into 160-character
                  HMAC-SHA256 signed packets with per-PU revocable secrets verified at{' '}
                  <code className={codeClassName}>/v1/sms/ingest</code>.
                </li>
                <li>
                  <strong>Logistics ML &amp; Human-in-the-Loop:</strong> Trained Logistic
                  Regression scores Hard-to-Reach Priority Units; every alert requires an SPO or
                  RATECH SMS reply or site visit.
                </li>
                <li>
                  <strong>Grounded Public Q&amp;A &amp; Auth Hardening:</strong> Voter and Trainee
                  answers run strictly on uploaded 2026 guidelines at{' '}
                  <code className={codeClassName}>temperature: 0.0</code>, with rate-limited auth
                  and role-scoped password recovery.
                </li>
              </ul>
            </details>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-3.5 text-center text-[11px] text-ink-muted sm:px-6">
          <span className="inline-flex items-center gap-1">
            <Shield className="h-3.5 w-3.5 text-brand" aria-hidden="true" /> Zero voter PII
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-brand" aria-hidden="true" /> Human in the loop
          </span>
          <span>·</span>
          <span>#AI4Elections Hackathon (2026) Prototype · Not an official INEC portal</span>
        </div>
      </footer>
    </div>
  );
}