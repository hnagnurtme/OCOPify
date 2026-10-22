import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { CONTROL_HEIGHT, CONTROL_PADDING, CONTROL_TEXT, type ControlSize } from './control';
import { FIELD_BASE, fieldBorder, fieldErrorId } from './field';
import { FieldError } from './field-error';
import { FOCUS_RING_INSET } from './focus-ring';
import { Label } from './label';

export interface NumberFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'type'
> {
  error?: string | undefined;
  label?: string | undefined;
  size?: ControlSize | undefined;
  /** Rendered inside the frame, after the value: `°C`, `kg`, `%`. */
  unit?: string | undefined;
  /** A target range or a measuring instruction, under the control. */
  hint?: string | undefined;
  /** Draws the asterisk on the label and marks the control required. */
  isRequired?: boolean;
  /**
   * Live per-field feedback — a lucide icon plus nothing else. The runner shows
   * it the moment a reading leaves the field, so a bad temperature is caught at
   * the freezer door rather than at the bottom of the form.
   */
  status?: ReactNode;
}

/**
 * A numeric reading. Separate from `Input` because the differences are not
 * cosmetic: the unit is a frame adornment rather than part of the typed value,
 * the ring has to be inset (an offset ring would be clipped by the adornment
 * row), and `inputMode="decimal"` is what puts a minus sign on a phone keypad.
 */
export function NumberField({
  id,
  label,
  error,
  size = 'md',
  unit,
  hint,
  isRequired = false,
  status,
  className,
  ...props
}: NumberFieldProps) {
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
      {label === undefined ? null : (
        <Label htmlFor={fieldId} isRequired={isRequired}>
          {label}
        </Label>
      )}
      <div className="relative">
        <input
          id={fieldId}
          type="number"
          inputMode="decimal"
          aria-invalid={hasError}
          aria-required={isRequired}
          aria-describedby={describedBy}
          className={cn(
            FIELD_BASE,
            fieldBorder(hasError),
            CONTROL_HEIGHT[size],
            CONTROL_PADDING[size],
            CONTROL_TEXT[size],
            FOCUS_RING_INSET,
            'tabular-nums',
            unit === undefined && status === undefined ? '' : 'pr-16',
            className,
          )}
          {...props}
        />
        <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center gap-1.5 pr-3">
          {status}
          {unit === undefined ? null : (
            <span className="text-label text-muted-foreground">{unit}</span>
          )}
        </span>
      </div>
      {hint === undefined ? null : (
        <p id={hintId} className="text-label text-muted-foreground">
          {hint}
        </p>
      )}
      {hasError ? <FieldError id={fieldErrorId(fieldId, true)}>{error}</FieldError> : null}
    </div>
  );
}
