import { type LabelHTMLAttributes, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  children: ReactNode;
  /** Draws Figma's red asterisk after the text. */
  isRequired?: boolean;
}

/**
 * The single field-label style. Always `htmlFor`-linked — see rule 11, G3.
 *
 * The asterisk sits *beside* the `<label>` rather than inside it, and is
 * `aria-hidden`: a star inside the element would end up in the field's
 * accessible name — "Tên sản phẩm *" — which is both what a screen reader
 * would read out and what every `getByLabelText` would then have to match.
 * The control's own `required` carries the meaning instead.
 */
export function Label({ className, children, isRequired = false, ...props }: LabelProps) {
  const label = (
    <label className={cn('text-foreground text-label block font-semibold', className)} {...props}>
      {children}
    </label>
  );

  if (!isRequired) return label;

  return (
    <span className="flex items-baseline gap-0.5">
      {label}
      <span aria-hidden="true" className="text-destructive">
        *
      </span>
    </span>
  );
}
