import { thresholds } from './policy.mjs';

export const classes = ['Simple', 'Moderate', 'Complex', 'Very complex', 'High risk', 'Extreme'];
export function classification(value) {
  return classes[[5, 10, 15, 20, 50, Infinity].findIndex(max => value <= max)];
}
export function statistics(values) {
  const sorted = values.toSorted((a, b) => a - b);
  if (!sorted.length) return { average: 0, median: 0, p95: 0, maximum: 0 };
  const middle = Math.floor(sorted.length / 2);
  return {
    average: sorted.reduce((a, b) => a + b, 0) / sorted.length,
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1], maximum: sorted.at(-1),
  };
}
export function summarize(files, violations, errors = []) {
  const functions = files.flatMap(file => file.functions.map(fn => ({ ...fn, file: file.path, classification: classification(fn.metrics.complexity) })));
  const exceeding = functions.filter(fn => Object.entries(fn.metrics).some(([rule, value]) => value > thresholds[rule]));
  return {
    schemaVersion: 1, complete: errors.length === 0, passed: errors.length === 0 && violations.length === 0,
    thresholds, files, functions, violations, errors,
    summary: {
      totalFiles: files.length, totalFunctions: functions.length,
      cyclomatic: statistics(functions.map(fn => fn.metrics.complexity)),
      averageCognitive: statistics(functions.map(fn => fn.metrics['sonarjs/cognitive-complexity'])).average,
      exceedingFunctions: exceeding.length, exceedingPercent: functions.length ? exceeding.length / functions.length * 100 : 0,
      distribution: Object.fromEntries(classes.map(name => [name, functions.filter(fn => fn.classification === name).length])),
      mostComplex: functions.toSorted((a, b) => b.metrics.complexity - a.metrics.complexity || a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column).slice(0, 10),
    },
  };
}
export function consoleReport(report) {
  const s = report.summary;
  const number = value => value.toFixed(2);
  const lines = [
    '\nCODE QUALITY', `Analysis: ${report.complete ? 'complete' : 'INCOMPLETE'} | Gate: ${report.passed ? 'PASS' : 'FAIL'}`,
    `Files analysed: ${s.totalFiles} | Functions analysed: ${s.totalFunctions}`,
    `Cyclomatic complexity: average ${number(s.cyclomatic.average)}, median ${number(s.cyclomatic.median)}, p95 ${s.cyclomatic.p95}, maximum ${s.cyclomatic.maximum}`,
    `Average cognitive complexity: ${number(s.averageCognitive)}`,
    `Functions exceeding thresholds: ${s.exceedingFunctions} (${number(s.exceedingPercent)}%)`,
    ...Object.entries(s.distribution).map(([name, count]) => `  ${name}: ${count}`),
    'Ten most complex functions:',
    ...s.mostComplex.map(fn => `  ${fn.file}:${fn.line}:${fn.column} ${fn.name}: cyclomatic ${fn.metrics.complexity}, cognitive ${fn.metrics['sonarjs/cognitive-complexity']}`),
    `Quality violations: ${report.violations.length}`,
    ...report.violations.map(v => `  ${v.file}:${v.line}:${v.column} ${v.functionName ?? '<file>'} ${v.ruleId}: ${v.message}${v.measured === null ? '' : ` (measured ${v.measured}, maximum ${v.threshold})`}`),
    ...report.errors.map(error => `  Analysis error: ${error}`),
  ];
  return lines.join('\n');
}
