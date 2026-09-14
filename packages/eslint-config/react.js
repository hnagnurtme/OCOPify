import boundaries from 'eslint-plugin-boundaries';
import a11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

import { base } from './base.js';

/**
 * Cưỡng chế docs/rules/04-frontend-react.md.
 */
export const reactConfig = tseslint.config(
  ...base,
  {
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': a11y, boundaries },
    settings: {
      react: { version: 'detect' },
      'boundaries/elements': [
        { type: 'config', pattern: 'src/config/**' },
        { type: 'lib', pattern: 'src/lib/**' },
        { type: 'shared', pattern: 'src/shared/**' },
        { type: 'entities', pattern: 'src/entities/*', capture: ['name'] },
        { type: 'features', pattern: 'src/features/*', capture: ['name'] },
        { type: 'app', pattern: 'src/app/**' },
      ],
      'boundaries/include': ['src/**/*.ts', 'src/**/*.tsx'],
    },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...a11y.configs.recommended.rules,

      // ---- A1: chiều phụ thuộc ----
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          message:
            'Vi phạm ranh giới: ${file.type} không được import từ ${dependency.type}. Xem docs/rules/04-frontend-react.md mục A1.',
          rules: [
            { from: 'config', allow: [] },
            { from: 'lib', allow: ['config'] },
            { from: 'shared', allow: ['config', 'lib'] },
            { from: 'entities', allow: ['config', 'lib', 'shared'] },
            { from: 'features', allow: ['config', 'lib', 'shared', 'entities', 'features'] },
            { from: 'app', allow: ['config', 'lib', 'shared', 'entities', 'features'] },
          ],
        },
      ],
      // ---- A2: feature chỉ vào được qua index.ts ----
      'boundaries/entry-point': [
        'error',
        {
          default: 'disallow',
          message:
            'Chỉ import feature khác qua index.ts công khai. Xem docs/rules/04-frontend-react.md mục A2.',
          rules: [
            { target: ['features', 'entities'], allow: 'index.ts' },
            { target: ['shared', 'lib', 'config'], allow: '**' },
          ],
        },
      ],

      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react/no-array-index-key': 'error',                                  // B5
      'react/jsx-no-useless-fragment': 'warn',
      'react-hooks/exhaustive-deps': 'error',                               // C3 của rules 00
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }], // B2
    },
  },
  {
    // ---- D1: mọi lời gọi API đi qua lib/http ----
    files: ['src/features/**', 'src/entities/**', 'src/shared/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Dùng client trong @/lib/http để có auth header và refresh token.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'axios', message: 'Dùng client trong @/lib/http.' }],
          patterns: [{ group: ['../*', '../../*'], message: 'Dùng path alias (@/...).' }],
        },
      ],
    },
  },
  {
    // ---- A4: shared/ui phải sạch nghiệp vụ ----
    files: ['src/shared/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'axios', message: 'Dùng client trong @/lib/http.' }],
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
    // shadcn primitive là code sinh từ CLI, không áp rule kích thước
    files: ['src/shared/ui/**'],
    rules: { 'max-lines': 'off', '@typescript-eslint/explicit-module-boundary-types': 'off' },
  },
);

export default reactConfig;
