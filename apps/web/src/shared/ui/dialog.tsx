import { X } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { IconButton } from './icon-button';
import { useModalBehaviour } from './modal';

const WIDTH_STYLES = {
  sm: 'max-w-md',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
} as const;

export type DialogWidth = keyof typeof WIDTH_STYLES;

export interface DialogProps {
  title: string;
  /** Accessible name of the header close button. */
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  width?: DialogWidth;
  /** Clicking the scrim closes the dialog unless a form would lose work. */
  closeOnOverlayClick?: boolean;
  /** Rendered under the body, right-aligned by the caller. */
  footer?: ReactNode;
  /**
   * Rendered in the header, left of the close button.
   *
   * For an action about the dialog itself rather than about the work inside it
   * — "open this in a tab" belongs beside the title, not under a body the
   * reader has to scroll past to reach.
   */
  headerAction?: ReactNode;
  /**
   * `false` makes the panel a fixed-height column whose body owns the scrolling.
   *
   * The default is right for a form, which is as tall as it is. It is wrong for
   * a dialog holding something that must stay whole — a drawn handset — because
   * the panel then grows past the viewport and the reader scrolls the phone out
   * of the frame to reach the buttons.
   */
  isScrollable?: boolean;
}

/**
 * Modal dialog: labelled for assistive tech, Escape to close, focus trapped
 * inside while open and returned to the trigger afterwards, page scroll locked.
 */
export function Dialog({
  title,
  closeLabel,
  onClose,
  children,
  width = 'md',
  closeOnOverlayClick = true,
  footer,
  headerAction,
  isScrollable = true,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useModalBehaviour(panelRef, onClose);

  return (
    <div className="bg-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      {closeOnOverlayClick ? (
        // Mouse-only affordance; Escape and the header button cover the keyboard,
        // so it is hidden from assistive tech to keep one "close" in the a11y tree.
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={onClose}
          className="absolute inset-0 cursor-default"
        />
      ) : null}

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          // `max-h-[90vh]` is the documented exception to the no-arbitrary-value
          // rule: the panel is bounded by the viewport, which no token describes.
          'border-border bg-card rounded-overlay shadow-overlay relative z-10 max-h-[90vh] w-full border p-6',
          isScrollable ? 'space-y-4 overflow-y-auto' : 'flex h-full flex-col gap-4 overflow-hidden',
          WIDTH_STYLES[width],
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4">
          <h2 id={titleId} className="text-foreground text-heading font-bold">
            {title}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            {headerAction}
            <IconButton
              size="sm"
              label={closeLabel}
              onClick={onClose}
              icon={<X className="size-5" aria-hidden="true" />}
            />
          </div>
        </div>
        {isScrollable ? (
          children
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">{children}</div>
        )}
        {footer ? <div className="flex shrink-0 justify-end gap-2 pt-2">{footer}</div> : null}
      </div>
    </div>
  );
}
