import { useId, type TextareaHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

import { FIELD_BASE, fieldBorder, fieldErrorId } from './field';
import { FieldError } from './field-error';
import { Label } from './label';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string | undefined;
  label?: string | undefined;
  /** One quiet line under the control — a character count, a reminder. */
  hint?: string | undefined;
  /** Draws the asterisk on the label and marks the control required. */
  isRequired?: boolean;
}

/** Multi-line text, same shell as Input so the two never drift apart visually. */
export function Textarea({
  id,
  label,
  error,
  hint,
  isRequired = false,
  rows = 4,
  className,
  ...props
}: TextareaProps) {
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
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={hasError}
        aria-required={isRequired}
        aria-describedby={describedBy}
        className={cn(
          FIELD_BASE,
          fieldBorder(hasError),
          'text-body resize-y px-3.5 py-2.5',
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
