import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

test('opens the last account local copy when the session check is offline', async () => {
    const dom = new JSDOM('<nav class="dock"></nav><main id="main"></main>', { url: 'http://localhost' });
    const values = dom.window as unknown as Record<string, unknown>;
    for (const key of ['window', 'document', 'localStorage', 'HTMLElement', 'HTMLFormElement', 'HTMLInputElement', 'HTMLButtonElement'])
        Object.defineProperty(globalThis, key, { value: values[key], configurable: true });
    localStorage.setItem('repstack.offline-user', JSON.stringify({ id: 'account-1', email: 'lifter@example.com' }));
    mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
    const start = mock.fn();
    const { requireAccount } = await import('./auth.js');
    await requireAccount(start);
    assert.equal(start.mock.calls.length, 1);
    assert.deepEqual(start.mock.calls[0].arguments[0], { id: 'account-1', email: 'lifter@example.com' });
    assert.equal(dom.window.document.querySelector<HTMLElement>('.dock')?.hidden, false);
    mock.restoreAll();
    dom.window.close();
});
