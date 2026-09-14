import tseslint from 'typescript-eslint';

import { reactConfig } from './react.js';

/**
 * Cưỡng chế docs/rules/05-mobile-expo.md — kế thừa react.js.
 */
export const reactNative = tseslint.config(
  ...reactConfig,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      // B1: dữ liệu nhạy cảm chỉ vào expo-secure-store
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@react-native-async-storage/async-storage',
              message:
                'AsyncStorage là plaintext. Token phải dùng expo-secure-store qua @/lib/storage. Xem docs/rules/05-mobile-expo.md mục B1.',
            },
            { name: 'axios', message: 'Dùng client trong @/lib/http.' },
          ],
          patterns: [{ group: ['../*', '../../*'], message: 'Dùng path alias (@/...).' }],
        },
      ],
      // D1: không dùng thẻ HTML trong React Native
      'react/forbid-elements': [
        'error',
        {
          forbid: [
            { element: 'div', message: 'Dùng <View> của react-native.' },
            { element: 'span', message: 'Dùng <Text> của react-native.' },
            { element: 'p', message: 'Dùng <Text> của react-native.' },
            { element: 'button', message: 'Dùng <Pressable> của react-native.' },
            { element: 'img', message: 'Dùng <Image> của react-native.' },
          ],
        },
      ],
    },
  },
  {
    // React Native ghi đè rule chung, nên shared phải khai báo lại toàn bộ hạn chế.
    files: ['src/shared/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@react-native-async-storage/async-storage',
              message: 'AsyncStorage là plaintext. Token phải dùng expo-secure-store qua @/lib/storage.',
            },
            { name: 'axios', message: 'Dùng client trong @/lib/http.' },
          ],
          patterns: [
            { group: ['../*', '../../*'], message: 'Dùng path alias (@/...).' },
            {
              group: ['@/features/*', '@/entities/*'],
              message: 'shared/ không được biết tới nghiệp vụ. Xem docs/rules/04-frontend-react.md mục A4.',
            },
          ],
        },
      ],
    },
  },
  {
    // lib/storage là nơi DUY NHẤT được phép chạm AsyncStorage
    files: ['src/lib/storage/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
);

export default reactNative;
