import config from '@repo/eslint-config/nest';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['test/**', 'dist/**', 'drizzle/**'],
  },
  ...config,
);

