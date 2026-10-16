import { cn } from '@/lib/utils';

import { CONTROL_HEIGHT, CONTROL_PADDING } from './control';
import { FOCUS_RING_INSET } from './focus-ring';

export interface NavRowOptions {
  /** The row is the page being shown. */
  isActive?: boolean;
  /** A section header whose open or closed group holds the current page. */
  isParentOfActive?: boolean;
  /** A child row: one step down the scale, so depth reads without a second colour. */
  isNested?: boolean;
  /** Rail mode: the icon alone, centred in a square. */
  isIconOnly?: boolean;
}

/**
 * The one row style in the sidebar, for section headers and links alike.
 *
 * Headers used to be `text-foreground` while links were `text-muted-foreground`,
 * which put two colours on rows of the same rank — and a section holding one
 * page renders as a link, so the same entry changed colour depending on how
 * many siblings it happened to have.
 *
 * So colour carries exactly one meaning here: the current page. Depth is told
 * by size and the guide line beside the children, and emphasis by weight. The
 * ring is the inset variant, because an offset ring is clipped by the sidebar's
 * own edge.
 */
export function navRowClass({
  isActive = false,
  isParentOfActive = false,
  isNested = false,
  isIconOnly = false,
}: NavRowOptions = {}): string {
  return cn(
    'rounded-control flex w-full cursor-pointer items-center gap-2.5 transition-colors',
    isNested ? cn('text-label', CONTROL_HEIGHT.sm) : cn('text-body', CONTROL_HEIGHT.md),
    isIconOnly ? 'justify-center px-0' : isNested ? CONTROL_PADDING.sm : CONTROL_PADDING.md,
    /*
      The active row is told twice: by the tint, and by a bar on its leading
      edge. The tint alone is a 50-step green that all but disappears next to a
      hovered row, and on the rail there is no label to carry the weight — the
      bar is what makes the current page findable at a glance.
    */
    isActive
      ? cn(
          'bg-selected text-primary relative font-semibold',
          'before:bg-primary before:rounded-pill before:absolute before:inset-y-1.5 before:left-0 before:w-0.5',
        )
      : cn(
          'hover:bg-muted hover:text-foreground',
          // A closed section still has to read as current; weight says so
          // without borrowing the active row's colour.
          isParentOfActive ? 'text-foreground font-semibold' : 'text-foreground-secondary',
          isNested ? 'font-normal' : 'font-medium',
        ),
    FOCUS_RING_INSET,
  );
}
