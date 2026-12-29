import Constants from 'expo-constants';
import { z } from 'zod';

import { resolveApiUrl } from './resolution';

const envSchema = z.object({
  EXPO_PUBLIC_API_URL: z.string().url().default('http://localhost:3000'),
  EXPO_PUBLIC_APP_ENV: z
    .enum(['development', 'preview', 'production', 'test'])
    .default('development'),
  EXPO_PUBLIC_DEMO_NOTICE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function parseEnv(): z.infer<typeof envSchema> {
  const result = envSchema.safeParse({
    EXPO_PUBLIC_API_URL: stringOrUndefined(process.env.EXPO_PUBLIC_API_URL),
    EXPO_PUBLIC_APP_ENV: stringOrUndefined(process.env.EXPO_PUBLIC_APP_ENV),
    EXPO_PUBLIC_DEMO_NOTICE: stringOrUndefined(process.env.EXPO_PUBLIC_DEMO_NOTICE),
  });

  if (!result.success) {
    throw new Error(
      `Invalid environment variables: ${JSON.stringify(result.error.flatten().fieldErrors)}`,
    );
  }

  const parsed = result.data;
  return {
    ...parsed,
    EXPO_PUBLIC_API_URL: resolveApiUrl(
      parsed.EXPO_PUBLIC_API_URL,
      parsed.EXPO_PUBLIC_APP_ENV,
      Constants.expoConfig?.hostUri,
    ),
  };
}

export const env = parseEnv();
