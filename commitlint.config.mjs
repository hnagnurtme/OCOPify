/**
 * Cưỡng chế quy tắc tại docs/rules/09-git-va-ci.md phần B.
 * Chạy trong git hook `commit-msg` và kiểm tra lại trong CI.
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'chore', 'refactor', 'docs', 'test', 'perf', 'build', 'ci', 'revert'],
    ],
    // B2: thể mệnh lệnh, không viết hoa, không dấu chấm cuối
    'subject-case': [2, 'never', ['sentence-case', 'start-case', 'pascal-case', 'upper-case']],
    'subject-full-stop': [2, 'never', '.'],
    'subject-empty': [2, 'never'],
    'header-max-length': [2, 'always', 100],
    'body-max-line-length': [2, 'always', 100],
  },
};
