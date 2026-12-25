import { BatteryFull, Signal, Wifi } from 'lucide-react';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** The mockup, whose screen is cut out so the page shows through it. */
const FRAME_SRC = '/images/device/iphone-frame.png';

export interface DeviceFrameProps {
  /** Accessible name: the frame is a figure, not an anonymous box. */
  label: string;
  /** Printed on the left of the status bar, where a handset prints the time. */
  statusLabel: string;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * A handset drawn around its children, ported from `rts`.
 *
 * The mockup's screen is transparent, so the frame is laid *over* the content:
 * the bezel, the side buttons and the Dynamic Island all sit on top. The
 * percentages are that image's own geometry (screen cut out at 17,17 → 372,782
 * of 389 × 800), a measurement no design token can describe. Replacing the
 * image means re-measuring them.
 *
 * The screen is a container, because `sm:` and `lg:` answer the viewport: use
 * the `@sm:` family inside it, never a viewport breakpoint.
 *
 * It fills the width it is given up to the image's own size, so a raster is
 * never blown up and a narrow page shrinks the phone instead of stretching it.
 */
export function DeviceFrame({ label, statusLabel, children, className }: DeviceFrameProps) {
  return (
    <figure
      aria-label={label}
      className={cn('aspect-phone max-w-phone relative w-full shrink-0', className)}
    >
      <div className="@container/phone bg-background rounded-phone-screen absolute bottom-[2.125%] left-[4.37%] right-[4.113%] top-[2.125%] flex flex-col overflow-hidden">
        {/* Scenery, so it is hidden: a fake battery level is noise when read aloud. */}
        <div
          aria-hidden="true"
          className="text-foreground text-label flex h-[6.5%] shrink-0 items-center justify-between px-7 font-semibold tabular-nums"
        >
          <span>{statusLabel}</span>
          <span className="flex items-center gap-1">
            <Signal className="size-3.5" />
            <Wifi className="size-3.5" />
            <BatteryFull className="size-4" />
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>

        <div aria-hidden="true" className="flex shrink-0 justify-center pb-2 pt-1">
          <span className="bg-foreground rounded-pill h-1 w-28" />
        </div>
      </div>

      {/* Inert: it must never swallow a tap meant for the control underneath. */}
      <img
        src={FRAME_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 size-full select-none"
      />
    </figure>
  );
}
