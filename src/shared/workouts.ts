export type SetValue = string | number;
export interface WorkoutSet {
    kg: SetValue;
    reps: SetValue;
    done: boolean;
}
export interface Exercise {
    name: string;
    sets: WorkoutSet[];
    collapsed?: boolean;
}
export interface Routine {
    title: string;
    ex: Exercise[];
}
export interface Session extends Routine {
    start: number;
    rest: number;
}
export interface CompletedLog extends Session {
    end: number;
}
export interface TimerSettings {
    seconds: number;
    enabled: boolean;
    trigger: "set" | "exercise";
}
export interface WorkoutSnapshot {
    logs: CompletedLog[];
    session: Session | null;
    templates: Routine[];
    timerSettings: TimerSettings;
    [field: string]: unknown;
}
export interface SyncRevision {
    revision: number;
}
export interface SyncSnapshot extends SyncRevision {
    state: WorkoutSnapshot;
}
export const DEFAULT_TIMER_SETTINGS: Readonly<TimerSettings> = {
    seconds: 120,
    enabled: true,
    trigger: "exercise",
};
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}
function isSetValue(value: unknown): value is SetValue {
    return typeof value === "string" || isFiniteNumber(value);
}
function isWorkoutSet(value: unknown): value is WorkoutSet {
    return isRecord(value) && isSetValue(value.kg) && isSetValue(value.reps) &&
        typeof value.done === "boolean";
}
function isExercise(value: unknown): value is Exercise {
    return isRecord(value) && typeof value.name === "string" &&
        (value.collapsed === undefined || typeof value.collapsed === "boolean") &&
        Array.isArray(value.sets) && value.sets.every(isWorkoutSet);
}
function isRoutine(value: unknown): value is Routine {
    return isRecord(value) && typeof value.title === "string" &&
        Array.isArray(value.ex) && value.ex.every(isExercise);
}
function isSession(value: unknown): value is Session {
    return isRecord(value) && isFiniteNumber(value.start) && isFiniteNumber(value.rest) && isRoutine(value);
}
function isCompletedLog(value: unknown): value is CompletedLog {
    return isRecord(value) && isFiniteNumber(value.end) && isSession(value);
}
export function isTimerTrigger(value: unknown): value is TimerSettings["trigger"] {
    return value === "set" || value === "exercise";
}
function isTimerSettings(value: unknown): value is TimerSettings {
    return isRecord(value) && typeof value.seconds === "number" &&
        Number.isSafeInteger(value.seconds) && value.seconds > 0 &&
        typeof value.enabled === "boolean" && isTimerTrigger(value.trigger);
}
export function isWorkoutSnapshot(value: unknown): value is WorkoutSnapshot {
    return isRecord(value) && Array.isArray(value.logs) && value.logs.every(isCompletedLog) &&
        (value.session === null || isSession(value.session)) &&
        Array.isArray(value.templates) && value.templates.every(isRoutine) &&
        isTimerSettings(value.timerSettings);
}
export function isRevision(value: unknown, minimum = 0): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}
export function isSyncRevision(value: unknown, minimum = 1): value is SyncRevision {
    return isRecord(value) && isRevision(value.revision, minimum);
}
export function isSyncSnapshot(value: unknown, minimum = 1): value is SyncSnapshot {
    return isRecord(value) && isSyncRevision(value, minimum) && isWorkoutSnapshot(value.state);
}
export function isSyncKey(value: unknown): value is string {
    return typeof value === "string" && value.length === 64 && /^[a-f0-9]+$/i.test(value);
}
export function normalizeSavedWorkout(value: unknown): WorkoutSnapshot | null {
    if (!isRecord(value))
        return null;
    const snapshot = {
        ...value,
        session: value.session ?? null,
        manualStart: value.manualStart,
        templates: value.templates ?? [],
        timerSettings: value.timerSettings ?? { ...DEFAULT_TIMER_SETTINGS },
    };
    if (!isWorkoutSnapshot(snapshot))
        return null;
    if (!snapshot.manualStart) {
        if (isUntouchedStarter(snapshot.session))
            snapshot.session = null;
        snapshot.manualStart = true;
    }
    return snapshot;
}
function isUntouchedStarter(session: Session | null) {
    if (!session || session.title !== "Early Morning Workout" || session.rest || session.ex.length !== 1)
        return false;
    const first = session.ex[0];
    if (!first || first.name !== "Ab Wheel" || first.sets.length !== 1)
        return false;
    const set = first.sets[0];
    return untouchedSet(set);
}

function untouchedSet(set: WorkoutSet | undefined) { return Boolean(set && !set.done && set.kg === "" && set.reps === ""); }
