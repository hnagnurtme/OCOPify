import type { ConfigContext, ExpoConfig } from 'expo/config';

export default function defineConfig({ config }: ConfigContext): ExpoConfig {
  const isProduction = process.env.EAS_BUILD_PROFILE === 'production';
  const isLocalHttpEnabled =
    !isProduction && (process.env.EXPO_PUBLIC_API_URL?.startsWith('http://') ?? true);

  return {
    ...config,
    name: config.name ?? 'mobile',
    slug: config.slug ?? 'mobile',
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
      ...(config.plugins ?? []),
      'expo-web-browser',
      ['expo-build-properties', { android: { usesCleartextTraffic: isLocalHttpEnabled } }],
    ],
  };
}
