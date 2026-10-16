import { type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

import { navRowClass } from './nav-row';

export interface NavItemProps {
  to: string;
  label: string;
  icon?: ReactNode;
  /** True while the item is the page being shown; drives `aria-current`. */
  isActive: boolean;
  /** A row inside a section, rendered one step down the scale. */
  isNested?: boolean;
  /** Rail mode shows the icon alone, with the label as the accessible name. */
  isIconOnly?: boolean;
  onNavigate?: (() => void) | undefined;
}

/**
 * One navigable row in the sidebar.
 *
 * Active state is a prop rather than `NavLink`'s own `isActive`: the sidebar
 * already resolves it from the URL to decide which group to expand, and two
 * answers to "is this the current page" is one too many.
 */
export function NavItem({
  to,
  label,
  icon,
  isActive,
  isNested = false,
  isIconOnly = false,
  onNavigate,
}: NavItemProps) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      aria-current={isActive ? 'page' : undefined}
      aria-label={isIconOnly ? label : undefined}
      title={isIconOnly ? label : undefined}
      className={navRowClass({ isActive, isNested, isIconOnly })}
    >
      {icon ? <span className="shrink-0">{icon}</span> : null}
      {isIconOnly ? null : <span className="truncate">{label}</span>}
    </NavLink>
  );
}
