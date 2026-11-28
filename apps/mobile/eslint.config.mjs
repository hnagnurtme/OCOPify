import config from '@repo/eslint-config/react-native';

export default [
  ...config,
  {
    // Expo Router turns a dynamic segment's file name into its param key, so
    // `[vendorId].tsx` must stay camelCase to keep `useLocalSearchParams().vendorId`.
    files: ['src/app/**/\\[*\\].tsx'],
    rules: { 'unicorn/filename-case': 'off' },
  },
];
