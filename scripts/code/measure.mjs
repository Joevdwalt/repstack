import { builtinRules } from 'eslint/use-at-your-own-risk';
import sonarjs from 'eslint-plugin-sonarjs';
import { options, thresholds } from './policy.mjs';

const functionTypes = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const valueKeys = {
  complexity: 'complexity', 'sonarjs/cognitive-complexity': 'complexityAmount',
  'max-lines-per-function': 'lineCount', 'max-lines': 'actual',
  'max-depth': 'depth', 'max-params': 'count', 'max-nested-callbacks': 'num', 'max-statements': 'count',
};
function functionName(node) {
  const parent = node.parent;
  return node.id?.name ?? parent.id?.name ?? parent.key?.name ??
    (parent.type === 'AssignmentExpression' ? parent.left.property?.name : undefined) ??
    `<anonymous@${node.loc.start.line}:${node.loc.start.column + 1}>`;
}
function record(node) {
  const head = node.parent.type === 'MethodDefinition' || node.parent.method ? node.parent : node;
  return {
    name: functionName(node), line: head.loc.start.line, column: head.loc.start.column + 1,
    endLine: node.loc.end.line, endColumn: node.loc.end.column + 1, start: head.range[0], end: node.range[1],
    metrics: Object.fromEntries(Object.keys(thresholds).filter(rule => rule !== 'max-lines').map(rule => [rule, rule === 'complexity' ? 1 : 0])),
  };
}
// Reuse the actual rule visitors with zero thresholds. Capture report data before
// ESLint formats it: no duplicate complexity algorithm or message-text parsing.
export function measurementRule(output) {
  return {
    meta: { schema: [] },
    create(context) {
      const functions = new Map();
      const samples = [];
      const visitors = {};
      const add = (key, listener) => (visitors[key] ??= []).push(listener);
      for (const type of functionTypes) add(type, node => functions.set(node, record(node)));
      for (const id of Object.keys(thresholds)) {
        const rule = id.startsWith('sonarjs/') ? sonarjs.rules['cognitive-complexity'] : builtinRules.get(id);
        const wrapped = Object.create(context, {
          options: { value: options(id, 0) },
          report: { value: descriptor => samples.push({ id, ...descriptor }) },
        });
        for (const [key, listener] of Object.entries(rule.create(wrapped))) add(key, listener);
      }
      add('Program:exit', () => {
        const entries = [...functions.values()];
        let lines = 0;
        const observations = [];
        for (const sample of samples) {
          const value = Number(sample.data?.[valueKeys[sample.id]]);
          if (!Number.isFinite(value)) throw new Error(`Missing measured value for ${sample.id}`);
          const location = sample.loc?.start ?? sample.loc ?? sample.node?.loc.start;
          const implicit = sample.id === 'complexity' && /^class (field initializer|static block)$/i.test(sample.data.name);
          observations.push({ ruleId: sample.id, line: location.line, column: location.column + 1, measured: value,
            functionName: implicit ? `<${sample.data.name.toLowerCase()}>` : undefined });
          if (sample.id === 'max-lines') { lines = value; continue; }
          // ESLint gives class initializers their own code paths. They must not
          // inflate the complexity of an enclosing explicit function.
          if (implicit) continue;
          let owner = functions.has(sample.node?.value) ? sample.node.value : sample.node;
          while (owner && !functions.has(owner)) owner = owner.parent;
          const index = context.sourceCode.getIndexFromLoc(location);
          const entry = functions.get(owner) ?? entries.filter(item => item.start <= index && item.end >= index)
            .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
          if (entry) entry.metrics[sample.id] = Math.max(entry.metrics[sample.id], value);
        }
        output.set(context.filename, { lines, functions: entries, observations });
      });
      return Object.fromEntries(Object.entries(visitors).map(([key, listeners]) => [key, (...args) => listeners.forEach(fn => fn(...args))]));
    },
  };
}
