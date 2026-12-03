import { ESLint } from 'eslint';
import { mkdir, writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { measurementRule } from './measure.mjs';
import { patterns, thresholds } from './policy.mjs';
import { consoleReport, summarize } from './report.mjs';

export async function analyse(targets = patterns) {
  const measured = new Map();
  const files = [];
  const violations = [];
  const errors = [];
  try {
    const lint = new ESLint();
    const results = await lint.lintFiles(targets);
    const measure = new ESLint({ overrideConfig: [{
      files: patterns, plugins: { measurement: { rules: { functions: measurementRule(measured) } } },
      rules: { ...Object.fromEntries(Object.keys(thresholds).map(id => [id, 'off'])), 'measurement/functions': 'error' },
    }] });
    for (const result of results) {
      const path = relative(process.cwd(), result.filePath).split('\\').join('/');
      try {
        await measure.lintFiles([result.filePath]);
      } catch (error) { errors.push(`${path}: ${error.message}`); }
      const metrics = measured.get(result.filePath);
      if (!metrics) errors.push(`${path}: File could not be measured`);
      const data = metrics ?? { lines: null, functions: [], observations: [] };
      files.push({ path, lines: data.lines, functions: data.functions });
      for (const message of result.messages) {
        const fn = data.functions.filter(fn => fn.line <= message.line && fn.endLine >= message.line && (fn.line !== message.line || fn.column <= message.column) && (fn.endLine !== message.line || fn.endColumn >= message.column))
          .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
        const observation = data.observations.find(item => item.ruleId === message.ruleId && item.line === message.line && item.column === message.column);
        const fileRule = message.ruleId === 'max-lines';
        const threshold = thresholds[message.ruleId] ?? null;
        violations.push({ file: path, functionName: fileRule ? null : observation?.functionName ?? fn?.name ?? null,
          line: message.line ?? 1, column: message.column ?? 1, ruleId: message.ruleId,
          severity: message.severity, message: message.message,
          measured: threshold === null ? null : observation?.measured ?? (fileRule ? data.lines : fn?.metrics[message.ruleId] ?? null),
          threshold,
        });
      }
      for (const message of result.messages.filter(message => message.fatal)) errors.push(`${path}:${message.line}: ${message.message}`);
    }
  } catch (error) { errors.push(error.message); }
  return summarize(files, violations, errors);
}
export async function main() {
  const report = await analyse();
  console.log(consoleReport(report));
  try {
    await mkdir('reports', { recursive: true });
    await writeFile('reports/quality.json', JSON.stringify(report, null, 2) + '\n');
    console.log('JSON report: reports/quality.json');
  } catch (error) { console.error(`Could not write quality report: ${error.message}`); return 1; }
  return report.passed ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
