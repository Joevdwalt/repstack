import { requireElement } from '../shared/elements.js';
import type { TimerSettings, WorkoutSet } from '../shared/workouts.js';
import { type WorkoutApp } from '../workout/workout-app.js';
export function editSetAction(this: WorkoutApp, control: HTMLElement) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    const entry = session.ex[exerciseIndex];
    if (!entry)
        return;
    const index = this.closestIndex(control, 'set'), set = entry.sets[index];
    if (!set)
        return;
    this.dialog('<h2>Edit set ' + (index + 1) + '</h2><p>' + this.esc(entry.name) + '</p><form id="edit-reps"><label>Reps<input type="number" inputmode="numeric" min="1" step="1" ' + (set.done ? 'required ' : '') + 'value="' + this.esc(set.reps) + '"></label><div class="row"><button type="button" id="remove-set" class="outline">Remove set</button><button class="solid">Save reps</button></div></form>');
    const form = requireElement('#edit-reps', HTMLFormElement);
    form.onsubmit = event => {
        event.preventDefault();
        set.reps = requireElement('input', HTMLInputElement, form).value;
        this.modal.close();
        this.redrawExercise(exerciseIndex, entry, { set: index });
    };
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
function validateFields(fields: NodeListOf<HTMLInputElement>) {
    for (const field of fields) {
        if (field.checkValidity() && (field.dataset.field !== 'reps' || field.value))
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
    for (const field of row.querySelectorAll('input'))
        field.disabled = state.done;
}
export function shouldStartRest(done: boolean, settings: TimerSettings, sets: WorkoutSet[]) {
    return done && settings.enabled && (settings.trigger === 'set' || sets.every(set => set.done));
}
