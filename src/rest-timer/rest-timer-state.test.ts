import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RestTimerMonitor } from './rest-timer-state.js';

test('a rest completes once even after a delayed background tick', () => {
  const monitor = new RestTimerMonitor();
  const session = { start: 1, rest: 10000 };
  assert.equal(monitor.update(session, 2000).started, true);
  assert.equal(monitor.update(session, 9000).remaining, 1);
  assert.equal(monitor.update(session, 18000).finished, true);
  assert.equal(monitor.update(session, 19000).finished, false);
});

test('skipping and ending a workout do not announce completion', () => {
  const monitor = new RestTimerMonitor();
  monitor.update({ start: 1, rest: 10000 }, 2000);
  assert.equal(monitor.update({ start: 1, rest: 0 }, 3000).finished, false);
  assert.equal(monitor.update(null, 20000).finished, false);
});

test('adding time replaces the previous deadline', () => {
  const monitor = new RestTimerMonitor();
  monitor.update({ start: 1, rest: 10000 }, 2000);
  const extended = { start: 1, rest: 25000 };
  assert.equal(monitor.update(extended, 3000).started, true);
  assert.equal(monitor.update(extended, 10000).finished, false);
  assert.equal(monitor.update(extended, 25000).finished, true);
});

test('restored timers and subsequent sessions can finish independently', () => {
  const monitor = new RestTimerMonitor();
  assert.equal(monitor.update({ start: 1, rest: 10000 }, 9000).started, true);
  assert.equal(monitor.update({ start: 1, rest: 10000 }, 10000).finished, true);
  monitor.update(null, 11000);
  assert.equal(monitor.update({ start: 2, rest: 20000 }, 21000).finished, true);
});
