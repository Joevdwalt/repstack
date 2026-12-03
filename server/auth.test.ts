import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, readCredentials, sameOrigin, sessionCookie, sessionToken, validateCredentials, verifyPassword } from './auth.js';
import { readJson } from './request-body.js';
test('credentials preserve passwords and normalize email with length validation', () => {
    const password = '  secure password  ';
    assert.deepEqual(validateCredentials({ email: ' User@Example.com ', password }), { email: 'user@example.com', password });
    for (const value of [null, {}, { email: 1, password }, { email: 'bad', password }, { email: 'a@b.co', password: 'short' }, { email: 'a@b.co', password: 'a'.repeat(129) }]) {
        assert.equal(validateCredentials(value), null);
    }
});
test('bounded JSON reads reject malformed and oversized bodies', async () => {
    const request = (body: string) => new Request('https://example.com', { method: 'POST', body });
    assert.deepEqual(await readJson(request('{"value":1}'), 50), { data: { value: 1 } });
    assert.deepEqual(await readJson(request('{'), 50), { status: 400 });
    assert.deepEqual(await readJson(request('x'.repeat(51)), 50), { status: 413 });
    assert.deepEqual(await readJson(new Request('https://example.com'), 50), { status: 400 });
});
test('credentials require JSON content type', async () => {
    const body = JSON.stringify({ email: 'USER@example.com', password: 'long password 123' });
    assert.equal(await readCredentials(new Request('https://example.com', { method: 'POST', body })), null);
    const result = await readCredentials(new Request('https://example.com', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body }));
    assert.equal(result?.email, 'user@example.com');
});
test('sessions retain secure cookie policy and request origin checks', () => {
    const request = new Request('https://example.com', { headers: { Origin: 'https://example.com' } });
    const token = 'a'.repeat(64);
    assert.match(sessionCookie(request, token), /^__Host-repstack_session=.*HttpOnly; SameSite=Strict; Max-Age=2592000; Secure$/);
    assert.equal(sameOrigin(request), true);
    assert.equal(sameOrigin(new Request(request, { headers: { Origin: 'https://example.com', 'Sec-Fetch-Site': 'cross-site' } })), false);
    assert.equal(sessionToken(new Request(request, { headers: { Cookie: `other=x; __Host-repstack_session=${token}` } })), token);
    assert.equal(sessionToken(new Request(request, { headers: { Cookie: '__Host-repstack_session=invalid' } })), null);
    assert.doesNotMatch(sessionCookie(new Request('http://localhost'), token), /; Secure/);
});
test('password verification preserves the scrypt profile and rejects invalid hashes', async () => {
    const encoded = await hashPassword('long password 123');
    assert.match(encoded, /^scrypt-v1\$[a-f0-9]{64}\$[a-f0-9]{64}$/);
    assert.equal(await verifyPassword('long password 123', encoded), true);
    assert.equal(await verifyPassword('wrong password 123', encoded), false);
    assert.equal(await verifyPassword('long password 123', 'invalid'), false);
});
