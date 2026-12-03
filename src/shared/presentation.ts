import type { WorkoutSet } from './workouts.js';
export function escapeHtml(value: unknown) {
    return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] ?? character));
}
export function clock(seconds: number) {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
export function date(timestamp: number) {
    return new Date(timestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function button(action: string, label: string, style = 'outline') {
    return `<button type="button" class="${style}" data-act="${action}">${label}</button>`;
}
export function titleBlock(title: string, description = '') {
    return `<section class="page-title"><h1>${escapeHtml(title)}</h1>${description ? `<p>${description}</p>` : ''}</section>`;
}
export function formatSet(set: WorkoutSet) {
    return Number(set.kg) ? set.kg + ' kg × ' + set.reps : set.reps + ' reps';
}
