import { requireElement } from '../shared/elements.js';
import type { WorkoutSet } from '../shared/workouts.js';
import { onExerciseFocus, revealExerciseControl } from './layout.js';
import { isValidSetField } from './set-actions.js';
import { registerSetSwipe } from './set-swipe.js';
import { propagateSetWeight } from './workout-data.js';
import { main, type WorkoutApp } from '../workout/workout-app.js';
export function handleClick(this: WorkoutApp, event: MouseEvent) {
    if (!(event.target instanceof Element))
        return;
    const currentMenu = event.target.closest<HTMLDetailsElement>('.action-menu');
    main.querySelectorAll<HTMLDetailsElement>('.action-menu[open]').forEach(menu => { if (menu !== currentMenu)
        menu.open = false; });
    const control = event.target.closest<HTMLElement>('[data-act]');
    if (!control)
        return;
    if (currentMenu)
        currentMenu.open = false;
    this.restTimer.enableSound();
    const action = control.dataset.act ?? '';
    const handlers: Record<string, (control: HTMLElement, action: string) => void> = { 'save-template': this.saveTemplateAction,
        'delete-template': this.deleteTemplateAction,
        'use-template': this.useTemplateAction,
        'expand-all': this.collapseAction,
        'collapse-all': this.collapseAction,
        'rest-open': this.restAction,
        'toggle-exercise': this.toggleAction,
        'exercise-up': this.moveExerciseAction,
        'exercise-down': this.moveExerciseAction,
        'remove-set': this.removeSetAction,
        'set': this.addSetAction,
        'check': this.checkSetAction,
        'exercise': this.entryAction,
        'rename': this.entryAction,
        'cancel': this.confirmAction,
        'finish': this.confirmAction,
        'remove': this.confirmAction };
    const handler = handlers[action];
    if (handler)
        handler(control, action);
    else
        this.navigateAction(action);
}
export function navigateAction(this: WorkoutApp, action: string) {
    if (action === 'browse-templates')
        this.page = 'templates';
    if (action === 'view-history')
        this.page = 'history';
    if (action === 'new' && !this.state.session) {
        this.state.session = this.fresh();
        this.page = 'workout';
    }
    if (action === 'resume')
        this.page = 'workout';
    this.commit();
}
export function onInput(this: WorkoutApp, event: Event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement))
        return;
    const field = input.dataset.field;
    if (field !== 'kg' && field !== 'reps')
        return;
    const exerciseIndex = this.closestIndex(input, 'ex');
    const exercise = this.state.session?.ex[exerciseIndex];
    if (!exercise)
        return;
    const set = exercise.sets[this.closestIndex(input, 'set')];
    if (!set)
        return;
    this.rememberResumeExercise(exerciseIndex);
    if (!updateSetField(set, field, input, event.type === 'focusout'))
        return;
    if (field === 'kg' && input.validity.valid) {
        const updated = propagateSetWeight(exercise.sets, set);
        updateWeightInputs(input, updated);
    }
    this.save();
}
function updateSetField(set: WorkoutSet, field: 'kg' | 'reps', input: HTMLInputElement, leavingField: boolean): boolean {
    if (set.done && !isValidSetField(input)) {
        if (leavingField)
            input.value = String(set[field]);
        return false;
    }
    if (leavingField)
        return false;
    set[field] = input.value;
    return true;
}
function updateWeightInputs(input: HTMLInputElement, indices: number[]) {
    const exercise = input.closest('[data-ex]');
    for (const index of indices) {
        const sibling = exercise?.querySelector<HTMLInputElement>(`[data-set="${index}"] input[data-field="kg"]`);
        if (sibling)
            sibling.value = input.value;
    }
}
export function onKeydown(this: WorkoutApp, event: KeyboardEvent) {
    if (event.key !== 'Escape')
        return;
    const menu = main.querySelector<HTMLDetailsElement>('.action-menu[open]');
    if (!menu)
        return;
    event.preventDefault();
    menu.open = false;
    requireElement('summary', HTMLElement, menu).focus({ preventScroll: true });
}
export function onToggle(this: WorkoutApp, event: Event) {
    const menu = event.target;
    if (!(menu instanceof HTMLDetailsElement) || !menu.matches('.action-menu') || !menu.open || !main.contains(menu))
        return;
    main.querySelectorAll<HTMLDetailsElement>('.action-menu[open]').forEach(other => {
        if (other !== menu)
            other.open = false;
    });
    const panel = requireElement('.action-menu-panel', HTMLElement, menu);
    panel.scrollIntoView({ block: 'nearest' });
    revealExerciseControl(panel);
}
export function registerEvents(this: WorkoutApp) {
    registerSetSwipe(main);
    this.$('#active').onclick = () => { this.page = 'workout'; this.draw(); };
    this.$('#history').onclick = () => { this.page = 'history'; this.draw(); };
    document.addEventListener('input', this.onInput);
    main.addEventListener('focusout', this.onInput);
    document.addEventListener('keydown', this.onKeydown);
    document.addEventListener('toggle', this.onToggle, true);
    this.$('#settings').onclick = () => { this.page = 'settings'; this.draw(); };
    this.$('.dock').addEventListener('click', () => window.scrollTo(0, 0));
    this.$('#templates').onclick = () => { this.page = 'templates'; this.draw(); };
    main.addEventListener('focusin', onExerciseFocus);
    main.addEventListener('animationend', this.clearSetHighlight);
    main.addEventListener('animationcancel', this.clearSetHighlight);
    if (this.viewport) {
        this.viewport.addEventListener('resize', () => {
            this.positionMobileControls();
        });
        this.viewport.addEventListener('scroll', this.positionMobileControls);
        document.addEventListener('focusin', this.positionMobileControls);
        document.addEventListener('focusout', () => requestAnimationFrame(this.positionMobileControls));
    }
    document.addEventListener('click', this.handleClick);
}
