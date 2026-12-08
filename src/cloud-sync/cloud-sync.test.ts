import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import test, { afterEach, beforeEach, mock } from 'node:test';
import type { WorkoutSnapshot } from '../shared/workouts.js';
import { createCloudSync } from './cloud-sync.js';
let dom: JSDOM;
let state: WorkoutSnapshot;
function snapshot(title: string): WorkoutSnapshot {
    return { logs: [], templates: [], session: { title, start: 1, rest: 0, ex: [] }, timerSettings: { seconds: 120, enabled: true, trigger: 'exercise' } };
}
function createSync() {
    localStorage.setItem('setbook.cloud-sync.account.user', JSON.stringify({ revision: 1, pending: true }));
    const sync = createCloudSync({ id: 'user', email: 'test@example.com' }, () => structuredClone(state), remote => { state = remote; });
    sync.render();
    return sync;
}
function click(selector: string) { dom.window.document.querySelector<HTMLButtonElement>(selector)!.click(); }
async function settle() { await new Promise(resolve => setImmediate(resolve)); }
beforeEach(() => {
    dom = new JSDOM('<section id="cloud-sync"></section>', { url: 'http://localhost' });
    const globals = dom.window as unknown as Record<string, unknown>;
    for (const key of ['window', 'document', 'localStorage', 'HTMLElement', 'HTMLButtonElement'])
        Object.defineProperty(globalThis, key, { value: globals[key], configurable: true });
    state = snapshot('Local');
});
afterEach(() => { mock.restoreAll(); dom.window.close(); });
test('cloud conflicts require explicit confirmation before replacing local data', async () => {
    const remote = snapshot('Remote');
    mock.method(globalThis, 'fetch', async (input: string | URL | Request) => String(input).includes('/api/auth/session') ? Response.json({ user: { id: 'user' } }) : Response.json({ revision: 2, state: remote }));
    const confirm = mock.method(dom.window, 'confirm', () => false);
    const sync = createSync();
    await sync.sync();
    sync.render();
    assert.equal(dom.window.document.querySelector<HTMLElement>('#cloud-conflict')!.hidden, false);
    click('#cloud-use-remote');
    assert.equal(state.session?.title, 'Local');
    confirm.mock.mockImplementation(() => true);
    click('#cloud-use-remote');
    assert.equal(state.session?.title, 'Remote');
    assert.equal(JSON.parse(localStorage.getItem('setbook.cloud-sync.account.user')!).pending, false);
    assert.equal(dom.window.document.querySelector<HTMLElement>('#cloud-conflict')!.hidden, true);
});
test('choosing local data uploads against the confirmed remote revision', async () => {
    const uploads: {
        revision: number;
        state: WorkoutSnapshot;
    }[] = [];
    mock.method(globalThis, 'fetch', async (_input: string | URL | Request, init?: RequestInit) => {
        if (String(_input).includes('/api/auth/session'))
            return Response.json({ user: { id: 'user' } });
        if (init?.method === 'PUT') {
            uploads.push(JSON.parse(String(init.body)));
            return Response.json({ revision: 3 });
        }
        return Response.json({ revision: 2, state: snapshot('Remote') });
    });
    mock.method(dom.window, 'confirm', () => true);
    const sync = createSync();
    await sync.sync();
    sync.render();
    click('#cloud-use-local');
    await settle();
    assert.equal(uploads.length, 1);
    assert.equal(uploads[0].revision, 2);
    assert.equal(uploads[0].state.session?.title, 'Local');
    assert.equal(JSON.parse(localStorage.getItem('setbook.cloud-sync.account.user')!).revision, 3);
});
test('expired sessions and failed sign-out keep isolated local data and re-enable controls', async () => {
    mock.method(globalThis, 'fetch', async () => Response.json({ error: 'expired' }, { status: 401 }));
    localStorage.setItem('setbook.workouts.account.user', JSON.stringify(state));
    const sync = createSync();
    await sync.sync();
    sync.render();
    assert.match(dom.window.document.querySelector('[role="status"]')!.textContent!, /session expired/);
    click('#account-logout');
    await settle();
    assert.ok(localStorage.getItem('setbook.workouts.account.user'));
    assert.match(dom.window.document.querySelector('[role="status"]')!.textContent!, /Could not sign out/);
    assert.equal(dom.window.document.querySelector<HTMLButtonElement>('#account-logout')!.disabled, false);
});
