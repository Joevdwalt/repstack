import assert from 'node:assert/strict';

// Run against an isolated local Pages server after applying local migrations.
// Never creates test accounts on the production deployment.
const base = process.env.REPSTACK_TEST_URL ?? 'http://127.0.0.1:8799';
const target = new URL(base);
assert.ok(['127.0.0.1', 'localhost'].includes(target.hostname), 'Authentication tests require a local server');
const suffix = crypto.randomUUID();
const address = () => `127.1.${crypto.getRandomValues(new Uint8Array(1))[0]}.${crypto.getRandomValues(new Uint8Array(1))[0]}`;
const clientIp = address();
const limitedIp = address();
const password = 'a long test password 123!';
let count = 0;
async function call(path, status, { method = 'GET', cookie, data, account, origin = base, ip = clientIp } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      Origin: origin, 'CF-Connecting-IP': ip,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(account ? { 'X-Repstack-Account': account } : {}),
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(body)}`);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  count++;
  return { body, cookie: response.headers.get('Set-Cookie')?.split(';')[0], response };
}

await call('/api/auth/session', 401);
await call('/api/workouts', 401);
await call('/api/auth/signup', 405);
await call('/api/auth/signup', 403, { method: 'POST', origin: 'https://other.example' });
await call('/api/auth/signup', 400, { method: 'POST', data: { email: 'invalid', password } });
await call('/api/auth/signup', 400, { method: 'POST', data: { email: 'valid@example.com', password: 'short' } });
const email = `test-${suffix}@example.com`;
const first = await call('/api/auth/signup', 201, { method: 'POST', data: { email: email.toUpperCase(), password } });
assert.equal(first.body.user.email, email);
assert.deepEqual(Object.keys(first.body.user).sort(), ['email', 'id']);
assert.match(first.response.headers.get('Set-Cookie'), /HttpOnly; SameSite=Strict/);
assert.match(first.response.headers.get('Set-Cookie'), /Max-Age=2592000/);
const account = first.body.user.id;
const cookie = first.cookie;
await call('/api/auth/session', 200, { cookie });
await call('/api/auth/signup', 409, { method: 'POST', data: { email, password } });
const wrong = await call('/api/auth/login', 401, { method: 'POST', data: { email, password: 'a different long password' } });
const unknown = await call('/api/auth/login', 401, { method: 'POST', data: { email: `missing-${suffix}@example.com`, password } });
assert.deepEqual(wrong.body, unknown.body);
await call('/api/workouts', 401, { cookie });
await call('/api/workouts', 404, { cookie, account });
const state = { logs: [], session: null, templates: [], timerSettings: { seconds: 120, enabled: true, trigger: 'exercise' } };
await call('/api/workouts', 403, { method: 'PUT', cookie, account, origin: 'https://other.example', data: { revision: 0, state } });
await call('/api/workouts', 200, { method: 'PUT', cookie, account, data: { revision: 0, state } });
const saved = await call('/api/workouts', 200, { cookie, account });
assert.deepEqual(saved.body, { revision: 1, state });
await call('/api/workouts', 409, { method: 'PUT', cookie, account, data: { revision: 0, state } });
const second = await call('/api/auth/signup', 201, { method: 'POST', data: { email: `other-${suffix}@example.com`, password } });
await call('/api/workouts', 401, { cookie: second.cookie, account });
await call('/api/workouts', 401, { method: 'PUT', cookie: second.cookie, account, data: { revision: 0, state } });
await call('/api/workouts', 404, { cookie: second.cookie, account: second.body.user.id });
await call('/api/auth/logout', 403, { method: 'POST', cookie, origin: 'https://other.example' });
const logout = await call('/api/auth/logout', 200, { method: 'POST', cookie });
assert.match(logout.response.headers.get('Set-Cookie'), /Max-Age=0/);
await call('/api/auth/session', 401, { cookie });
await call('/api/workouts', 401, { cookie, account });
const login = await call('/api/auth/login', 200, { method: 'POST', data: { email, password } });
assert.notEqual(login.cookie, cookie);
assert.equal(login.body.user.id, account);
await call('/api/workouts', 200, { cookie: login.cookie, account });
// The original capability-key API stays usable for pre-account clients.
const legacyKey = 'a'.repeat(64);
const legacyResponse = await fetch(base + '/api/workouts', {
  method: 'PUT', headers: { Authorization: 'Bearer ' + legacyKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ revision: 0, state }),
});
assert.ok([200, 409].includes(legacyResponse.status));
const limitedEmail = `limited-${suffix}@example.com`;
for (let i = 0; i < 10; i++) {
  await call('/api/auth/login', 401, { method: 'POST', ip: limitedIp, data: { email: limitedEmail, password } });
}
const limited = await call('/api/auth/login', 429, { method: 'POST', ip: limitedIp, data: { email: limitedEmail, password } });
assert.equal(limited.response.headers.get('Retry-After'), '900');
console.log(`Authentication integration passed (${count} requests): signup, login, logout, CSRF, rate limits, private sync, stale tabs, and legacy keys.`);
