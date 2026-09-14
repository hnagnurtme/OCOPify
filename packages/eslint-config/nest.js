import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';

import { base } from './base.js';

/**
 * Cưỡng chế docs/rules/02-backend-nestjs.md — ranh giới 5 tầng và quy tắc riêng của apps/api.
 */
export const nest = tseslint.config(
  ...base,
  {
    plugins: { boundaries },
    settings: {
      'boundaries/elements': [
        { type: 'config', pattern: 'src/config/**' },
        { type: 'common', pattern: 'src/common/**' },
        { type: 'core', pattern: 'src/core/**' },
        { type: 'integrations', pattern: 'src/integrations/**' },
        { type: 'modules', pattern: 'src/modules/*', capture: ['moduleName'] },
      ],
      'boundaries/include': ['src/**/*.ts'],
    },
    rules: {
      // ---- A1: chiều phụ thuộc chỉ đi một hướng ----
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          message:
            'Vi phạm ranh giới tầng: ${file.type} không được import từ ${dependency.type}. Xem docs/rules/02-backend-nestjs.md mục A1.',
          rules: [
            { from: 'config', allow: [] },
            { from: 'common', allow: ['config'] },
            { from: 'core', allow: ['config', 'common'] },
            { from: 'integrations', allow: ['config', 'common', 'core'] },
            { from: 'modules', allow: ['config', 'common', 'core', 'integrations', 'modules'] },
          ],
        },
      ],
      // ---- A3 / F2: module khác chỉ vào được qua index.ts ----
      'boundaries/entry-point': [
        'error',
        {
          default: 'disallow',
          message:
            'Chỉ được import module khác qua index.ts công khai. Xem docs/rules/02-backend-nestjs.md mục A3.',
          rules: [
            // Chỉ tầng modules bị giới hạn vào index.ts; các tầng hạ tầng import tự do.
            { target: ['config', 'common', 'core', 'integrations'], allow: '**' },
            { target: ['modules'], allow: 'index.ts' },
          ],
        },
      ],
    },
  },
  {
    // ---- A2: cấm gọi HTTP ra ngoài từ tầng modules ----
    files: ['src/modules/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: 'Gọi hệ thống ngoài phải qua adapter trong src/integrations/.' },
            { name: 'node-fetch', message: 'Gọi hệ thống ngoài phải qua adapter trong src/integrations/.' },
            { name: 'stripe', message: 'Dùng adapter trong src/integrations/.' },
            { name: 'ioredis', message: 'Dùng RedisService từ src/core/.' },
          ],
          patterns: [
            { group: ['@aws-sdk/*', 'openai', '@anthropic-ai/*'], message: 'SDK bên thứ ba chỉ được dùng trong src/integrations/.' },
            { group: ['../*', '../../*'], message: 'Dùng path alias (@/...).' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Gọi hệ thống ngoài phải qua adapter trong src/integrations/.' },
      ],
      // ---- D1: cấm truy vấn DB ngoài TransactionManager ----
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='db']",
          message:
            'Không gọi thẳng `db` trong modules — dùng TransactionManager để có RLS context. Xem docs/rules/02-backend-nestjs.md mục D1.',
        },
        {
          // 07-security.md C2: cấm nối chuỗi vào SQL
          selector: "CallExpression[callee.property.name='execute'] > TemplateLiteral[expressions.length>0]",
          message:
            'Cấm nội suy vào SQL. Dùng tagged template `sql` của Drizzle để tham số hóa. Xem docs/rules/07-security.md mục C2.',
        },
      ],
    },
  },
  {
    // ---- B1: controller mỏng ----
    files: ['src/**/*.controller.ts'],
    rules: {
      'max-lines-per-function': ['error', { max: 15, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Decorator của Nest cần metadata; nới một số rule cho file module/entity
    files: ['src/**/*.module.ts', 'src/**/schema/**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-extraneous-class': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
);

export default nest;
