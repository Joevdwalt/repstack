import { requireElement } from '../shared/elements.js';
import { moveItem } from '../workout/reorder.js';
import { type WorkoutApp } from '../workout/workout-app.js';
export function collapseAction(this: WorkoutApp, control: HTMLElement, action: string) {
    const session = this.state.session;
    if (!session)
        return;
    session.ex.forEach((entry, index) => this.setExerciseCollapsed(entry, index, action === 'collapse-all'));
    this.save();
    return;
}
export function restAction(this: WorkoutApp) {
    const session = this.state.session;
    if (!session)
        return;
    this.restTimer.open();
    return;
}
export function toggleAction(this: WorkoutApp, control: HTMLElement) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    const entry = session.ex[exerciseIndex];
    if (!entry)
        return;
    this.setExerciseCollapsed(entry, exerciseIndex, !entry.collapsed);
    this.save();
    return;
}
export function moveExerciseAction(this: WorkoutApp, control: HTMLElement, action: string) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    const entry = session.ex[exerciseIndex];
    if (!entry)
        return;
    const direction = action === 'exercise-up' ? -1 : 1;
    if (!moveItem(session.ex, exerciseIndex, direction))
        return;
    this.commit();
    const panel = this.$('[data-ex="' + (exerciseIndex + direction) + '"]');
    requireElement('.exercise-options', HTMLDetailsElement, panel).open = true;
    const target = panel.querySelector<HTMLButtonElement>('[data-act="' + action + '"]:not(:disabled)') ??
        requireElement('.reorder-button:not(:disabled)', HTMLButtonElement, panel);
    target.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest' });
    return;
}
export function moveSetAction(this: WorkoutApp, control: HTMLElement, action: string) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    const entry = session.ex[exerciseIndex];
    if (!entry)
        return;
    const index = this.closestIndex(control, 'set'), direction = action === 'set-up' ? -1 : 1;
    if (!moveItem(entry.sets, index, direction))
        return;
    this.redrawExercise(exerciseIndex, entry, { set: index + direction, action });
    this.$('[data-ex="' + exerciseIndex + '"] [data-set="' + (index + direction) + '"]').scrollIntoView({ block: 'nearest' });
    return;
}
export function addSetAction(this: WorkoutApp, control: HTMLElement) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    const entry = session.ex[exerciseIndex];
    if (!entry)
        return;
    const previous = entry.sets.at(-1);
    entry.sets.push(previous && previous.kg !== '' && previous.reps !== ''
        ? { kg: previous.kg, reps: previous.reps, done: false }
        : this.nextSet(entry.name, entry.sets.length));
    this.redrawExercise(exerciseIndex, entry, { set: -1 });
    return;
}
