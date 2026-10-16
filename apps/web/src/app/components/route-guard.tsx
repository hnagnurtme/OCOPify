import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import type { AppAbility } from '@repo/shared-types';

import { guardFor } from '@/app/navigation/nav';
import { useAuthStore, type PublicUser } from '@/entities/session';
import { useAbility } from '@/lib/auth';
import { PageLoader } from '@/shared/ui';

interface RouteGuardProps {
  /**
   * Kept for the storefront routes that predate the registry. New routes do
   * not use it: a role list and an ability answer the same question in two
   * voices, and the ability is the one the API enforces.
   */
  allowedRoles?: PublicUser['role'][];
  /**
   * Overrides the registry for this route. Left out, the requirement comes
   * from `app/navigation/nav.ts`, so the menu and the guard cannot disagree.
   */
  checkAbility?: (ability: AppAbility) => boolean;
  children: ReactNode;
}

export function RouteGuard({
  allowedRoles,
  checkAbility,
  children,
}: RouteGuardProps): React.ReactNode {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const hasActiveVendor = useAuthStore((s) => s.sessionContext?.activeVendorId != null);
  const location = useLocation();
  const ability = useAbility();

  // Wait for session initialization
  if (status === 'initializing') {
    return <PageLoader />;
  }

  // Redirect to login if not authenticated
  if (status === 'anonymous' || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check role-based access
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  /*
   * An explicit predicate wins; otherwise the registry answers. A path with no
   * entry has no stated requirement, and being signed in is then enough —
   * inventing one would lock out a page by omission.
   */
  const check = checkAbility
    ? (candidate: AppAbility) => checkAbility(candidate)
    : guardFor(location.pathname);
  if (check !== undefined && !check(ability, { hasActiveVendor })) {
    return <Navigate to="/" replace />;
  }

  return children;
}
