import { z } from 'zod';

const envSchema = z.object({
  VITE_API_URL: z.string().url().default('http://localhost:3000'),
  VITE_APP_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  VITE_DEMO_NOTICE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  VITE_GOONG_MAPTILES_KEY: z.string().optional(),
  VITE_GOONG_API_KEY: z.string().optional(),
});

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function parseEnv(): z.infer<typeof envSchema> {
  const result = envSchema.safeParse({
    VITE_API_URL: stringOrUndefined(import.meta.env['VITE_API_URL']),
    VITE_APP_ENV:
      stringOrUndefined(import.meta.env['VITE_APP_ENV']) ?? stringOrUndefined(import.meta.env.MODE),
    VITE_DEMO_NOTICE: stringOrUndefined(import.meta.env['VITE_DEMO_NOTICE']),
    VITE_GOONG_MAPTILES_KEY: stringOrUndefined(import.meta.env['VITE_GOONG_MAPTILES_KEY']),
    VITE_GOONG_API_KEY: stringOrUndefined(import.meta.env['VITE_GOONG_API_KEY']),
  });

  if (!result.success) {
    // eslint-disable-next-line no-console
    console.error('Invalid environment variables:', result.error.flatten().fieldErrors);
    throw new Error('Invalid environment variables');
  }

  return result.data;
}

export const env = parseEnv();
