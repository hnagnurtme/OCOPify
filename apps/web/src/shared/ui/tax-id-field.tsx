import { useId, type ChangeEvent } from 'react';

import { Input, type InputProps } from './input';

export interface TaxIdFieldProps extends Omit<
  InputProps,
  'onChange' | 'value' | 'inputMode' | 'maxLength'
> {
  value: string;
  /** Receives the raw text; normalisation happens on blur, not per keystroke. */
  onValueChange: (value: string) => void;
}

/** 10 digits, a hyphen, 3 digits — plus the hyphen itself. */
const MAX_TAX_ID_LENGTH = 14;

/**
 * Formats a Vietnamese tax id as it is typed: ten digits, then a hyphen before
 * the three-digit branch number.
 *
 * It formats rather than validates. Rejecting keystrokes mid-number is how a
 * field becomes impossible to correct — paste a 13-digit number and a strict
 * field refuses the whole thing. The rule that decides valid lives in
 * `@repo/shared-types`, and both this form and the API read it from there.
 */
function formatTaxId(raw: string): string {
  const digits = raw.replace(/[^0-9]/gu, '').slice(0, 13);
  if (digits.length <= 10) return digits;
  return `${digits.slice(0, 10)}-${digits.slice(10)}`;
}

export function TaxIdField({ value, onValueChange, id, ...props }: TaxIdFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <Input
      {...props}
      id={fieldId}
      value={value}
      /* `numeric`, not `tel`: a cooperative's officer fills this on a phone, and
         `tel` offers `+*#` which have no place in a tax id. */
      inputMode="numeric"
      autoComplete="off"
      maxLength={MAX_TAX_ID_LENGTH}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        onValueChange(formatTaxId(event.target.value));
      }}
    />
  );
}
