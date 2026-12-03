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
}
