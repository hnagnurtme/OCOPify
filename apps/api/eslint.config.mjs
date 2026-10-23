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
  {
    files: ['src/**/__tests__/**/*.ts', 'src/**/*.spec.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/prefer-nullish-coalescing': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      'boundaries/entry-point': 'off',
      'no-restricted-syntax': 'off',
    },
  },
);
