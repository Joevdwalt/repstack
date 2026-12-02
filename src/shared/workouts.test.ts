import assert from "node:assert/strict";
import { test } from "node:test";
import { loadWorkout, WORKOUT_STORAGE_KEY } from "./workout-storage.js";
import {
  DEFAULT_TIMER_SETTINGS, isSyncRevision, isSyncSnapshot, isWorkoutSnapshot,
  normalizeSavedWorkout, type Session, type WorkoutSnapshot,
} from "./workouts.js";

const placeholder: Session = {
  title: "Early Morning Workout",
  start: 20,
  rest: 0,
  ex: [{ name: "Ab Wheel", sets: [{ kg: "", reps: "", done: false }] }],
};

const legacyWorkout = {
  logs: [{
    title: "Monday",
    start: 0,
    end: 10,
    rest: 0,
    ex: [{ name: "Ab Wheel", sets: [{ kg: 5, reps: "12", done: true }] }],
  }],
  session: placeholder,
  extra: { source: "legacy" },
};

const snapshot: WorkoutSnapshot = {
  ...legacyWorkout,
  templates: [{ title: "Mixed inputs", ex: [{ name: "Squat", sets: [{ kg: "50", reps: 8, done: false }] }] }],
  timerSettings: { ...DEFAULT_TIMER_SETTINGS },
};

test("legacy data gets its defaults and drops the untouched starter workout", () => {
  assert.deepEqual(normalizeSavedWorkout(legacyWorkout), {
    ...legacyWorkout,
    session: null,
    templates: [],
    timerSettings: DEFAULT_TIMER_SETTINGS,
    manualStart: true,
  });
  assert.deepEqual(normalizeSavedWorkout({
    ...legacyWorkout, templates: null, timerSettings: null, manualStart: false,
  }), normalizeSavedWorkout(legacyWorkout));
});

test("normalization keeps manually started workouts and sessions with edits", () => {
  assert.deepEqual(normalizeSavedWorkout({ ...legacyWorkout, manualStart: true })?.session, placeholder);
  const edited = structuredClone(placeholder);
  edited.ex[0].sets[0].reps = 0;
  assert.deepEqual(normalizeSavedWorkout({ ...legacyWorkout, session: edited })?.session, edited);
});

test("saved and synced data preserve numeric and string inputs and extra fields", () => {
  assert.ok(isWorkoutSnapshot(snapshot));
  assert.ok(isSyncSnapshot({ revision: 1, state: snapshot }));
  const saved = normalizeSavedWorkout({ ...snapshot, manualStart: true });
  assert.deepEqual(saved?.logs, snapshot.logs);
  assert.deepEqual(saved?.templates, snapshot.templates);
  assert.deepEqual(saved?.extra, snapshot.extra);
});

test("malformed nested workout data is rejected", () => {
  for (const value of [
    null,
    { ...snapshot, logs: [{ ...snapshot.logs[0], end: "10" }] },
    { ...snapshot, logs: [{ ...snapshot.logs[0], end: Infinity }] },
    { ...snapshot, session: { ...placeholder, rest: null } },
    { ...snapshot, templates: [{ title: "Invalid", ex: [{ name: "Squat", sets: [null] }] }] },
    { ...snapshot, templates: [{ title: "Invalid", ex: [{ name: "Squat", sets: [{ kg: 5, reps: false, done: true }] }] }] },
    { ...snapshot, timerSettings: { ...DEFAULT_TIMER_SETTINGS, seconds: 0 } },
    { ...snapshot, timerSettings: { ...DEFAULT_TIMER_SETTINGS, trigger: "timer" } },
  ]) {
    assert.equal(isWorkoutSnapshot(value), false);
    assert.equal(normalizeSavedWorkout(value), null);
    assert.equal(isSyncSnapshot({ revision: 1, state: value }), false);
  }
});

test("revision zero is only accepted where an unsynced revision is allowed", () => {
  assert.ok(isSyncSnapshot({ revision: 0, state: snapshot }, 0));
  assert.equal(isSyncSnapshot({ revision: 0, state: snapshot }), false);
  assert.ok(isSyncRevision({ revision: 2 }));
  for (const revision of [undefined, "1", -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(isSyncRevision({ revision }, 0), false);
    assert.equal(isSyncSnapshot({ revision, state: snapshot }, 0), false);
  }
});

test("unreadable workout storage is left untouched", () => {
  for (const saved of ["{", "null", '{"logs":[null]}']) {
    const storage = new Map([[WORKOUT_STORAGE_KEY, saved]]);
    const loaded = loadWorkout({
      getItem: key => storage.get(key) ?? null,
      setItem: () => assert.fail("Unreadable saved data was overwritten"),
    });
    assert.equal(loaded, null);
    assert.equal(storage.get(WORKOUT_STORAGE_KEY), saved);
  }
});

test("legacy workout storage is persisted with normalized defaults", () => {
  const storage = new Map([[WORKOUT_STORAGE_KEY, JSON.stringify(legacyWorkout)]]);
  const loaded = loadWorkout({
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  });
  assert.deepEqual(loaded, normalizeSavedWorkout(legacyWorkout));
  assert.equal(storage.get(WORKOUT_STORAGE_KEY), JSON.stringify(loaded));
});

test("account storage never loads another account or the legacy device copy", () => {
  const firstKey = "setbook.workouts.account.first";
  const secondKey = "setbook.workouts.account.second";
  const original = JSON.stringify(legacyWorkout);
  const values = new Map([[WORKOUT_STORAGE_KEY, original], [firstKey, original]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  assert.equal(loadWorkout(storage, firstKey)?.logs.length, 1);
  assert.equal(loadWorkout(storage, secondKey)?.logs.length, 0);
  assert.equal(values.get(WORKOUT_STORAGE_KEY), original);
  assert.equal(loadWorkout(storage, firstKey)?.logs.length, 1);
});
