export const patterns = ['**/*.{ts,tsx}'];
export const ignores = ['**/node_modules/**', 'dist/**', '.wrangler/**', 'coverage/**', 'reports/**', '**/*.generated.{ts,tsx}', '**/generated/**'];
export const thresholds = {
  complexity: 10,
  'sonarjs/cognitive-complexity': 15,
  'max-lines-per-function': 50,
  'max-lines': 300,
  'max-depth': 3,
  'max-params': 4,
  'max-nested-callbacks': 3,
  'max-statements': 20,
};
export function options(rule, maximum) {
  if (rule === 'max-lines' || rule === 'max-lines-per-function') {
    return [{ max: maximum, skipBlankLines: true, skipComments: true, ...(rule === 'max-lines-per-function' ? { IIFEs: true } : {}) }];
  }
  return [maximum];
}
export const qualityRules = Object.fromEntries(Object.entries(thresholds).map(([rule, max]) => [rule, ['error', ...options(rule, max)]]));
