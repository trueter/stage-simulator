// The linter's rules: Cloudflare's preset, without what doesn't fit this repo.
// What each rule says: https://oxc.rs/docs/guide/usage/linter/rules.html
import cloudflare from '@cloudflare/oxlint-config'
import { defineConfig } from 'oxlint'

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, '**/dist'],
  options: { typeCheck: false }, // `pnpm typecheck` does that
  jsPlugins: ['@stylistic/eslint-plugin'],
  rules: {
    // No semicolon at the end of a line. Between two statements on one line it stays, and so it does where a line would read on without it
    '@stylistic/semi': ['error', 'never'],

    // Another way to write the same thing. The code here is short on purpose
    curly: 'off',
    'typescript/array-type': 'off',
    'unicorn/numeric-separators-style': 'off',
    'unicorn/consistent-function-scoping': 'off',
    'unicorn/prefer-string-replace-all': 'off',
    'unicorn/prefer-string-raw': 'off',
    'unicorn/prefer-single-call': 'off',
    'unicorn/prefer-number-properties': 'off',
    'unicorn/prefer-at': 'off',
    'unicorn/catch-error-name': 'off',
    'import/no-namespace': 'off', // `import * as T from 'three'`
    'import/consistent-type-specifier-style': 'off',
    'no-promise-executor-return': 'off', // `new Promise(r => setTimeout(r, 30))`
    'quality/no-array-filter-map': 'off',
    'quality/no-conditional-empty-object-spread': 'off',
    '@nkzw/no-instanceof': 'off',

    // Fine in one form that is used here
    'no-empty': ['error', { allowEmptyCatch: true }], // the browser may keep nothing between visits
    'no-unused-expressions': ['error', { allowTernary: true }],
    'no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_' }], // `const { auto, ...rest } = all` leaves one out

    // To do: these find real gaps in the types, but in too many places to mend at once.
    // Mend one rule, then take its line out
    'typescript/no-unsafe-member-access': 'off',
    'typescript/no-unsafe-argument': 'off',
    'typescript/no-unsafe-assignment': 'off',
    'typescript/no-unsafe-call': 'off',
    'typescript/no-unsafe-return': 'off',
    'typescript/no-unsafe-type-assertion': 'off',
    'typescript/no-non-null-assertion': 'off',
    'typescript/no-explicit-any': 'off',
    'typescript/unbound-method': 'off',
    'quality/no-unsafe-dictionary-type': 'off',
    'quality/no-unknown-returns': 'off',
    'quality/no-chained-type-assertions': 'off',
  },
  overrides: [{
    files: ['**/*.test.ts'],
    rules: {
      'typescript/no-floating-promises': 'off', // Node's `test()` returns a promise that nobody has to await
      'typescript/no-misused-promises': 'off',
    },
  }],
})
