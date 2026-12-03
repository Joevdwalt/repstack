import { requireElement } from '../shared/elements.js';
import { type Routine, type SetValue } from '../shared/workouts.js';
import { main, type WorkoutApp } from '../workout/workout-app.js';
export function copyRoutine(this: WorkoutApp, record: Routine): {
    name: string;
    sets: {
        kg: SetValue;
        reps: SetValue;
        done: boolean;
    }[];
}[] {
    return record.ex.map(exercise => ({
        name: exercise.name,
        sets: exercise.sets.map(set => ({ kg: set.kg, reps: set.reps, done: false }))
    }));
}
export function promptTemplate(this: WorkoutApp, record: Routine): void {
    if (!record.ex.length) {
        this.dialog('<h2>Add an exercise first</h2>');
        return;
    }
    this.dialog('<h2>Save as template</h2><form id="template-form"><label>Template name<input required maxlength="80" value="' + this.esc(record.title) + '"></label><button class="solid">Save template</button></form>');
    const form = requireElement('#template-form', HTMLFormElement), input = requireElement('input', HTMLInputElement, form);
    input.focus();
    input.select();
    form.onsubmit = event => {
        event.preventDefault();
        const title = input.value.trim();
        if (!title) {
            input.focus();
            return;
        }
        this.state.templates.unshift({ title, ex: this.copyRoutine(record) });
        this.modal.close();
        this.page = 'templates';
        this.commit();
    };
}
export function drawTemplates(this: WorkoutApp): void {
    main.innerHTML = this.titleBlock('Workout templates') + '<section class="template-list">' +
        (this.state.templates.length ? this.state.templates.map((routine, index) => '<article class="card" data-template="' + index + '"><h2>' + this.esc(routine.title) + '</h2><ul>' +
            routine.ex.map(ex => '<li>' + this.esc(ex.name) + ' · ' + ex.sets.length + ' sets</li>').join('') +
            '</ul><div class="actions">' + this.button('use-template', 'Start workout', 'solid') + this.button('delete-template', 'Delete template') + '</div></article>').join('') : '<div class="card"><h2>No templates yet</h2><p>Choose “Save as template” in your active workout or open a finished workout in History.</p></div>') + '</section>';
}
