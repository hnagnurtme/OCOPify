import { useId, type TextareaHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

import { FIELD_BASE, fieldBorder, fieldErrorId } from './field';
import { FieldError } from './field-error';
import { Label } from './label';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string | undefined;
  label?: string | undefined;
}

/** Multi-line text, same shell as Input so the two never drift apart visually. */
export function Textarea({ id, label, error, rows = 4, className, ...props }: TextareaProps) {
  /*
   * An id is generated when the call site gives none: a `<label>` with no
   * `htmlFor` is decoration, and the control it sits above is then unreachable
   * by name to a screen reader and to `getByLabelText` (rule 11 §G3).
   */
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hasError = error !== undefined && error !== '';

  return (
    <div className="w-full space-y-1.5">
      {label === undefined ? null : <Label htmlFor={fieldId}>{label}</Label>}
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={hasError}
        aria-describedby={fieldErrorId(fieldId, hasError)}
        className={cn(
          FIELD_BASE,
          fieldBorder(hasError),
          'text-body resize-y px-3.5 py-2.5',
          className,
        )}
        {...props}
      />
      {hasError ? <FieldError id={fieldErrorId(fieldId, true)}>{error}</FieldError> : null}
    </div>
  );
}
