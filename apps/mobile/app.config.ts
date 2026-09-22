import type { ConfigContext, ExpoConfig } from 'expo/config';

const APP_SCHEME = 'ocopify';

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = process.env['EXPO_PUBLIC_APP_ENV'] ?? 'development';

  return {
    ...config,
    name: 'OCOPify',
    slug: 'ocopify',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    scheme: APP_SCHEME,
    web: { bundler: 'metro' },
    plugins: ['expo-router'],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      appEnv: env,
    },
  };
};
