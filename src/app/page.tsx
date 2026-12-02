import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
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
import { cn } from '@/lib/cn';

type Portal = {
  href: string;
  icon: LucideIcon;
  iconClassName: string;
  label: string;
  title: string;
  audience: string;
  description: string;
  access: ReactNode;
  cta: string;
};

const codeClassName =
  'break-all rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-ink';

const portals: Portal[] = [
  {
    href: '/field',
    icon: Users,
    iconClassName: 'bg-brand-tint text-brand',
    label: 'Public',
    title: 'Voter Guide & Ad-Hoc Staff Training',
    audience: 'Voters and prospective ad-hoc staff',
    description:
      'Ask how to register, what to bring, or what happens at the polling unit. Trainees can practise official election-day duties.',
    access: 'Access: 1-click demo sign-in or an email account.',
    cta: 'Open voter guide',
  },
  {
    href: '/election-day',
    icon: WifiOff,
    iconClassName: 'bg-brand text-white',
    label: 'Election Day',
    title: 'Election Day Officer Companion',
    audience: 'Polling-unit officers on election day',
    description:
      'Activate a polling unit, describe an issue in English or Nigerian Pidgin, and follow step-by-step fixes. When the network is down, prepare a signed 160-character SMS for 2G escalation.',
    access: (
      <>
        Demo PU code: <code className={codeClassName}>PU-SIM00002-2027</code>
      </>
    ),
    cta: 'Open officer companion',
  },
  {
    href: '/dashboard',
    icon: Radio,
    iconClassName: 'bg-info-bg text-info',
    label: 'Ward Support',
    title: 'Ward Support Desk',
    audience: 'RATECH and SPO ward officers',
    description:
      'Review field alerts, reply by SMS or record a site visit, issue polling-unit access codes, and track hard-to-reach priority units.',
    access: 'Access: 1-click demo RATECH or SPO ward sign-in.',
    cta: 'Open ward desk',
  },
  {
    href: '/admin',
    icon: BarChart3,
    iconClassName: 'bg-navy text-white',
    label: 'Command',
    title: 'Operations Command Portal',
    audience: 'National, State, and LGA ICT teams',
    description:
      'Track readiness across State, LGA, and Ward levels, manage ICT accounts, upload registers and manuals, review public reach counts, and audit activity.',
    access: (
      <>
        Demo login: <code className={codeClassName}>admin@pupulse.demo / Admin2027!</code>
      </>
    ),
    cta: 'Open command portal',
  },
];

const supportPoints: Array<{ icon: LucideIcon; title: string; description: string }> = [
  {
    icon: WifiOff,
    title: 'Offline when it matters',
    description:
      'Election-day guidance, polling-unit data, and the triage model are cached on the device, so the officer companion keeps working without mobile data.',
  },
  {
    icon: Radio,
    title: 'Escalates over 2G SMS',
    description:
      'When the network is weak or absent, the portal prepares a signed 160-character SMS packet for a standard phone signal.',
  },
  {
    icon: BookOpen,
    title: 'Grounded in INEC material',
    description:
      'Public and training answers come from uploaded INEC manuals, with strict abstention when the source material cannot support an answer.',
  },
];

const safeguards: Array<{ icon: LucideIcon; title: string; description: string }> = [
  {
    icon: Shield,
    title: 'Synthetic data only',
    description: 'Zero voter PII across 900 synthetic polling units.',
  },
  {
    icon: CheckCircle2,
    title: 'Human in the loop',
    description: 'Every alert requires an SMS reply or recorded site visit.',
  },
  {
    icon: Lock,
    title: 'Scoped access',
    description: 'Per-PU HMAC-SHA256 and rate-limited authentication.',
  },
];

function PortalCard({ portal }: { portal: Portal }) {
  const Icon = portal.icon;

  return (
    <Link
      href={portal.href}
      className="group rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
    >
      <Card className="flex h-full flex-col transition-[border-color,box-shadow] duration-150 group-hover:border-brand-border group-hover:shadow-raised motion-reduce:transition-none">
        <div className="flex flex-1 flex-col gap-4 p-card">
          <div className="flex items-start justify-between gap-3">
            <span
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-control',
                portal.iconClassName
              )}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <Badge tone="neutral">{portal.label}</Badge>
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-bold leading-snug tracking-tight text-ink">
              {portal.title}
            </h3>
            <p className="text-sm text-ink-secondary">
              <span className="font-semibold text-ink">For:</span> {portal.audience}
            </p>
            <p className="text-sm leading-relaxed text-ink-secondary">{portal.description}</p>
          </div>
        </div>

        <div className="space-y-3 border-t border-line px-card py-3.5">
          <div className="text-xs leading-relaxed text-ink-muted">{portal.access}</div>
          <span className={buttonClasses({ size: 'sm', className: 'w-full' })}>
            {portal.cta}
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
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
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-control bg-brand text-xs font-bold text-white">
              PU
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-ink">PU-Pulse</p>
              <p className="text-xs text-ink-muted">Polling Unit Pulse</p>
            </div>
          </div>
          <Badge tone="brand" className="hidden sm:inline-flex">
            #AI4Elections 2026 · Track 2
          </Badge>
          <Badge tone="brand" className="sm:hidden">
            2026 Prototype
          </Badge>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-14">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">
              Independent evaluation build · Track 2
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
              Clear election-day guidance, from voter questions to ward escalation.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              PU-Pulse gives voters and prospective ad-hoc staff grounded answers, helps
              polling-unit officers resolve issues offline, and helps ward and ICT teams escalate
              and respond.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <WifiOff className="h-4 w-4 text-brand" aria-hidden="true" />
                Offline officer companion
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-brand" aria-hidden="true" />
                Synthetic data only
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand" aria-hidden="true" />
                Human decisions in the loop
              </span>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="portals-heading"
          className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 sm:pb-12"
        >
          <div className="flex flex-col gap-2 border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="portals-heading"
                className="text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                Choose your portal
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
                Start with the role that matches what you need to do. Each portal is scoped to a
                different audience.
              </p>
            </div>
            <p className="text-xs font-medium text-ink-muted">Four role-specific entry points</p>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:gap-5">
            {portals.map((portal) => (
              <PortalCard key={portal.href} portal={portal} />
            ))}
          </div>
        </section>

        <section aria-labelledby="support-heading" className="border-y border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            <div className="max-w-2xl">
              <h2
                id="support-heading"
                className="text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                How it supports the field
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                The technical detail stays in the background so voters and officers can focus on
                the task in front of them.
              </p>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {supportPoints.map((point) => {
                const Icon = point.icon;
                return (
                  <Card key={point.title} className="h-full p-card">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-tint text-brand">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="text-sm font-bold text-ink">{point.title}</h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                      {point.description}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="about-heading"
          className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-5">
              <h2
                id="about-heading"
                className="text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                About this prototype
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                PU-Pulse is an independent prototype built for the #AI4Elections Hackathon (2026).
                It demonstrates how role-specific guidance and offline escalation could work using
                synthetic operational datasets and publicly available electoral guidelines.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                It is not connected to INEC systems, is not endorsed by INEC, and is not approved
                for operational electoral deployment.
              </p>
              <Alert tone="warning" heading="Not an official INEC system" className="mt-5">
                This evaluation build must not be used for live electoral operations or treated as
                official INEC guidance.
              </Alert>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <Card className="p-card">
                <div className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-tint text-brand">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-ink">Role separation in production</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                      In live deployment, the root domain routes only to the public Voter &amp;
                      Training portal (<code className={codeClassName}>/field</code>). Election
                      Day (<code className={codeClassName}>/election-day</code>), Ward Support (
                      <code className={codeClassName}>/dashboard</code>), and Operations (
                      <code className={codeClassName}>/admin</code>) portals would live on
                      separate, unlisted entry points with no cross-links from public pages. All
                      four are shown on this page only for #AI4Elections evaluation.
                    </p>
                  </div>
                </div>
              </Card>

              <details className="group rounded-card border border-line bg-surface shadow-card">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-card px-card py-3.5 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2 focus-visible:ring-offset-surface [&::-webkit-details-marker]:hidden">
                  Technical notes for evaluators
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>
                <ul className="list-disc space-y-2 border-t border-line py-3.5 pl-9 pr-card text-sm leading-relaxed text-ink-secondary marker:text-ink-faint">
                  <li>
                    Public and training answers are grounded in uploaded 2026 electoral guidelines
                    at <code className={codeClassName}>temperature: 0.0</code> with strict
                    abstention; no internal staff controls are exposed.
                  </li>
                  <li>
                    The offline officer companion uses browser-cached, quantized ONNX embeddings (
                    <code className={codeClassName}>all-MiniLM-L6-v2</code>) for English and
                    Nigerian Pidgin triage.
                  </li>
                  <li>
                    Escalations are 160-character HMAC-SHA256 signed 2G SMS packets. The ward desk
                    verifies them, enforces human-in-the-loop resolution, and ranks Hard-to-Reach
                    Priority Units with trained Logistic Regression.
                  </li>
                  <li>
                    Command analytics cover State → LGA → Ward readiness, No-Network PU tracking,
                    live guideline and CSV uploads, anonymized public reach counts, and filtered
                    audit logs.
                  </li>
                </ul>
              </details>

              <div className="grid gap-3 sm:grid-cols-3">
                {safeguards.map((safeguard) => {
                  const Icon = safeguard.icon;
                  return (
                    <Card key={safeguard.title} className="h-full p-4">
                      <Icon className="h-4 w-4 text-brand" aria-hidden="true" />
                      <h3 className="mt-2.5 text-sm font-bold text-ink">{safeguard.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                        {safeguard.description}
                      </p>
                    </Card>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 text-center sm:px-6">
          <p className="text-xs leading-relaxed text-ink-muted">
            Independent prototype built for the <strong>#AI4Elections Hackathon (2026)</strong>{' '}
            using synthetic operational datasets and publicly available electoral guidelines. Not
            an official INEC portal and not approved for operational electoral deployment.
          </p>
        </div>
      </footer>
    </div>
  );
}
