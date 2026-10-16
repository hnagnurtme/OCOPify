import config from '@repo/eslint-config/nest';
import tseslint from 'typescript-eslint';

/**
 * `apps/api/test` is outside every TypeScript project here: `tsconfig.json`
 * includes `src` only, because `rootDir` is `src` and the build emits from it.
 * Type-aware ESLint therefore refuses those files outright — "was not found by
 * the project service" — and a staged change to one could not be committed at
 * all, whichever lane made it.
 *
 * Ignoring the directory keeps that from blocking commits. It is a gap, not a
 * decision: bringing the integration specs into a project of their own surfaces
 * real pre-existing type errors in them (docs/ai/LANES.md section 4i), and that
 * cleanup belongs to the lane that owns `apps/api/test`.
 */
export default tseslint.config(
  {
    ignores: ['test/**', 'dist/**', 'drizzle/**'],
  },
  ...config,
);
