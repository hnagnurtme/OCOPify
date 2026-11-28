import type { ConfigContext, ExpoConfig } from 'expo/config';

// This file runs in Node, but the mobile package has no @types/node; type only what it reads.
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const APP_SCHEME = 'ocopify';

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = process.env['EXPO_PUBLIC_APP_ENV'] ?? 'development';
  const isProduction = env === 'production' || process.env['EAS_BUILD_PROFILE'] === 'production';
  const isLocalHttpEnabled =
    !isProduction && (process.env['EXPO_PUBLIC_API_URL']?.startsWith('http://') ?? true);

  return {
    ...config,
    name: 'OCOPify',
    slug: 'ocopify',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    scheme: APP_SCHEME,
    web: { ...config.web, bundler: 'metro' },
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: false,
          NSAllowsLocalNetworking: isLocalHttpEnabled,
        },
        ...(isLocalHttpEnabled
          ? {
              NSLocalNetworkUsageDescription:
                'Kết nối máy chủ OCOPify trên mạng nội bộ để phát triển ứng dụng.',
            }
          : {}),
      },
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-web-browser',
      ['expo-build-properties', { android: { usesCleartextTraffic: isLocalHttpEnabled } }],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      appEnv: env,
    },
  };
};
