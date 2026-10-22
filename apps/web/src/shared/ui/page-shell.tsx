import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

const WIDTH = {
  /** Admin list pages. */
  page: 'max-w-page',
  /** A single form, centred. */
  form: 'max-w-form',
  /** Edge to edge, for a page that manages its own columns. */
  full: 'max-w-none',
} as const;

export interface PageShellProps {
  children: ReactNode;
  /**
   * The page's own title block, drawn as a band across the top: card
   * background, one hairline below it, and it stays put while the page scrolls.
   *
   * Outside the content padding on purpose — the band runs edge to edge, and a
   * `PageHeader` placed among the children would sit inside the gutter and
   * scroll away with the first section (Figma `Page header`, DR-0028).
   */
  header?: ReactNode;
  width?: keyof typeof WIDTH;
  /** Centre the content vertically — for a loader, an error or an auth screen. */
  isCentered?: boolean;
  /**
   * Fill the slot exactly and never scroll the page: the children own the
   * height and scroll inside themselves. For a page whose panes must all stay
   * on screen, such as a map beside a list.
   *
   * The slot, not the viewport: the app bar above is part of the screen too, so
   * `h-dvh` here cost the page exactly one header of overflow.
   */
  isFullHeight?: boolean;
  className?: string | undefined;
}

/**
 * The page frame: background, outer padding, content width. Repeated by hand in
 * every page before this existed, which is how three pages ended up with three
 * different maximum widths.
 *
 * It fills its slot rather than claiming the viewport: inside the app shell the
 * header already takes part of the screen, and a `min-h-screen` page under it
 * puts a scrollbar on every page that has nothing to scroll.
 */
export function PageShell({
  children,
  header,
  width = 'page',
  isCentered = false,
  isFullHeight = false,
  className,
}: PageShellProps) {
  const body = (
    <div
      className={cn(
        'bg-background min-w-0 p-6',
        isFullHeight ? 'h-full overflow-hidden' : '',
        isFullHeight || header !== undefined ? '' : 'min-h-full',
        header === undefined ? '' : 'min-h-0 flex-1',
        isCentered ? 'flex flex-col items-center justify-center' : '',
        className,
      )}
    >
      {/*
        A flex column when the page owns the height: the children then divide it
        — one of them takes `flex-1` and scrolls inside itself — which is what
        `isFullHeight` is for. `space-y-4` stays the rhythm of a normal page,
        where blocks simply follow one another.
      */}
      <div
        className={cn(
          /* `min-w-0`: a flex or grid child is `min-width: auto` by default, so
             a wide table inside would stretch this column past the viewport and
             put a scrollbar on the whole page instead of on the table's own
             wrapper. */
          'mx-auto w-full min-w-0',
          isFullHeight ? 'flex h-full min-h-0 flex-col gap-4' : '',
          /* 20px between sections, the step the vendor screens are drawn on. */
          !isFullHeight && header !== undefined ? 'flex flex-col gap-5' : '',
          !isFullHeight && header === undefined ? 'space-y-4' : '',
          WIDTH[width],
        )}
      >
        {children}
      </div>
    </div>
  );

  if (header === undefined) return body;

  return (
    /* `min-w-0` here too: the page is a grid item of the app shell's `<main>`,
       and a grid item is `min-width: auto` by default — a wide table inside
       would push the whole frame past the viewport. */
    <div className="bg-background flex min-h-full min-w-0 flex-col">
      {/*
        `sticky`, not `fixed`: the band belongs to the page, so it stops at the
        page's own edges and needs no width of its own. The app bar above it is
        sticky for the same reason.
      */}
      <div className="border-border bg-card sticky top-0 z-20 shrink-0 border-b px-6 py-3.5">
        <div className={cn('mx-auto w-full min-w-0', WIDTH[width])}>{header}</div>
      </div>
      {body}
    </div>
  );
}
