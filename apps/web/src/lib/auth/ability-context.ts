import { createContext, useContext } from 'react';

import { defineAnonymousAbility, type AppAbility } from '@repo/shared-types';

/**
 * The CASL ability of whoever is signed in.
 *
 * It lives in `lib/auth`, not in a feature, because `shared/ui` has to be able
 * to ask: `CanAction` is a primitive, and ESLint forbids `src/shared/**` from
 * importing `@/features/*` (rule 04 §A4). The provider that fills this context
 * reads the store and therefore lives in `entities/session`; this half knows
 * nothing about where the user came from.
 *
 * The default is the anonymous ability rather than `null`, so a component
 * rendered outside the provider is merely unprivileged instead of crashing.
 */
export const AbilityContext = createContext<AppAbility>(defineAnonymousAbility());

export function useAbility(): AppAbility {
  return useContext(AbilityContext);
}
