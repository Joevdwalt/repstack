import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import { ignores, patterns, qualityRules } from './scripts/code/policy.mjs';

export default [
  { ignores },
  ...tseslint.configs.recommended.map(config => ({ ...config, files: patterns })),
  {
    files: patterns,
    plugins: { sonarjs },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: qualityRules,
  },
];
