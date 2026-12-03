import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';
import { measurementRule } from './measure.mjs';
import { patterns, thresholds } from './policy.mjs';
import { classification, consoleReport, statistics, summarize } from './report.mjs';
import { analyse } from './quality.mjs';

async function fixture(code) {
  const measured = new Map();
  const lint = new ESLint();
  const [result] = await lint.lintText(code, { filePath: 'src/quality-fixture.ts' });
  const engine = new ESLint({ overrideConfig: [{ files: patterns,
    plugins: { measurement: { rules: { functions: measurementRule(measured) } } },
    rules: { ...Object.fromEntries(Object.keys(thresholds).map(id => [id, 'off'])), 'measurement/functions': 'error' },
  }] });
  const [analysis] = await engine.lintText(code, { filePath: 'src/quality-fixture.ts' });
  assert.equal(analysis.fatalErrorCount, 0);
  return { ...measured.values().next().value, messages: result.messages };
}

test('measures simple, nested, anonymous and same-line functions independently', async () => {
  const result = await fixture('export function outer() { return [1].map(x => x ? 1 : 2); } export function plain() { return 0; }');
  assert.equal(result.functions.length, 3);
  const [outer, callback, plain] = result.functions;
  assert.equal(outer.metrics.complexity, 1);
  assert.equal(callback.metrics.complexity, 2);
  assert.equal(callback.metrics['sonarjs/cognitive-complexity'], 1);
  assert.match(callback.name, /^<anonymous@/);
  assert.equal(plain.metrics['sonarjs/cognitive-complexity'], 0);
});

test('complexity measurements match optional chains, defaults, loops and branches', async () => {
  const result = await fixture('export function paths(input = { value: 1 }) { if (input?.value) return 1; return 0; }');
  assert.equal(result.functions[0].metrics.complexity, 4);
});

test('blank and comment-only lines are excluded, including multiline comments', async () => {
  const result = await fixture('export function small() {\n// comment\n\n/* long\ncomment */\nreturn 1;\n}\n');
  assert.equal(result.lines, 3);
  assert.equal(result.functions[0].metrics['max-lines-per-function'], 3);
});

test('immediately invoked functions, constructors and methods are measured', async () => {
  const result = await fixture('export const value = (() => 1)(); export class Box { constructor() {} get() { return 1; } }');
  assert.equal(result.functions.length, 3);
  assert.ok(result.functions.every(fn => fn.metrics['max-lines-per-function'] > 0));
  assert.ok(result.functions.some(fn => fn.name === 'constructor'));
});

test('all eight numeric gates agree with measured values at and above their limits', async () => {
  const cases = [
    ['complexity', n => `export function f(x: number) { ${'if(x) x++;'.repeat(n - 1)} return x; }`],
    ['sonarjs/cognitive-complexity', n => `export function f(x: number) { ${'if(x) x++;'.repeat(n)} return x; }`],
    ['max-lines-per-function', n => `export function f() {\n${'console.log(1);\n'.repeat(n - 2)}}`],
    ['max-lines', n => `${'console.log(1);\n'.repeat(n)}`],
    ['max-depth', n => `export function f(x: boolean) { ${'if(x){'.repeat(n)} console.log(x); ${'}'.repeat(n)} }`],
    ['max-params', n => `export function f(${Array.from({length:n}, (_,i)=>`p${i}: number`).join(',')}) { return 1; }`],
    ['max-nested-callbacks', n => `declare function call(f: () => void): void; ${'call(() => {'.repeat(n)} console.log(1); ${'});'.repeat(n)}`],
    ['max-statements', n => `export function f() { ${'console.log(1);'.repeat(n)} }`],
  ];
  for (const [rule, code] of cases) {
    for (const extra of [0, 1]) {
      const value = thresholds[rule] + extra;
      const result = await fixture(code(value));
      assert.equal(result.messages.some(message => message.ruleId === rule), extra === 1, rule);
      const observed = Math.max(0, ...result.observations.filter(item => item.ruleId === rule).map(item => item.measured));
      assert.equal(observed, value, rule);
    }
  }
});

test('statistics, classification boundaries and empty reports are deterministic', () => {
  assert.deepEqual(statistics([]), { average: 0, median: 0, p95: 0, maximum: 0 });
  assert.deepEqual(statistics([1, 4, 2, 3]), { average: 2.5, median: 2.5, p95: 4, maximum: 4 });
  assert.equal(statistics(Array.from({length:100}, (_, i)=>i + 1)).p95, 95);
  assert.deepEqual([1,5,6,10,11,15,16,20,21,50,51].map(classification),
    ['Simple','Simple','Moderate','Moderate','Complex','Complex','Very complex','Very complex','High risk','High risk','Extreme']);
  assert.match(consoleReport(summarize([], [])), /Files analysed: 0/);
});

test('summary counts each violating function once and ranks ties by file and position', () => {
  const fn = (line, complexity) => ({ name: 'f', line, column: 1, metrics: { complexity, 'max-statements': 25 } });
  const report = summarize([{ path: 'b.ts', functions: [fn(2, 12)] }, { path: 'a.ts', functions: [fn(3, 12), fn(1, 1)] }], [{ message: 'violation' }]);
  assert.equal(report.summary.exceedingFunctions, 3);
  assert.equal(report.summary.exceedingPercent, 100);
  assert.deepEqual(report.summary.mostComplex.map(fn => fn.file), ['a.ts','b.ts','a.ts']);
  assert.equal(report.passed, false);
  assert.equal(summarize([], [], ['parse failed']).complete, false);
});

test('repository report contains every function and no generated or dependency files', async () => {
  const report = await analyse();
  assert.equal(report.complete, true, report.errors.join('\n'));
  assert.ok(report.summary.totalFunctions > 100);
  assert.equal(report.summary.totalFunctions, report.files.reduce((count, file) => count + file.functions.length, 0));
  assert.ok(report.files.every(file => !/^(node_modules|dist|coverage|reports|\.wrangler)\//.test(file.path)));
  assert.equal(Object.values(report.summary.distribution).reduce((a,b)=>a+b,0), report.summary.totalFunctions);
  for (const violation of report.violations.filter(v => v.threshold !== null)) assert.ok(violation.measured > violation.threshold);
});

test('nested methods retain their own measurements without changing enclosing functions', async () => {
  const result = await fixture('export function factory() { return { method(value: boolean) { if (value) return 1; return 0; } }; }');
  const outer = result.functions.find(fn=>fn.name==='factory');
  const method = result.functions.find(fn=>fn.name==='method');
  assert.equal(outer.metrics.complexity,1);
  assert.equal(outer.metrics['sonarjs/cognitive-complexity'],0);
  assert.equal(method.metrics.complexity,2);
  assert.equal(method.metrics['sonarjs/cognitive-complexity'],1);
  assert.ok(method.metrics['max-lines-per-function']>0);
});
test('implicit class code paths are gated without contaminating explicit function statistics', async () => {
  const result = await fixture('export function factory() { return class Box { value = true ? 1 : 2; }; }');
  assert.equal(result.functions.length,1);
  assert.equal(result.functions[0].metrics.complexity,1);
  assert.ok(result.observations.some(item=>item.functionName==='<class field initializer>' && item.measured===2));
});
test('unavailable analysis inputs produce an incomplete report, not a clean pass', async () => {
  const report = await analyse(['__missing_quality_source__.ts']);
  assert.equal(report.complete,false);
  assert.equal(report.passed,false);
  assert.ok(report.errors.length>0);
  assert.match(consoleReport(report),/INCOMPLETE/);
});
