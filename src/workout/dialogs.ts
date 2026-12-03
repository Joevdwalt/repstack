import { requireElement } from '../shared/elements.js';
import { type Exercise } from '../shared/workouts.js';
import { type WorkoutApp } from '../workout/workout-app.js';
export function dialog(this: WorkoutApp, html: string): void {
    const content = this.$('#content');
    content.innerHTML = html;
    requireElement('h2', HTMLHeadingElement, content).id = 'modal-title';
    this.modal.showModal();
}
export function redrawExercise(this: WorkoutApp, index: number, exercise: Exercise, focus: {
    set: number;
    action?: string;
}): void {
    const { set: focusSet, action: focusAction = 'edit-set' } = focus;
    this.collapsibleMotion.finishAll();
    this.save();
    this.$('[data-ex="' + index + '"]').outerHTML = this.card(exercise, index);
    this.updateProgress();
    const panel = this.$('[data-ex="' + index + '"]');
    const row = panel.querySelector('[data-set="' + focusSet + '"]');
    const target = row?.querySelector<HTMLButtonElement>('[data-act="' + focusAction + '"]:not(:disabled)') ??
        row?.querySelector<HTMLButtonElement>('.reorder-button:not(:disabled), [data-act="edit-set"]') ??
        requireElement('[data-act="set"]', HTMLButtonElement, panel);
    target.focus({ preventScroll: true });
}
