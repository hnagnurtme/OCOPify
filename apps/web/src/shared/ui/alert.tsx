import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

const TONE_STYLES = {
  danger: 'bg-destructive-light border-destructive-border text-destructive',
  warning: 'bg-warning-light border-warning-border text-warning',
  success: 'bg-success-light border-success-border text-success',
  info: 'bg-primary-light border-primary/20 text-primary',
} as const;

const TONE_ICONS = {
  danger: AlertCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
} as const;

export type AlertTone = keyof typeof TONE_STYLES;

export interface AlertProps {
  tone?: AlertTone;
  /** A bold first line above the body. */
  title?: string | undefined;
  /** Placed at the end of the row; wraps below the text under `sm`. */
  action?: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * An inline message about the block it sits in — a failed submit, a permission
 * refusal. Carries an icon as well as a colour, so the meaning survives for a
 * reader who cannot tell the two tones apart (rule 11, section G2).
 *
 * `role="alert"` for the tones that report a problem; a success note does not
 * interrupt a screen reader mid-sentence.
 */
export function Alert({ tone = 'danger', title, action, children, className }: AlertProps) {
  const ToneIcon = TONE_ICONS[tone];
  const isProblem = tone === 'danger' || tone === 'warning';

  return (
    <div
      role={isProblem ? 'alert' : 'status'}
      className={cn(
        'text-body rounded-inner flex flex-col gap-2 border p-3 sm:flex-row sm:items-start',
        TONE_STYLES[tone],
        className,
      )}
    >
      <div className="flex flex-1 items-start gap-2">
        <ToneIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="flex-1">
          {title ? <p className="font-semibold">{title}</p> : null}
          {children}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
