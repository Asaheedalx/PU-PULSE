import * as React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

const toneStyles: Record<
  AlertTone,
  { icon: LucideIcon; wrapper: string; iconClass: string; headingClass: string }
> = {
  info: {
    icon: Info,
    wrapper: 'border-info-border bg-info-bg',
    iconClass: 'text-info',
    headingClass: 'text-info',
  },
  success: {
    icon: CheckCircle2,
    wrapper: 'border-success-border bg-success-bg',
    iconClass: 'text-success',
    headingClass: 'text-success',
  },
  warning: {
    icon: AlertTriangle,
    wrapper: 'border-warning-border bg-warning-bg',
    iconClass: 'text-warning',
    headingClass: 'text-warning',
  },
  error: {
    icon: ShieldAlert,
    wrapper: 'border-danger-border bg-danger-bg',
    iconClass: 'text-danger',
    headingClass: 'text-danger',
  },
};

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  heading?: React.ReactNode;
  icon?: LucideIcon;
}

/**
 * Inline feedback for errors, notices, and operational states. Uses a text
 * heading plus icon in addition to color.
 */
export function Alert({
  className,
  tone = 'info',
  heading,
  icon,
  children,
  ...props
}: AlertProps) {
  const config = toneStyles[tone];
  const Icon = icon || config.icon;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 rounded-control border px-3.5 py-3', config.wrapper, className)}
      {...props}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', config.iconClass)} aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {heading ? (
          <p className={cn('text-sm font-semibold', config.headingClass)}>{heading}</p>
        ) : null}
        {children ? (
          <div className="text-sm leading-relaxed text-ink-secondary">{children}</div>
        ) : null}
      </div>
    </div>
  );
}
