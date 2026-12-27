import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'dist-test', 'dist-sub', 'coverage', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      eqeqeq: 'error',
      'no-console': 'error',
    },
  },
  {
    files: ['tests/e2e/serve.js'],
    languageOptions: { globals: { process: 'readonly', URL: 'readonly' } },
  },
  {
    // The simulation must stay pure: no rendering, no DOM, no clock, no unseeded randomness.
    files: ['src/sim/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['pixi.js', '**/render/**', '**/ui/**', '**/audio/**', '**/game/**'] },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'Date', 'navigator'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }],
    },
  },
);
