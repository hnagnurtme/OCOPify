import { useMemo, type ReactNode } from 'react';

import { defineAbilityFor, defineAnonymousAbility, type AppAbility } from '@repo/shared-types';

import { AbilityContext } from '@/lib/auth';

import { selectUserContext, useAuthStore } from './store';

/**
 * Recomputes the ability whenever the user or their membership context changes.
 *
 * It reads the store, so it belongs to `entities/session` — `lib/auth`, which
 * owns the context itself, may not import `entities` (rule 04 §A1). Splitting
 * the two is what lets `shared/ui/can-action.tsx` exist at all.
 */
export function AbilityProvider({ children }: { children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const sessionContext = useAuthStore((state) => state.sessionContext);

  const ability = useMemo<AppAbility>(() => {
    if (!user) return defineAnonymousAbility();

    // One mapper, used here and by the tests, so the shape CASL receives is
    // never assembled twice.
    const context = selectUserContext({ user, sessionContext });
    return context === null ? defineAnonymousAbility() : defineAbilityFor(context);
  }, [user, sessionContext]);

  return <AbilityContext.Provider value={ability}>{children}</AbilityContext.Provider>;
}
