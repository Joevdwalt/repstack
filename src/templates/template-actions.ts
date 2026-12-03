import { type WorkoutApp } from '../workout/workout-app.js';
export function saveTemplateAction(this: WorkoutApp, control: HTMLElement) {
    const session = this.state.session;
    const record = control.closest('[data-log]') ? this.state.logs[this.closestIndex(control, 'log')] : session;
    if (record)
        this.promptTemplate(record);
    return;
}
export function deleteTemplateAction(this: WorkoutApp, control: HTMLElement) {
    const routine = this.state.templates[this.closestIndex(control, 'template')];
    if (!routine)
        return;
    this.dialog('<h2>Delete template?</h2><p>Delete “' + this.esc(routine.title) + '” from your saved templates?</p><div class="actions"><button type="button" class="outline" id="keep-template">Cancel</button><button type="button" class="solid" id="delete-template">Delete template</button></div>');
    this.$('#keep-template').onclick = () => this.modal.close();
    this.$('#keep-template').focus();
    this.$('#delete-template').onclick = () => {
        const index = this.state.templates.indexOf(routine);
        if (index !== -1)
            this.state.templates.splice(index, 1);
        this.modal.close();
        this.page = 'templates';
        this.commit();
    };
    return;
}
export function useTemplateAction(this: WorkoutApp, control: HTMLElement) {
    const session = this.state.session;
    const routine = this.state.templates[this.closestIndex(control, 'template')];
    if (!routine)
        return;
    const start = () => {
        this.state.session = { title: routine.title, start: Date.now(), rest: 0, ex: routine.ex.map(e => ({
                name: e.name, sets: e.sets.map((set, index) => this.nextSet(e.name, index, set))
            })) };
        this.page = 'workout';
        this.commit();
    };
    if (session) {
        this.dialog('<h2>Replace active workout?</h2><p>Starting this template will discard your current session.</p><button class="outline" id="keep">Keep workout</button> <button class="solid" id="replace">Start template</button>');
        this.$('#keep').onclick = () => this.modal.close();
        this.$('#replace').onclick = () => { this.modal.close(); start(); };
    }
    else
        start();
    return;
}
