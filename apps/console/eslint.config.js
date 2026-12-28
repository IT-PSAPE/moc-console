import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-restricted-imports': ['error', { paths: [{ name: '@phosphor-icons/react', message: 'Import icons from @moc/ui/icons so single-stroke glyphs use the regular weight.' }] }],
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // The size limits in AGENTS.md: a component or a hook stops at 400 lines.
    files: ['**/*.tsx', '**/use-*.ts'],
    rules: { 'max-lines': ['error', 400] },
  },
  {
    files: ['**/icons.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
])
