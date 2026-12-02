import { normalizeSavedWorkout, type WorkoutSnapshot } from "./workouts.js";

export const WORKOUT_STORAGE_KEY = "setbook.workouts.v1";

export function loadWorkout(storage: Pick<Storage, "getItem" | "setItem">): WorkoutSnapshot | null {
  try {
    const saved = storage.getItem(WORKOUT_STORAGE_KEY);
    const data: unknown = saved === null ? { logs: [] } : JSON.parse(saved);
    const snapshot = normalizeSavedWorkout(data);
    if (snapshot) {
      const normalized = JSON.stringify(snapshot);
      if (saved !== normalized) storage.setItem(WORKOUT_STORAGE_KEY, normalized);
    }
    return snapshot;
  } catch {
    return null;
  }
}
