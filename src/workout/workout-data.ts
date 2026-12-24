import { type WorkoutSet } from '../shared/workouts.js';
import { type WorkoutApp } from '../workout/workout-app.js';
export function nextSet(this: WorkoutApp, name: string, index: number, templateSet?: WorkoutSet): WorkoutSet {
    const previous = this.last(name);
    const values = previous[index] ?? templateSet ?? previous.at(-1);
    return { kg: values?.kg ?? '', reps: values?.reps ?? '', done: false };
}
export function propagateSetWeight(sets: WorkoutSet[], editedSet: WorkoutSet): number[] {
    const updated: number[] = [];
    if (editedSet.done)
        return updated;
    for (const [index, set] of sets.entries()) {
        if (set === editedSet || set.done)
            continue;
        set.kg = editedSet.kg;
        updated.push(index);
    }
    return updated;
}
export function last(this: WorkoutApp, name: string): WorkoutSet[] {
    for (const log of this.state.logs) {
        const exercise = log.ex.find(entry => entry.name.toLowerCase() === name.toLowerCase());
        if (exercise)
            return exercise.sets;
    }
    return [];
}
export function tick(this: WorkoutApp): void {
    this.restTimer.refresh();
    const session = this.state.session, elapsed = document.querySelector('#elapsed');
    if (!session || !elapsed)
        return;
    elapsed.textContent = this.clock(Math.max(0, Math.floor((Date.now() - session.start) / 1000))) + ' elapsed';
}
export function commit(this: WorkoutApp): void {
    this.save();
    this.draw();
}
export function closestIndex(this: WorkoutApp, element: Element, key: 'ex' | 'set' | 'log' | 'template'): number {
    return Number(element.closest<HTMLElement>('[data-' + key + ']')?.dataset[key]);
}
