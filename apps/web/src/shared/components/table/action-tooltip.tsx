import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

export interface ActionTooltipProps {
  /** Tooltip text. When `undefined` or `''`, renders the child directly with no overlay. */
  content: ReactNode;
  /**
   * Set `true` when `content` conveys extra context beyond the trigger's own
   * `aria-label` (for example a `disabledReason`). Links `aria-describedby`
   * onto the trigger; omitted when `content` merely echoes `aria-label` so
   * screen readers do not announce the label twice (WCAG / Modern Web Guidance).
   */
  isDescription?: boolean | undefined;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
}

interface Coordinates {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

const VIEWPORT_PADDING = 8;
const OFFSET = 6;

function computeCoordinates(anchor: HTMLElement): Coordinates {
  const rect = anchor.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const clampedLeft = Math.min(
    Math.max(centerX, VIEWPORT_PADDING + 40),
    (typeof window === 'undefined' ? 1024 : window.innerWidth) - VIEWPORT_PADDING - 40,
  );
  const shouldFlipBottom = rect.top < 44;
  return {
    top: shouldFlipBottom ? rect.bottom + OFFSET : rect.top - OFFSET,
    left: clampedLeft,
    placement: shouldFlipBottom ? 'bottom' : 'top',
  };
}

/**
 * Portal tooltip rendered on `document.body` using OCOPify's `bg-tooltip` and
 * `text-tooltip-foreground` tokens.
 *
 * Satisfies WCAG 1.4.13 (Dismissible via `Escape`, Hoverable over the bubble
 * itself, Persistent while hovered or focused) and escapes `overflow-x-auto`
 * clipping inside sticky table cells.
 */
export function ActionTooltip({ content, isDescription = false, children }: ActionTooltipProps) {
  const tooltipId = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<Coordinates>({ top: 0, left: 0, placement: 'top' });

  const hasContent =
    content !== undefined && content !== null && content !== false && content !== '';

  function clearCloseTimer(): void {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function open(): void {
    if (!hasContent) return;
    clearCloseTimer();
    if (anchorRef.current !== null) {
      setCoords(computeCoordinates(anchorRef.current));
    }
    setIsOpen(true);
  }

  function scheduleClose(): void {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 80);
  }

  useEffect(() => {
    if (!isOpen) return undefined;

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    function onReposition(): void {
      if (anchorRef.current !== null) {
        setCoords(computeCoordinates(anchorRef.current));
      }
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  }, [isOpen]);

  useEffect(
    () => () => {
      clearCloseTimer();
    },
    [],
  );

  if (!isValidElement<HTMLAttributes<HTMLElement>>(children)) {
    return children;
  }

  const childWithAria =
    hasContent && isDescription && children.props['aria-describedby'] === undefined
      ? cloneElement(children, { 'aria-describedby': tooltipId })
      : children;

  return (
    <span
      ref={anchorRef}
      className="inline-flex"
      onMouseEnter={hasContent ? open : undefined}
      onMouseLeave={hasContent ? scheduleClose : undefined}
      onFocus={hasContent ? open : undefined}
      onBlur={hasContent ? scheduleClose : undefined}
    >
      {childWithAria}
      {hasContent && isDescription && !isOpen ? (
        <span id={tooltipId} className="sr-only">
          {content}
        </span>
      ) : null}
      {typeof document !== 'undefined' && hasContent && isOpen
        ? createPortal(
            <div
              id={tooltipId}
              role="tooltip"
              onMouseEnter={open}
              onMouseLeave={scheduleClose}
              style={{
                position: 'fixed',
                top: `${String(coords.top)}px`,
                left: `${String(coords.left)}px`,
                transform:
                  coords.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
              }}
              className={cn(
                'bg-tooltip text-tooltip-foreground text-caption rounded-control shadow-floating z-50 max-w-64 px-2.5 py-1.5 font-normal leading-snug',
              )}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
