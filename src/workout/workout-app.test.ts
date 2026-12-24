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
function suggestions() {
    return Array.from(app.modal.querySelectorAll<HTMLButtonElement>('.choices button'));
}
function selectSuggestion(name: string) {
    const button = suggestions().find(choice => choice.dataset.name === name);
    assert.ok(button?.type === 'submit' && button.formNoValidate, name);
    // JSDOM does not honor formnovalidate on submit buttons.
    button.form!.dispatchEvent(new dom.window.SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: button }));
}
function addCustomExercise(name: string) {
    click('[data-act="exercise"]');
    app.modal.querySelector<HTMLInputElement>('#entry input')!.value = name;
    click('#entry .solid');
}
function enterValue(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
}
function drawWorkoutWithMultipleSets() {
    app.state.session = { title: 'Session', start: 1, rest: 0, ex: [
        { name: 'Squat', sets: [
            { kg: '10', reps: '5', done: false },
            { kg: '20', reps: '6', done: false },
            { kg: '30', reps: '7', done: true },
            { kg: '40', reps: '8', done: false },
        ] },
        { name: 'Row', sets: [{ kg: '15', reps: '9', done: false }] },
    ] };
    app.draw();
}
function setField(exerciseIndex: number, setIndex: number, field: 'kg' | 'reps') {
    const selector = `[data-ex="${exerciseIndex}"] [data-set="${setIndex}"] input[data-field="${field}"]`;
    const input = dom.window.document.querySelector<HTMLInputElement>(selector);
    assert.ok(input, selector);
    return input;
}
function assertSetValues(field: 'kg' | 'reps', expected: string[][]) {
    const rendered = expected.map((sets, exerciseIndex) => sets.map((_, setIndex) => setField(exerciseIndex, setIndex, field).value));
    const saved = JSON.parse(localStorage.getItem(app.storageKey)!) as WorkoutSnapshot;
    assert.deepEqual(rendered, expected);
    assert.deepEqual(app.state.session?.ex.map(exercise => exercise.sets.map(set => set[field])), expected);
    assert.deepEqual(saved.session?.ex.map(exercise => exercise.sets.map(set => set[field])), expected);
}
function touch(target: Element, type: string, clientX: number, clientY = 0) {
    const event = new dom.window.MouseEvent(type, { bubbles: true, clientX, clientY });
    target.dispatchEvent(Object.assign(event, { pointerType: 'touch', pointerId: 1, isPrimary: true }));
}
function moveTouch(target: Element, clientX: number, clientY: number, keepDragging: boolean) {
    touch(target, 'pointermove', clientX, clientY);
    const event = new dom.window.Event('touchmove', { bubbles: true, cancelable: true });
    target.dispatchEvent(Object.assign(event, { touches: [{ clientX, clientY }] }));
    assert.equal(event.defaultPrevented, keepDragging);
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
    selectSuggestion('Squat');
    assert.equal(app.state.session?.ex[0].name, 'Squat');
    const reps = dom.window.document.querySelector<HTMLInputElement>('[data-field="reps"]')!;
    enterValue(reps, '8');
    click('[data-act="check"]');
    assert.equal(app.state.session?.ex[0].sets[0].done, true);
    assert.equal(reps.disabled, false);
    assert.ok(app.state.session!.rest > Date.now());
    click('[data-act="finish"]');
    click('#confirm');
    assert.equal(app.state.session, null);
    assert.equal(app.state.logs[0].ex[0].sets[0].reps, '8');
    click('#history');
    assert.match(dom.window.document.querySelector('#main')!.textContent!, /Squat/);
});
test('suggestions keep the first spelling and previous sets come from the latest matching workout', () => {
    const historical = 'Landmine "Row" <strong>';
    const older = { name: historical, sets: [{ kg: 10, reps: 5, done: true }] };
    const latest = { name: ` ${historical.toUpperCase()} `, sets: [{ kg: 42, reps: 8, done: true }, { kg: 45, reps: 6, done: true }] };
    app.state.logs = [
        { title: 'Older', start: 1, end: 2, rest: 0, ex: [older] },
        { title: 'Latest', start: 3, end: 4, rest: 0, ex: [latest, older, { name: ' squat ', sets: [] }] },
    ];
    app.state.templates = [{ title: 'Template', ex: [{ name: ' ', sets: [] }, older, { name: ' Pullover ', sets: [{ kg: 20, reps: 10, done: false }] }] }];
    click('[data-act="new"]');
    click('[data-act="exercise"]');
    assert.deepEqual(suggestions().map(button => button.textContent), ['Ab Wheel', 'Bench Press', 'Squat', 'Deadlift', 'Lat Pulldown', 'Shoulder Press', 'Seated Row', 'Biceps Curl', historical, 'Pullover']);
    assert.equal(app.modal.querySelector('.choices strong'), null);
    selectSuggestion(historical);
    assert.equal(app.state.session?.ex[0].name, historical);
    assert.deepEqual(app.state.session?.ex[0].sets[0], { kg: 42, reps: 8, done: false });
    assert.deepEqual(app.nextSet(historical, 1), { kg: 45, reps: 6, done: false });
    click('[data-act="set"]');
    click('[data-act="exercise"]');
    selectSuggestion('Pullover');
    assert.deepEqual(app.state.session?.ex[1].sets[0], { kg: '', reps: '', done: false });
    assert.deepEqual(Array.from(dom.window.document.querySelectorAll('.set-stat:nth-child(2) .set-value'), value => value.textContent), ['42 kg', '45 kg', '-']);
});
test('reopening suggestions reflects saved workouts and template additions and deletions', () => {
    click('[data-act="new"]');
    addCustomExercise('Lateral raise');
    enterValue(setField(0, 0, 'reps'), '8');
    click('[data-act="check"]');
    click('[data-act="finish"]');
    click('#confirm');
    click('[data-act="new"]');
    addCustomExercise('Reverse fly');
    click('[data-act="save-template"]');
    submit('#template-form');
    click('#active');
    click('[data-act="exercise"]');
    assert.deepEqual(suggestions().slice(-2).map(button => button.dataset.name), ['Lateral raise', 'Reverse fly']);
    app.modal.close();
    click('#templates');
    click('[data-act="delete-template"]');
    click('#delete-template');
    click('#active');
    click('[data-act="exercise"]');
    assert.equal(suggestions().at(-1)?.dataset.name, 'Lateral raise');
});
test('restores the active exercise for the same workout session', () => {
    app.state.session = { title: 'Session', start: 44, rest: Date.now() + 30000, ex: [
        { name: 'Squat', collapsed: true, sets: [{ kg: 50, reps: 8, done: true }] },
        { name: 'Row', collapsed: true, sets: [{ kg: 30, reps: 10, done: false }] },
    ] };
    localStorage.setItem('setbook.workout.resume.test-account', JSON.stringify({ start: 44, exercise: 1 }));
    app.restoreResumeExercise();
    app.draw();
    assert.equal(app.state.session.ex[1].collapsed, false);
    assert.equal(dom.window.document.querySelector('[data-ex="1"] .exercise-details')?.hasAttribute('hidden'), false);
});
test('completed sets accept valid inline edits and retain completion', () => {
    const deadline = Date.now() + 30000;
    app.state.session = { title: 'Session', start: 1, rest: deadline, ex: [{ name: 'Row', sets: [{ kg: 40, reps: 8, done: true }] }] };
    app.draw();
    const completedReps = dom.window.document.querySelector<HTMLInputElement>('[data-field="reps"]')!;
    const completedWeight = dom.window.document.querySelector<HTMLInputElement>('[data-field="kg"]')!;
    assert.equal(completedReps.disabled, false);
    assert.equal(completedWeight.disabled, false);
    enterValue(completedReps, '');
    completedReps.dispatchEvent(new dom.window.Event('focusout', { bubbles: true }));
    assert.equal(completedReps.value, '8');
    enterValue(completedReps, '9');
    enterValue(completedWeight, '42.5');
    assert.equal(app.state.session?.ex[0].sets[0].done, true);
    assert.equal(app.state.session!.rest, deadline);
    click('[data-act="finish"]');
    click('#confirm');
    assert.equal(app.state.session, null);
    assert.equal(app.state.logs[0].ex[0].sets[0].reps, '9');
    assert.equal(app.state.logs[0].ex[0].sets[0].kg, '42.5');
});
test('unfinished weight edits update sets above and below while retaining focus', () => {
    drawWorkoutWithMultipleSets();
    const weight = setField(0, 1, 'kg');
    weight.focus();
    enterValue(weight, '27.5');
    assertSetValues('kg', [['27.5', '27.5', '30', '27.5'], ['15']]);
    enterValue(weight, '0');
    assertSetValues('kg', [['0', '0', '30', '0'], ['15']]);
    enterValue(weight, '');
    assertSetValues('kg', [['', '', '30', ''], ['15']]);
    assertSetValues('reps', [['5', '6', '7', '8'], ['9']]);
    assert.equal(dom.window.document.activeElement, weight);
});
test('completed weight edits and unfinished rep edits stay on the edited set', () => {
    drawWorkoutWithMultipleSets();
    enterValue(setField(0, 2, 'kg'), '35');
    assertSetValues('kg', [['10', '20', '35', '40'], ['15']]);
    enterValue(setField(0, 2, 'kg'), '');
    assertSetValues('kg', [['10', '20', '', '40'], ['15']]);
    enterValue(setField(0, 1, 'reps'), '12');
    assertSetValues('reps', [['5', '12', '7', '8'], ['9']]);
    assertSetValues('kg', [['10', '20', '', '40'], ['15']]);
});
test('invalid or incomplete weight input stays on the edited set', () => {
    drawWorkoutWithMultipleSets();
    const weight = setField(0, 1, 'kg');
    enterValue(weight, '-1');
    assert.equal(weight.validity.rangeUnderflow, true);
    assertSetValues('kg', [['10', '-1', '30', '40'], ['15']]);
    // JSDOM sanitizes incomplete numbers to empty without reporting badInput.
    Object.defineProperty(weight, 'validity', { value: { badInput: true, valid: false } });
    enterValue(weight, '-');
    assertSetValues('kg', [['10', '', '30', '40'], ['15']]);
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
test('sets display labels above their values and can be removed', () => {
    app.state.session = { title: 'Session', start: 1, rest: 0, ex: [{ name: 'Row', sets: [{ kg: 10, reps: 5, done: false }, { kg: 20, reps: 8, done: false }] }] };
    app.state.logs = [{ title: 'Previous', start: 0, end: 1, rest: 0, ex: [{ name: 'Row', sets: [{ kg: 56, reps: 8, done: true }] }] }];
    app.draw();
    const row = dom.window.document.querySelector('[data-set="0"]')!;
    const content = row.querySelector('.set-row-content')!;
    assert.deepEqual(Array.from(content.children).slice(0, 4).map(column => column.firstElementChild?.textContent), ['Set', 'Previous', 'Weight (kg)', 'Reps']);
    assert.deepEqual(Array.from(content.querySelectorAll('.set-value'), value => value.textContent), ['1', '56 kg']);
    assert.equal(dom.window.document.querySelector('[data-set="1"] .set-stat:nth-child(2) .set-value')?.textContent, '-');
    assert.equal(row.querySelector('.reorder-button'), null);
    assert.equal(row.querySelector('[data-act="edit-set"]'), null);
    click('[data-set="0"] [data-act="remove-set"]');
    click('#remove-set');
    assert.equal(app.state.session.ex[0].sets.length, 1);
    assert.equal(app.state.session.ex[0].sets[0].kg, 20);
    click('[data-act="toggle-exercise"]');
    assert.equal(app.state.session.ex[0].collapsed, true);
    click('[data-act="expand-all"]');
    assert.equal(app.state.session.ex[0].collapsed, false);
});
test('a delete swipe survives vertical drift and still allows vertical scrolling', () => {
    app.state.session = { title: 'Session', start: 1, rest: 0, ex: [{ name: 'Row', sets: [{ kg: 10, reps: 5, done: false }] }] };
    app.draw();
    const row = dom.window.document.querySelector<HTMLElement>('.set-row')!;
    const button = row.querySelector('.remove-set')!;
    Object.defineProperty(button, 'offsetWidth', { value: 88 });
    row.setPointerCapture = () => {};
    touch(row, 'pointerdown', 150);
    moveTouch(row, 140, 55, false);
    touch(row, 'pointerup', 140, 55);
    const reps = row.querySelector('[data-field="reps"]')!;
    touch(reps, 'pointerdown', 150);
    moveTouch(reps, 140, -11, true);
    touch(reps, 'lostpointercapture', 140, -11);
    moveTouch(row, 95, -65, true);
    touch(row, 'pointerup', 95, -65);
    assert.equal(row.hasAttribute('data-swipe-open'), true);
    touch(button, 'pointerdown', 95);
    touch(row, 'pointermove', 150);
    touch(row, 'pointerup', 150);
    assert.equal(row.hasAttribute('data-swipe-open'), false);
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
