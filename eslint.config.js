import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';
import svelteConfig from './apps/web/svelte.config.js';

export default ts.config(
  {
    ignores: [
      '**/dist/',
      '**/node_modules/',
      '**/.svelte-check/',
      '.claude/',
      '.playwright-mcp/',
      'test-results/',
      'playwright-report/',
      '**/coverage/',
      'apps/web/src/paraglide/',
    ],
  },
  js.configs.recommended,
  ...ts.configs.strict,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // with noUncheckedIndexedAccess, `xs[i]!` is the deliberate way to say "this index exists"
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['apps/web/**/*.{ts,svelte}'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: { parserOptions: { parser: ts.parser, extraFileExtensions: ['.svelte'], svelteConfig } },
  },
  {
    // type-aware rules that catch real bugs; the stylistic and `any`-tracking ones cost more than they find here
    files: ['**/*.ts', '**/*.svelte'],
    ignores: ['*.config.ts', 'apps/*/*.config.ts', 'packages/*/*.config.ts', 'e2e/**'],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      // no-unnecessary-type-assertion is left out: ESLint checks with TS 6, the packages with TS 7, and they infer differently
      '@typescript-eslint/no-base-to-string': 'error',
      '@typescript-eslint/no-misused-spread': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
    },
  },
  {
    // test helpers stay out of what ships; tests (also co-located ones) may use them
    files: ['apps/*/src/**/*.{ts,svelte}', 'packages/*/src/**/*.ts', 'tools/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/test/**', '@skat/engine/testing', '**/e2e/**'],
              message: 'Test code is for tests only; production code must not import it.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
