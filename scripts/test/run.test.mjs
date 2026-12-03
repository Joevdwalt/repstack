import assert from 'node:assert/strict';
import test from 'node:test';
import { runChecks } from './run.mjs';

const stages = ['code:typecheck', 'code:tslint', 'test:coverage', 'code:quality'];
test('runs every stage and always runs the quality report after failures', () => {
  for (const failed of stages) {
    const calls = [];
    const status = runChecks(name => { calls.push(name); return { status: name === failed ? 1 : 0 }; });
    assert.equal(status, 1);
    assert.deepEqual(calls, stages);
  }
});
test('continues after a command cannot start or throws, and retains failure', () => {
  const calls = [];
  const status = runChecks(name => {
    calls.push(name);
    if (name === 'code:typecheck') throw new Error('fixture startup error');
    return name === 'test:coverage' ? { status: null, signal: 'SIGTERM' } : { status: 0 };
  });
  assert.equal(status, 1);
  assert.deepEqual(calls, stages);
  assert.equal(runChecks(() => ({ status: 0 })), 0);
});
