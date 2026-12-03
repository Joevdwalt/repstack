import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCompletionSound } from './completion-sound.js';

test('the chime is scheduled once and replaced when the deadline changes', () => {
  const notes: { starts: number[]; stops: number[] }[] = [];
  class Audio {
    state = 'running';
    currentTime = 100;
    destination = {};
    createOscillator() {
      const record = { starts: [] as number[], stops: [] as number[] };
      notes.push(record);
      return {
        frequency: { value: 0 }, connect() {}, disconnect() {},
        start: (at: number) => record.starts.push(at),
        stop: (at = 100) => record.stops.push(at),
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, disconnect() {},
      };
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { AudioContext: Audio } });
  try {
    const sound = createCompletionSound();
    sound.enable();
    const deadline = Date.now() + 10000;
    sound.schedule(deadline);
    assert.equal(notes.length, 3);
    assert.ok(notes[0].starts[0] > 109 && notes[0].starts[0] <= 110);
    sound.schedule(deadline);
    sound.complete(deadline);
    assert.equal(notes.length, 3, 'Completion must not replay an already scheduled chime');
    sound.schedule(deadline + 15000);
    assert.equal(notes.length, 6);
    assert.equal(notes[0].stops.length, 2, 'Changing the duration cancels the old sound');
    sound.cancel();
    assert.equal(notes[3].stops.length, 2, 'Skipping rest cancels its scheduled sound');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
