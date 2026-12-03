import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldStartRest } from './set-actions.js';
import type { TimerSettings, WorkoutSet } from '../shared/workouts.js';

test('automatic rest honours completion, enabled state, and exercise versus set triggers', () => {
  const settings: TimerSettings = {seconds:120,enabled:true,trigger:'exercise'};
  const sets: WorkoutSet[] = [{kg:10,reps:8,done:true},{kg:10,reps:8,done:false}];
  assert.equal(shouldStartRest(true,settings,sets),false);
  assert.equal(shouldStartRest(true,{...settings,trigger:'set'},sets),true);
  assert.equal(shouldStartRest(false,{...settings,trigger:'set'},sets),false);
  assert.equal(shouldStartRest(true,{...settings,enabled:false},sets),false);
  assert.equal(shouldStartRest(true,settings,sets.map(set=>({...set,done:true}))),true);
});
