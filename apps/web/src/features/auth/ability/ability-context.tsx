import { createContext, useContext, useMemo, type ReactNode } from 'react';

import {
  defineAbilityFor,
  defineAnonymousAbility,
  type AppAbility,
  type UserContext,
} from '@repo/shared-types';

import { useAuthStore } from '@/entities/session';

const AbilityContext = createContext<AppAbility>(defineAnonymousAbility());

/**
 * CASL ability provider. Recomputes ability when user or sessionContext changes.
 */
export function AbilityProvider({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const sessionContext = useAuthStore((s) => s.sessionContext);

  const ability = useMemo<AppAbility>(() => {
    if (!user) {
      return defineAnonymousAbility();
    }

    const userContext: UserContext = {
      id: user.id,
      role: user.role,
      vendorId: user.vendorId ?? undefined,
      isCustomer: user.role === 'CUSTOMER',
      activeVendorId: sessionContext?.activeVendorId ?? undefined,
      activeVendorRole: sessionContext?.activeVendorRole ?? undefined,
      memberships: sessionContext?.memberships ?? [],
    };

    return defineAbilityFor(userContext);
  }, [user, sessionContext]);

  return <AbilityContext.Provider value={ability}>{children}</AbilityContext.Provider>;
}

/**
 * Hook to access current user's CASL ability.
 */
export function useAbility(): AppAbility {
  return useContext(AbilityContext);
}
