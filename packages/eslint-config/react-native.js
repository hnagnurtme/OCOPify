import tseslint from 'typescript-eslint';

import { reactConfig } from './react.js';

/**
 * Enforces docs/rules/05-mobile-expo.md — extends react.js.
 */
export const reactNative = tseslint.config(
  ...reactConfig,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      // B1: sensitive data goes only into expo-secure-store
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@react-native-async-storage/async-storage',
              message:
                'AsyncStorage is plaintext. Tokens must use expo-secure-store via @/lib/storage. See docs/rules/05-mobile-expo.md section B1.',
            },
            { name: 'axios', message: 'Use the client in @/lib/http.' },
          ],
          patterns: [{ group: ['../*', '../../*'], message: 'Use a path alias (@/...).' }],
        },
      ],
      // D1: no HTML elements in React Native
      'react/forbid-elements': [
        'error',
        {
          forbid: [
            { element: 'div', message: 'Use <View> from react-native.' },
            { element: 'span', message: 'Use <Text> from react-native.' },
            { element: 'p', message: 'Use <Text> from react-native.' },
            { element: 'button', message: 'Use <Pressable> from react-native.' },
            { element: 'img', message: 'Use <Image> from react-native.' },
          ],
        },
      ],
    },
  },
  {
    // React Native overrides the shared rules, so shared/ must restate every restriction.
    files: ['src/shared/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@react-native-async-storage/async-storage',
              message: 'AsyncStorage is plaintext. Tokens must use expo-secure-store via @/lib/storage.',
            },
            { name: 'axios', message: 'Use the client in @/lib/http.' },
          ],
          patterns: [
            { group: ['../*', '../../*'], message: 'Use a path alias (@/...).' },
            {
              group: ['@/features/*', '@/entities/*'],
              message: 'shared/ must not know about the domain. See docs/rules/04-frontend-react.md section A4.',
            },
          ],
        },
      ],
    },
  },
  {
    // lib/storage is the ONLY place allowed to touch AsyncStorage
    files: ['src/lib/storage/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
);

export default reactNative;
