import { Check, X } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';

import { cn } from '@/lib/utils';

import { FOCUS_RING } from './focus-ring';
import { stepPanelId } from './step-chain';

/** Not reached · in hand · waiting on somebody else · submitted · sent back. */
export type StepRailState = 'pending' | 'current' | 'waiting' | 'done' | 'rejected';

export interface StepRailEntry {
  id: string;
  label: string;
  state: StepRailState;
  /** Reachable only when the rail is interactive; a step not yet reached is not. */
  isDisabled?: boolean | undefined;
}

export interface StepRailProps {
  /** Accessible name for the rail, e.g. "Steps". */
  label: string;
  entries: readonly StepRailEntry[];
  /** Makes the rail a tab list. Omitted, it stays a read-only `<ol>`. */
  onSelect?: ((id: string) => void) | undefined;
  /** Which entry is shown; required when `onSelect` is given. */
  selectedId?: string | undefined;
  className?: string | undefined;
}

const NODE_STYLES: Record<StepRailState, string> = {
  pending: 'border-border bg-card text-muted-foreground',
  current: 'border-primary bg-primary text-primary-foreground',
  waiting: 'border-warning-border bg-warning-light text-warning',
  done: 'border-success-border bg-success-light text-success',
  rejected: 'border-destructive-border bg-destructive-light text-destructive',
};

const LABEL_STYLES: Record<StepRailState, string> = {
  pending: 'text-muted-foreground',
  current: 'text-foreground font-semibold',
  waiting: 'text-foreground',
  done: 'text-foreground',
  rejected: 'text-destructive',
};

/**
 * The line is painted by the step it runs *into*, so the track fills up behind
 * the run as it advances and the colour changes exactly once, at the live step.
 */
const LINE_STYLES: Record<StepRailState, string> = {
  pending: 'bg-border',
  current: 'bg-primary',
  waiting: 'bg-warning-border',
  done: 'bg-success-border',
  rejected: 'bg-destructive-border',
};

const PAD_TO = 2;

/**
 * The run as one unbroken track, read left to right.
 *
 * The pill row this replaces said what state each step was in and nothing else:
 * five identical badges with no line between them, so the order was carried by
 * reading direction alone. A track makes it a sequence — and the line is drawn
 * edge to edge through every node rather than as a segment per gap, because a
 * line that stops short of each circle reads as five separate markers again,
 * which is the whole thing the track exists to fix.
 *
 * `StepLadder` is the vertical sibling, for a list read top to bottom with room
 * for a second and third line per step. This one is the header of a page whose
 * body is the step in hand — hence the tab semantics.
 */
export function StepRail({ label, entries, onSelect, selectedId, className }: StepRailProps) {
  const nodes = useRef(new Map<string, HTMLButtonElement>());

  function move(from: number, delta: number): void {
    const enabled = entries.filter((entry) => entry.isDisabled !== true);
    if (enabled.length === 0 || onSelect === undefined) return;
    const current = enabled.findIndex((entry) => entry.id === entries[from]?.id);
    const next = enabled[Math.min(Math.max(current + delta, 0), enabled.length - 1)];
    if (next === undefined || next.id === entries[from]?.id) return;
    onSelect(next.id);
    nodes.current.get(next.id)?.focus();
  }

  function jump(to: 'first' | 'last'): void {
    const enabled = entries.filter((entry) => entry.isDisabled !== true);
    const target = to === 'first' ? enabled[0] : enabled[enabled.length - 1];
    if (target === undefined || onSelect === undefined) return;
    onSelect(target.id);
    nodes.current.get(target.id)?.focus();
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
    /*
      Scrollable rather than wrapping: a nine-step procedure that wraps onto
      three rows pushes the step itself off a phone screen, and the order of a
      wrapped rail is no longer obvious.
    */
    <div
      {...(onSelect === undefined
        ? { role: 'list' }
        : { role: 'tablist', 'aria-orientation': 'horizontal' as const })}
      aria-label={label}
      /*
        Room on all four sides. The selected node is scaled and carries an
        outline 2px outside itself, so flush against the card's padding box —
        or against the divider under the rail — that outline is clipped on
        whichever side it meets first. `overflow-x-auto` makes the clipping
        real rather than cosmetic: the scroll container cuts what leaves it.
      */
      className={cn('flex min-w-full items-start overflow-x-auto px-2 py-2', className)}
    >
      {entries.map((entry, index) => {
        const isSelected = entry.id === selectedId;
        const isDisabled = entry.isDisabled === true;
        /*
          The half-line on each side of a node, so two neighbours meet with no
          seam. The outer half of the first and last step is blank: a track that
          runs off the edge points at a step that is not there.
        */
        const isFirst = index === 0;
        const isLast = index === entries.length - 1;
        const lineIn = isFirst ? null : LINE_STYLES[entry.state];
        const lineOut = isLast ? null : LINE_STYLES[entries[index + 1]?.state ?? 'pending'];

        const body = (
          <>
            <span className="flex w-full items-center">
              {/*
                The outer half of the first and last step has no width at all,
                rather than a transparent line of the same length: with it the
                track floated in the middle of the card, the first node sat a
                hand's width from the edge its label was already pinned to, and
                the two no longer lined up.
              */}
              <span
                aria-hidden="true"
                className={cn('h-0.5', isFirst ? 'w-0' : cn('flex-1', lineIn))}
              />
              <span
                aria-hidden="true"
                className={cn(
                  'text-caption rounded-pill flex size-8 shrink-0 items-center justify-center border-2 tabular-nums transition-all',
                  NODE_STYLES[entry.state],
                  /*
                    `outline`, not `ring-offset`: the offset of a ring is painted
                    in the offset colour, so the selected node punched a white
                    notch out of the line running through it. An outline's offset
                    is simply empty, and the track shows through.
                  */
                  isSelected ? 'outline-primary scale-110 outline-2 outline-offset-2' : '',
                )}
              >
                {entry.state === 'done' ? (
                  <Check className="size-4" />
                ) : entry.state === 'rejected' ? (
                  <X className="size-4" />
                ) : (
                  String(index + 1).padStart(PAD_TO, '0')
                )}
              </span>
              <span
                aria-hidden="true"
                className={cn('h-0.5', isLast ? 'w-0' : cn('flex-1', lineOut))}
              />
            </span>
            {/*
              The end labels hug their own edge. Centred under a node that sits
              on the card's border, half of "Tiếp nhận" hangs outside the card.
            */}
            <span
              className={cn(
                'text-caption max-w-full',
                isFirst ? 'self-start text-left' : isLast ? 'self-end text-right' : 'text-center',
                LABEL_STYLES[entry.state],
              )}
            >
              {entry.label}
            </span>
          </>
        );

        /*
          Equal columns that share the whole width: `basis-0 grow` rather than a
          fixed width, so three steps span the card exactly as nine do, and
          `min-w-24` keeps a long name from squeezing the track into a zigzag
          before the rail starts scrolling.
        */
        const shell = 'flex min-w-24 shrink-0 grow basis-0 flex-col items-center gap-1.5';

        if (onSelect === undefined) {
          return (
            <div key={entry.id} role="listitem" className={shell}>
              {body}
            </div>
          );
        }

        return (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={stepPanelId(entry.id)}
            aria-disabled={isDisabled}
            tabIndex={isSelected ? 0 : -1}
            ref={(node) => {
              if (node === null) nodes.current.delete(entry.id);
              else nodes.current.set(entry.id, node);
            }}
            className={cn(
              shell,
              'rounded-control pb-1',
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
            {body}
          </button>
        );
      })}
    </div>
  );
}
