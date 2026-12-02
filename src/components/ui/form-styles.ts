import { cn } from '@/lib/cn';

/**
 * Shared control surface used by Input, Select, and Textarea. Keeps default,
 * focus, invalid, and disabled states consistent across portals.
 */
export const controlBaseClassName = cn(
  'w-full rounded-control border border-line bg-surface-subtle px-3 text-sm text-ink',
  'placeholder:text-ink-faint transition-colors motion-reduce:transition-none',
  'focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20',
  'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-faint',
  'aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger/20'
);

export const inputClassName = cn(controlBaseClassName, 'h-10 py-2');

export const selectClassName = cn(controlBaseClassName, 'h-10 appearance-none py-2 pr-9');

export const textareaClassName = cn(controlBaseClassName, 'min-h-24 resize-y py-2.5');
