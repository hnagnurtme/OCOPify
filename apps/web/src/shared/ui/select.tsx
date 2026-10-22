import { ChevronDown } from 'lucide-react';
import { useId, type SelectHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

import { CONTROL_HEIGHT, CONTROL_PADDING, CONTROL_TEXT, type ControlSize } from './control';
import { FIELD_BASE, fieldBorder, fieldErrorId } from './field';
import { FieldError } from './field-error';
import { Label } from './label';

export interface SelectOption {
  value: string;
  label: string;
  /**
   * Shown but not choosable. Listing an unavailable option greyed out beats
   * leaving it out: an operator who knows the entry exists and cannot find it
   * goes looking for a bug.
   */
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string | undefined;
  error?: string | undefined;
  size?: ControlSize | undefined;
  options: readonly SelectOption[];
  /** Rendered as a disabled-looking first entry with an empty value. */
  placeholder?: string | undefined;
  /** One quiet line under the control. */
  hint?: string | undefined;
  /** Draws the asterisk on the label and marks the control required. */
  isRequired?: boolean;
}

export function Select({
  id,
  label,
  error,
  size = 'md',
  options,
  placeholder,
  hint,
  isRequired = false,
  className,
  ...props
}: SelectProps) {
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
    /*
     * `className` sizes the whole control, not the `<select>` inside it: the
     * chevron is positioned against this box, so a width or a `hidden` landing
     * on the inner element alone would leave the icon floating beside nothing.
     */
    <div className={cn('w-full space-y-1.5', className)}>
      {label === undefined ? null : (
        <Label htmlFor={fieldId} isRequired={isRequired}>
          {label}
        </Label>
      )}
      {/*
        The native arrow is drawn by the platform: a different glyph per OS, in a
        colour the theme cannot reach, hard against the right edge. `appearance-none`
        removes it and the chevron below replaces it — one icon set, one colour
        token, and `pr-9` reserves room so the text cannot run underneath it.
      */}
      <div className="relative">
        <select
          id={fieldId}
          aria-invalid={hasError}
          aria-required={isRequired}
          aria-describedby={describedBy}
          className={cn(
            FIELD_BASE,
            fieldBorder(hasError),
            CONTROL_HEIGHT[size],
            CONTROL_PADDING[size],
            CONTROL_TEXT[size],
            'cursor-pointer appearance-none pr-9',
          )}
          {...props}
        >
          {placeholder === undefined ? null : <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled ?? false}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 my-auto size-4"
        />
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
