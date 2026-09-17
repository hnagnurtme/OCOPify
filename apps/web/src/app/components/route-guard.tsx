import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import { useAuthStore, type PublicUser } from '@/entities/session';

interface RouteGuardProps {
  allowedRoles?: PublicUser['role'][];
  children: ReactNode;
}

export function RouteGuard({ allowedRoles, children }: RouteGuardProps): React.ReactNode {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
