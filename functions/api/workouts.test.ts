import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from './workouts.js';
type Context = Parameters<typeof onRequest>[0];
function context(request: Request, env = {}): Context { return { request, env } as Context; }
test('workout route rejects unsupported methods and unavailable storage', async () => {
    const badMethod = await onRequest(context(new Request('https://example.com/api/workouts', { method: 'DELETE' })));
    assert.equal(badMethod.status, 405);
    assert.equal(badMethod.headers.get('Allow'), 'GET, PUT');
    const missingStorage = await onRequest(context(new Request('https://example.com/api/workouts')));
    assert.equal(missingStorage.status, 503);
});
test('database failures from extracted async handlers still return a safe response', async () => {
    const db = { prepare: () => { throw new Error('database failure'); } };
    const response = await onRequest(context(new Request('https://example.com/api/workouts', { headers: { Authorization: 'Bearer ' + 'a'.repeat(64) } }), { DB: db }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'Workout storage is unavailable.' });
});
