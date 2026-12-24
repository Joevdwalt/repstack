import { requireElement } from '../shared/elements.js';
import { type WorkoutApp } from '../workout/workout-app.js';
import { exerciseSuggestions } from './workout-data.js';

function renderExerciseSuggestions(form: HTMLFormElement, names: string[]): void {
    const choices = requireElement('.choices', HTMLElement, form);
    for (const name of names) {
        const button = document.createElement('button');
        button.type = 'submit';
        button.formNoValidate = true;
        button.dataset.name = name;
        button.textContent = name;
        choices.append(button);
    }
}

export function entryAction(this: WorkoutApp, control: HTMLElement, action: string) {
    const session = this.state.session;
    if (!session)
        return;
    const adding = action === 'exercise';
    this.dialog('<h2>' + (adding ? 'Add exercise' : 'Rename workout') + '</h2><form id="entry"><input required maxlength="80" aria-label="Name" placeholder="Exercise name" value="' + (adding ? '' : this.esc(session.title)) + '"><button class="solid">' + (adding ? 'Add exercise' : 'Save name') + '</button>' + (adding ? '<div class="choices"></div>' : '') + '</form>');
    const form = requireElement('#entry', HTMLFormElement);
    const input = requireElement('input', HTMLInputElement, form);
    if (adding)
        renderExerciseSuggestions(form, exerciseSuggestions(this.state));
    form.onsubmit = event => {
        event.preventDefault();
        const suggestion = event.submitter instanceof HTMLButtonElement ? event.submitter.dataset.name : undefined;
        const name = (suggestion ?? input.value).trim();
        if (!name)
            return;
        if (adding) {
            session.ex.push(this.exercise(name));
            this.rememberResumeExercise(session.ex.length - 1);
        }
        else
            session.title = name;
        this.modal.close();
        this.commit();
    };
    input.focus();
    return;
}
export function confirmAction(this: WorkoutApp, control: HTMLElement, action: string) {
    const session = this.state.session;
    if (!session)
        return;
    const exerciseIndex = this.closestIndex(control, 'ex');
    const entry = session.ex[exerciseIndex];
    const count = this.all(session).filter(set => set.done).length;
    if (action === 'finish' && !count) {
        this.dialog('<h2>No completed sets yet</h2><p>Enter your reps and tick a set to save it in your workout.</p>');
        return;
    }
    const title = { finish: 'Finish workout?', cancel: 'Cancel workout?', remove: 'Remove exercise?' }[action];
    const message = {
        finish: 'Save ' + count + ' completed set' + (count === 1 ? '' : 's') + ' to your history. Unchecked sets are left out.',
        cancel: 'Discard this session and its sets?',
        remove: 'Remove ' + this.esc(entry?.name || '') + ' and its sets from this session?'
    }[action];
    const label = { finish: 'Save workout', cancel: 'Discard session', remove: 'Remove exercise' }[action];
    this.dialog('<h2>' + title + '</h2><p>' + message + '</p><button id="confirm" class="solid">' + label + '</button>');
    this.$('#confirm').onclick = () => {
        if (action === 'remove') {
            session.ex.splice(exerciseIndex, 1);
            this.rememberResumeExercise(Math.max(0, Math.min(exerciseIndex, session.ex.length - 1)));
        }
        else {
            if (action === 'finish') {
                const completed = session.ex.map(entry => ({ ...entry, sets: entry.sets.filter(set => set.done) }));
                this.state.logs.unshift({ ...session, end: Date.now(), ex: completed.filter(entry => entry.sets.length) });
            }
            this.state.session = null;
            this.page = 'workout';
        }
        this.modal.close();
        this.commit();
        if (action !== 'remove')
            window.scrollTo(0, 0);
    };
    return;
}
