import { useId, type InputHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

import { CONTROL_HEIGHT, CONTROL_PADDING, CONTROL_TEXT, type ControlSize } from './control';
import { FIELD_BASE, fieldBorder, fieldErrorId } from './field';
import { FieldError } from './field-error';
import { Label } from './label';

/** Which native control to use, and therefore what the value looks like. */
export type DateTimeMode = 'date' | 'time' | 'datetime';

const INPUT_TYPE: Record<DateTimeMode, string> = {
  date: 'date',
  time: 'time',
  datetime: 'datetime-local',
};

export interface DateTimeFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'type'
> {
  mode?: DateTimeMode | undefined;
  error?: string | undefined;
  label?: string | undefined;
  size?: ControlSize | undefined;
  /** Shown under the control — the restaurant's timezone belongs here. */
  hint?: string | undefined;
}

/**
 * The three native date and time controls, in one component, no picker library.
 *
 * The platform control already knows the user's 12/24-hour preference, their
 * keyboard and their locale's separator; a library picker re-implements all
 * three and gets at least one wrong.
 *
 * The value is whatever the native control emits: `YYYY-MM-DD` for `date`,
 * `HH:mm` for `time`, `YYYY-MM-DDTHH:mm` for `datetime`. Callers that store an
 * ISO instant convert at their own edge — this control does not guess a
 * timezone on anyone's behalf.
 */
export function DateTimeField({
  id,
  mode = 'datetime',
  label,
  error,
  size = 'md',
  hint,
  className,
  ...props
}: DateTimeFieldProps) {
  /*
   * An id is generated when the call site gives none: a `<label>` with no
   * `htmlFor` is decoration, and the control it sits above is then unreachable
   * by name to a screen reader and to `getByLabelText` (rule 11 §G3).
   */
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hasError = error !== undefined && error !== '';
  const hintId = hint === undefined ? undefined : `${fieldId}-hint`;
  const describedBy =
    [fieldErrorId(fieldId, hasError), hintId].filter((value) => value !== undefined).join(' ') ||
    undefined;

  return (
    <div className="w-full space-y-1.5">
      {label === undefined ? null : <Label htmlFor={fieldId}>{label}</Label>}
      <input
        id={fieldId}
        type={INPUT_TYPE[mode]}
        aria-invalid={hasError}
        aria-describedby={describedBy}
        className={cn(
          FIELD_BASE,
          fieldBorder(hasError),
          CONTROL_HEIGHT[size],
          CONTROL_PADDING[size],
          CONTROL_TEXT[size],
          'tabular-nums',
          className,
        )}
        {...props}
      />
      {hint === undefined ? null : (
        <p id={hintId} className="text-label text-muted-foreground">
          {hint}
        </p>
      )}
      {hasError ? <FieldError id={fieldErrorId(fieldId, true)}>{error}</FieldError> : null}
    </div>
  );
}
