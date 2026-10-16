import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { navRowClass } from './nav-row';

export interface NavGroupProps {
  label: string;
  icon: ReactNode;
  /** True while the group's items are shown. */
  isOpen: boolean;
  onToggle: () => void;
  /** True while a descendant is the current page, so a closed group still reads as current. */
  hasActiveChild?: boolean;
  /** Rail mode: the icon alone, and toggling is what reopens the sidebar. */
  isIconOnly?: boolean;
  children: ReactNode;
}

/**
 * A sidebar section that opens to reveal its items.
 *
 * The open state is owned by the sidebar, not here: it has to survive a reload
 * and has to open itself when the URL points inside the group, and neither is
 * knowable from within one group.
 */
export function NavGroup({
  label,
  icon,
  isOpen,
  onToggle,
  hasActiveChild = false,
  isIconOnly = false,
  children,
}: NavGroupProps) {
  const panelId = useId();

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={isIconOnly ? label : undefined}
        title={isIconOnly ? label : undefined}
        className={navRowClass({ isParentOfActive: hasActiveChild, isIconOnly })}
      >
        <span className="shrink-0">{icon}</span>
        {isIconOnly ? null : (
          <>
            <span className="flex-1 truncate text-left">{label}</span>
            {/*
              The dot is what a closed group has instead of its highlighted
              child: it says the current page is in here, and it is dropped once
              the group is open and that child is visible on its own.
            */}
            {hasActiveChild && !isOpen ? (
              <span aria-hidden="true" className="bg-primary rounded-pill size-1.5 shrink-0" />
            ) : null}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'text-muted-foreground size-4 shrink-0 transition-transform',
                isOpen ? '' : '-rotate-90',
              )}
            />
          </>
        )}
      </button>

      {/*
        The guide line is the depth cue, so the children can keep the same
        colour as their header instead of being greyed out to look nested.

        Kept in the tree while closed would let a collapsed group's links take
        Tab focus, so it is removed instead of hidden.
      */}
      {isOpen && !isIconOnly ? (
        <ul id={panelId} className="border-border ml-5 mt-0.5 space-y-0.5 border-l pl-2">
          {children}
        </ul>
      ) : null}
    </div>
  );
}
