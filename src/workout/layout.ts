import { type WorkoutApp } from '../workout/workout-app.js';
export function clearSetHighlight(this: WorkoutApp, event: AnimationEvent): void {
    if (event.animationName === 'set-confirmed' && event.target instanceof Element)
        event.target.classList.remove('just-completed');
}
export function positionMobileControls(this: WorkoutApp): void {
    if (!this.viewport)
        return;
    const editing = document.activeElement?.matches('input, textarea');
    const inset = editing && this.viewport.scale === 1 ? Math.max(0, window.innerHeight - this.viewport.height - this.viewport.offsetTop) : 0;
    document.documentElement.style.setProperty('--keyboard-inset', inset + 'px');
    if (editing && document.activeElement instanceof Element) {
        const focused = document.activeElement;
        window.requestAnimationFrame(() => revealExerciseControl(focused));
    }
}

export function revealExerciseControl(control: Element): void {
    if (!control.closest('.exercise-list'))
        return;
    const summary = document.querySelector('.session-header');
    const dock = document.querySelector('.dock');
    const row = control.closest('[data-set]');
    const bounds = (row ?? control).getBoundingClientRect();
    const top = (summary?.getBoundingClientRect().bottom ?? 0) + 6;
    const viewportBottom = window.visualViewport
        ? window.visualViewport.offsetTop + window.visualViewport.height
        : window.innerHeight;
    const bottom = dock && getComputedStyle(dock).position === 'fixed'
        ? dock.getBoundingClientRect().top - 6
        : viewportBottom - 6;
    const offset = bounds.top < top ? bounds.top - top : Math.max(0, bounds.bottom - bottom);
    if (offset !== 0)
        window.scrollBy(0, offset);
}

export function onExerciseFocus(event: FocusEvent): void {
    const control = event.target;
    if (!(control instanceof Element))
        return;
    // Let the browser's focus scroll and the dock's keyboard offset settle first.
    window.requestAnimationFrame?.(() => {
        if (control === document.activeElement)
            revealExerciseControl(control);
    });
}
