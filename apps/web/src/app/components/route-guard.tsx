import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { useAuthStore, type PublicUser } from '@/entities/session';
import { PageLoader } from '@/shared/ui';

interface RouteGuardProps {
  allowedRoles?: PublicUser['role'][];
  children: ReactNode;
}

export function RouteGuard({ allowedRoles, children }: RouteGuardProps): React.ReactNode {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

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

  return children;
}
