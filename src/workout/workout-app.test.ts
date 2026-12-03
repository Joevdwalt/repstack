import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after, afterEach, before, beforeEach, mock } from 'node:test';
import type { WorkoutSnapshot } from '../shared/workouts.js';
import type { WorkoutApp } from './workout-app.js';
let app: WorkoutApp;
let dom: JSDOM;
function emptyState(): WorkoutSnapshot {
    return { logs: [], session: null, templates: [], timerSettings: { seconds: 120, enabled: true, trigger: 'exercise' } };
}
function installDom() {
    dom = new JSDOM(readFileSync('src/index.html', 'utf8'), { url: 'http://localhost' });
    const globals = ['window', 'document', 'localStorage', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'HTMLDialogElement', 'HTMLFormElement', 'HTMLHeadingElement', 'HTMLDetailsElement', 'HTMLSelectElement', 'HTMLProgressElement'];
    const values = dom.window as unknown as Record<string, unknown>;
    for (const key of globals)
        Object.defineProperty(globalThis, key, { value: values[key], configurable: true });
    Object.defineProperty(globalThis, 'getComputedStyle', { value: dom.window.getComputedStyle.bind(dom.window), configurable: true });
    dom.window.matchMedia = () => ({ matches: true, addEventListener() { } } as unknown as MediaQueryList);
    dom.window.scrollTo = () => { };
    dom.window.HTMLElement.prototype.scrollIntoView = () => { };
    dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    dom.window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new dom.window.Event('close')); };
}
function click(selector: string) {
    const control = dom.window.document.querySelector<HTMLElement>(selector);
    assert.ok(control, selector);
    control.click();
}
function submit(selector: string) {
    const form = dom.window.document.querySelector<HTMLFormElement>(selector);
    assert.ok(form, selector);
    form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
}
before(async () => {
    installDom();
    mock.timers.enable({ apis: ['setInterval'] });
    mock.method(globalThis, 'fetch', async () => Response.json({ error: 'offline fixture' }, { status: 401 }));
    const { WorkoutApp } = await import('./workout-app.js');
    app = new WorkoutApp(emptyState(), { id: 'test-account', email: 'test@example.com' }, 'test-workouts');
    await new Promise(resolve => setImmediate(resolve));
});
beforeEach(() => { app.state = emptyState(); app.page = 'workout'; app.modal.close(); app.draw(); });
afterEach(() => { app.state.session = null; app.restTimer.refresh(); });
after(() => { mock.restoreAll(); mock.timers.reset(); dom.window.close(); });
test('starts a workout, adds an exercise, validates and completes sets, and saves history', () => {
    click('[data-act="new"]');
    click('[data-act="exercise"]');
    click('[data-name="Squat"]');
    assert.equal(app.state.session?.ex[0].name, 'Squat');
    const reps = dom.window.document.querySelector<HTMLInputElement>('[data-field="reps"]')!;
    reps.value = '8';
    reps.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    click('[data-act="check"]');
    assert.equal(app.state.session?.ex[0].sets[0].done, true);
    assert.equal(reps.disabled, true);
    assert.ok(app.state.session!.rest > Date.now());
    click('[data-act="finish"]');
    click('#confirm');
    assert.equal(app.state.session, null);
    assert.equal(app.state.logs[0].ex[0].sets[0].reps, '8');
    click('#history');
    assert.match(dom.window.document.querySelector('#main')!.textContent!, /Squat/);
});
test('templates preserve set values and require confirmation to replace an active workout', () => {
    app.state.session = { title: 'Original', start: 1, rest: 0, ex: [{ name: 'Row', sets: [{ kg: 25, reps: 10, done: false }] }] };
    app.draw();
    click('[data-act="save-template"]');
    submit('#template-form');
    assert.equal(app.state.templates[0].title, 'Original');
    click('[data-act="use-template"]');
    assert.match(app.modal.textContent!, /Replace active workout/);
    const previous = app.state.session;
    click('#keep');
    assert.equal(app.state.session, previous);
    click('[data-act="use-template"]');
    click('#replace');
    assert.notEqual(app.state.session, previous);
    assert.equal(app.state.session?.ex[0].sets[0].kg, 25);
    assert.equal(app.page, 'workout');
});
test('set reordering, editing and exercise disclosure remain functional', () => {
    app.state.session = { title: 'Session', start: 1, rest: 0, ex: [{ name: 'Row', sets: [{ kg: 10, reps: 5, done: false }, { kg: 20, reps: 8, done: false }] }] };
    app.draw();
    click('[data-set="1"] [data-act="set-up"]');
    assert.equal(app.state.session.ex[0].sets[0].kg, 20);
    click('[data-set="0"] [data-act="edit-set"]');
    dom.window.document.querySelector<HTMLInputElement>('#edit-reps input')!.value = '12';
    submit('#edit-reps');
    assert.equal(app.state.session.ex[0].sets[0].reps, '12');
    click('[data-act="toggle-exercise"]');
    assert.equal(app.state.session.ex[0].collapsed, true);
    click('[data-act="expand-all"]');
    assert.equal(app.state.session.ex[0].collapsed, false);
});
test('settings persist and rest timer start, adjustment and skip still work', () => {
    app.state.session = { title: 'Session', start: 1, rest: 0, ex: [] };
    click('#settings');
    const duration = dom.window.document.querySelector<HTMLInputElement>('[name="seconds"]')!;
    duration.value = '90';
    submit('#timer-settings');
    assert.equal(app.state.timerSettings.seconds, 90);
    assert.equal(JSON.parse(localStorage.getItem('test-workouts')!).timerSettings.seconds, 90);
    app.restTimer.start();
    const deadline = app.state.session.rest;
    click('[data-rest-action="plus"]');
    assert.ok(app.state.session.rest >= deadline + 14000);
    click('[data-rest-action="primary"]');
    assert.equal(app.state.session.rest, 0);
    assert.equal(dom.window.document.querySelector<HTMLDialogElement>('#rest-timer-dialog')!.open, false);
});
