import { useRef, type KeyboardEvent, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { CONTROL_HEIGHT, CONTROL_PADDING } from './control';
import { FOCUS_RING_INSET } from './focus-ring';

export interface TabOption {
  value: string;
  label: ReactNode;
  /** A count rendered beside the label — how many rows the tab's list holds. */
  count?: number | undefined;
}

export interface TabsProps {
  /** The accessible name of the tab strip; it has no visible heading of its own. */
  label: string;
  options: readonly TabOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** The panel for the selected tab. Only the selected one is rendered. */
  children: ReactNode;
  className?: string | undefined;
}

/**
 * One list at a time, with a real `tablist`: two stacked tables made the lower
 * one invisible below the fold, and a page whose second half is never scrolled
 * to might as well not be there.
 *
 * `SegmentedControl` is the sibling of this component and not a replacement for
 * it: that one is a choice *inside* one view (a unit, a density), so its buttons
 * are `aria-pressed` toggles. These switch which view is on screen, which is
 * what `role="tab"` means to a screen reader — and only tabs get the arrow-key
 * navigation that comes with the role.
 *
 * Activation follows focus (the APG's automatic activation): the panels here are
 * already-fetched lists, so there is nothing to make an arrow key expensive.
 */
export function Tabs({ label, options, value, onValueChange, children, className }: TabsProps) {
  const strip = useRef<HTMLDivElement>(null);
  const selected = options.findIndex((option) => option.value === value);

  // Bound to the tabs rather than to the strip: the key event starts at the
  // focused tab anyway, and a `tablist` carrying a key handler is a container
  // the keyboard never reaches on its own.
  function move(event: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? selected >= last
          ? 0
          : selected + 1
        : event.key === 'ArrowLeft'
          ? selected <= 0
            ? last
            : selected - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1;
    if (next === -1) return;

    event.preventDefault();
    const option = options[next];
    if (option === undefined) return;

    onValueChange(option.value);
    // The roving tabindex only tells the browser which tab *may* take focus;
    // after an arrow key the focus has to be moved there as well, or the next
    // arrow key arrives at the tab the user has already left.
    const tabs = strip.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[next]?.focus();
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div
        ref={strip}
        role="tablist"
        aria-label={label}
        className="border-border flex gap-1 border-b"
      >
        {options.map((option, index) => {
          const isSelected = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              id={tabId(option.value)}
              aria-selected={isSelected}
              aria-controls={panelId(option.value)}
              // One stop in the tab order for the whole strip, per the APG: the
              // arrow keys move between the tabs, Tab leaves for the panel.
              tabIndex={isSelected || (selected === -1 && index === 0) ? 0 : -1}
              onClick={() => {
                onValueChange(option.value);
              }}
              onKeyDown={move}
              className={cn(
                'text-label -mb-px flex cursor-pointer items-center gap-2 border-b-2 font-semibold transition-colors',
                CONTROL_HEIGHT.md,
                CONTROL_PADDING.md,
                FOCUS_RING_INSET,
                isSelected
                  ? 'border-primary text-primary'
                  : 'text-muted-foreground hover:text-foreground border-transparent',
              )}
            >
              {option.label}
              {option.count === undefined ? null : (
                <span
                  className={cn(
                    'rounded-pill text-caption px-1.5 py-0.5 tabular-nums',
                    isSelected
                      ? 'bg-primary-subtle text-primary'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/*
        No `tabIndex` on the panel: it holds its own links and buttons, so a
        focusable wrapper would add a stop that lands on nothing.
      */}
      <div role="tabpanel" id={panelId(value)} aria-labelledby={tabId(value)}>
        {children}
      </div>
    </div>
  );
}

const tabId = (value: string) => `tab-${value}`;
const panelId = (value: string) => `tabpanel-${value}`;
