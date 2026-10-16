import { ChevronRight } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';

import { cn } from '@/lib/utils';

import { Badge, type BadgeTone } from './badge';
import { FOCUS_RING } from './focus-ring';

/**
 * Not reached · in progress · waiting on somebody else · submitted · sent back.
 *
 * `waiting` is not cosmetic: a step the viewer is not allowed to submit is
 * neither theirs to do nor finished, and showing it as either one left the
 * person staring at a disabled button with no explanation.
 *
 * `rejected` is the sign-off a manager sent back. It is only ever read on a
 * pass that is over, and without it the step that ended the pass looked exactly
 * like the ones that passed.
 */
export type StepChainState = 'pending' | 'current' | 'waiting' | 'done' | 'rejected';

export interface StepChainEntry {
  id: string;
  label: string;
  state: StepChainState;
  /** Reachable only when the chain is interactive; a step not yet reached is not. */
  isDisabled?: boolean | undefined;
}

export interface StepChainProps {
  /** Accessible name for the list, e.g. "Steps". */
  label: string;
  entries: readonly StepChainEntry[];
  /**
   * Makes the chain a tab list. Omitted, it stays a read-only `<ol>`.
   *
   * One component, two modes — the same arrangement `ItemFillView` and
   * `ItemReadView` use. The record page and the template preview show the chain
   * without any navigation of their own, and a second component would have to
   * be kept in step with this one's four states.
   */
  onSelect?: ((id: string) => void) | undefined;
  /** Which entry is shown; required when `onSelect` is given. */
  selectedId?: string | undefined;
  className?: string | undefined;
}

const STATE_TONES: Record<StepChainState, BadgeTone> = {
  pending: 'neutral',
  current: 'primary',
  waiting: 'warning',
  done: 'success',
  rejected: 'danger',
};

/**
 * Where the user is in the run.
 *
 * Read-only it is an `<ol>`, because the order carries meaning. Interactive it
 * is a `role="tablist"`, which is what lets one step fill the screen instead of
 * nine panels competing for it — on a phone held in a freezer, the sticky
 * header used to leave room for about two items.
 *
 * The separators are `aria-hidden` lucide chevrons rather than a typed `>`: a
 * character separator does not align with the badge beside it and cannot take a
 * colour token.
 */
export function StepChain({ label, entries, onSelect, selectedId, className }: StepChainProps) {
  if (onSelect === undefined) {
    return (
      <ol aria-label={label} className={cn('flex flex-wrap items-center gap-1', className)}>
        {entries.map((entry, index) => (
          <li key={entry.id} className="flex items-center gap-1">
            <Badge
              tone={STATE_TONES[entry.state]}
              aria-current={entry.state === 'current' ? 'step' : undefined}
            >
              {entry.label}
            </Badge>
            {index === entries.length - 1 ? null : (
              <ChevronRight aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
            )}
          </li>
        ))}
      </ol>
    );
  }

  return (
    <StepTabs
      label={label}
      entries={entries}
      onSelect={onSelect}
      selectedId={selectedId}
      className={className}
    />
  );
}

/** The DOM id of a step's tab panel, so the tab can point at it. */
export function stepPanelId(id: string): string {
  return `step-panel-${id}`;
}

function tabId(id: string): string {
  return `step-tab-${id}`;
}

interface StepTabsProps extends Omit<StepChainProps, 'onSelect'> {
  onSelect: (id: string) => void;
}

/**
 * The interactive chain.
 *
 * Only the selected tab is in the tab order, and the arrows move between them —
 * the pattern a screen reader user expects from a tab list, and the one a
 * half-built tab strip gets wrong by leaving every tab tabbable. Focus is moved
 * explicitly after a keyboard selection, because the browser does not follow a
 * change of `tabIndex` on its own.
 *
 * A step not yet reached is `aria-disabled` rather than `disabled`: it stays
 * focusable, so somebody arrowing through the run hears that it exists and that
 * it is not available, instead of the tab silently not being there.
 */
function StepTabs({ label, entries, onSelect, selectedId, className }: StepTabsProps) {
  const tabs = useRef(new Map<string, HTMLButtonElement>());

  function move(from: number, delta: number): void {
    const enabled = entries.filter((entry) => entry.isDisabled !== true);
    if (enabled.length === 0) return;
    const current = enabled.findIndex((entry) => entry.id === entries[from]?.id);
    const next = enabled[Math.min(Math.max(current + delta, 0), enabled.length - 1)];
    if (next === undefined || next.id === entries[from]?.id) return;
    onSelect(next.id);
    tabs.current.get(next.id)?.focus();
  }

  function jump(to: 'first' | 'last'): void {
    const enabled = entries.filter((entry) => entry.isDisabled !== true);
    const target = to === 'first' ? enabled[0] : enabled[enabled.length - 1];
    if (target === undefined) return;
    onSelect(target.id);
    tabs.current.get(target.id)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const handled: Record<string, () => void> = {
      ArrowRight: () => {
        move(index, 1);
      },
      ArrowLeft: () => {
        move(index, -1);
      },
      Home: () => {
        jump('first');
      },
      End: () => {
        jump('last');
      },
    };
    const action = handled[event.key];
    if (action === undefined) return;
    event.preventDefault();
    action();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      aria-orientation="horizontal"
      className={cn('flex flex-wrap items-center gap-1', className)}
    >
      {entries.map((entry, index) => {
        const isSelected = entry.id === selectedId;
        const isDisabled = entry.isDisabled === true;

        return (
          <div key={entry.id} className="flex items-center gap-1">
            <button
              type="button"
              role="tab"
              id={tabId(entry.id)}
              aria-selected={isSelected}
              aria-controls={stepPanelId(entry.id)}
              aria-disabled={isDisabled}
              tabIndex={isSelected ? 0 : -1}
              ref={(node) => {
                if (node === null) tabs.current.delete(entry.id);
                else tabs.current.set(entry.id, node);
              }}
              className={cn(
                'rounded-pill',
                FOCUS_RING,
                isDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
              )}
              onClick={() => {
                if (isDisabled) return;
                onSelect(entry.id);
              }}
              onKeyDown={(event) => {
                onKeyDown(event, index);
              }}
            >
              <Badge
                tone={STATE_TONES[entry.state]}
                className={isSelected ? 'ring-ring ring-2' : ''}
              >
                {entry.label}
              </Badge>
            </button>
            {index === entries.length - 1 ? null : (
              <ChevronRight aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
            )}
          </div>
        );
      })}
    </div>
  );
}
