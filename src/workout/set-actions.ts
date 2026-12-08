import type { TimerSettings, WorkoutSet } from '../shared/workouts.js';
import { type WorkoutApp } from '../workout/workout-app.js';
export function removeSetAction(this: WorkoutApp, control: HTMLElement) {
    const exerciseIndex = this.closestIndex(control, 'ex');
    this.rememberResumeExercise(exerciseIndex);
    const entry = this.state.session?.ex[exerciseIndex];
    const index = this.closestIndex(control, 'set');
    if (!entry?.sets[index])
        return;
    this.dialog('<h2>Remove set ' + (index + 1) + '?</h2><p>' + this.esc(entry.name) + '</p><button type="button" id="remove-set" class="solid">Remove set</button>');
    this.$('#remove-set').onclick = () => {
        entry.sets.splice(index, 1);
        this.modal.close();
        this.redrawExercise(exerciseIndex, entry, { set: Math.min(index, entry.sets.length - 1) });
    };
    return;
}
export function checkSetAction(this: WorkoutApp, control: HTMLElement) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    this.rememberResumeExercise(exerciseIndex);
    const entry = session.ex[exerciseIndex];
    if (!entry)
        return;
    const row = control.closest('[data-set]');
    const set = entry.sets[this.closestIndex(control, 'set')];
    if (!row || !set)
        return;
    const fields = row.querySelectorAll('input');
    if (!set.done && !validateFields(fields))
        return;
    set.done = !set.done;
    renderCompletion(control, row, { done: set.done, reducedMotion: this.reduceMotion.matches });
    if (shouldStartRest(set.done, this.state.timerSettings, entry.sets))
        this.restTimer.start();
    else
        this.save();
    this.updateProgress();
    this.tick();
    return;
}
export function isValidSetField(field: HTMLInputElement): boolean {
    return field.validity.valid && (field.dataset.field !== 'reps' || field.value !== '');
}
function validateFields(fields: NodeListOf<HTMLInputElement>) {
    for (const field of fields) {
        if (isValidSetField(field))
            continue;
        field.focus();
        field.setCustomValidity('Enter a valid ' + (field.dataset.field === 'reps' ? 'rep count' : 'weight') + '.');
        field.reportValidity();
        field.setCustomValidity('');
        return false;
    }
    return true;
}
function renderCompletion(control: HTMLElement, row: Element, state: {
    done: boolean;
    reducedMotion: boolean;
}) {
    control.setAttribute('aria-pressed', String(state.done));
    row.classList.toggle('just-completed', state.done && !state.reducedMotion);
}
export function shouldStartRest(done: boolean, settings: TimerSettings, sets: WorkoutSet[]) {
    return done && settings.enabled && (settings.trigger === 'set' || sets.every(set => set.done));
}
