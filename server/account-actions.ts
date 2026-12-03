import { allowAttempt, createSession, digest, getAccount, hashPassword, json, randomToken, readCredentials, sessionCookie, sessionToken, verifyPassword } from './auth.js';
type Credentials = {
    email: string;
    password: string;
};
type UserRow = {
    id: string;
    email: string;
    password_hash: string;
};
const rateLimited = () => json(429, { error: 'Too many attempts. Try again in 15 minutes.' }, { 'Retry-After': '900' });
async function signup(db: D1Database, credentials: Credentials): Promise<UserRow | Response> {
    const { email, password } = credentials;
    const passwordHash = await hashPassword(password);
    const id = crypto.randomUUID();
    const inserted = await db.prepare(`INSERT INTO users (id, email, password_hash, workout_key, created_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`)
        .bind(id, email, passwordHash, randomToken(), Date.now()).run();
    return inserted.meta.changes === 1 ? { id, email, password_hash: passwordHash }
        : json(409, { error: 'Could not create this account. Try signing in instead.' });
}
async function login(db: D1Database, credentials: Credentials): Promise<UserRow | Response> {
    const user = await db.prepare('SELECT id, email, password_hash FROM users WHERE email = ?')
        .bind(credentials.email).first<UserRow>();
    // Spend the same hashing work for unknown email addresses.
    const dummy = 'scrypt-v1$' + '0'.repeat(64) + '$' + '0'.repeat(64);
    const valid = await verifyPassword(credentials.password, user?.password_hash ?? dummy);
    return user && valid ? user : json(401, { error: 'Email or password is incorrect.' });
}
async function authenticate(request: Request, db: D1Database, action: string) {
    if (!await allowAttempt(db, 'ip:' + (request.headers.get('CF-Connecting-IP') ?? 'local'), 30))
        return rateLimited();
    const credentials = await readCredentials(request);
    if (!credentials)
        return json(400, { error: 'Enter a valid email and a password between 12 and 128 characters.' });
    if (!await allowAttempt(db, 'email:' + credentials.email, 10))
        return rateLimited();
    const user = await (action === 'signup' ? signup(db, credentials) : login(db, credentials));
    if (user instanceof Response)
        return user;
    await db.prepare('DELETE FROM auth_attempts WHERE expires_at <= ?').bind(Date.now()).run();
    return json(action === 'signup' ? 201 : 200, { user: { id: user.id, email: user.email } }, {
        'Set-Cookie': await createSession(request, db, user.id),
    });
}
export async function accountAction(request: Request, db: D1Database, action: string) {
    if (action === 'session') {
        const user = await getAccount(request, db);
        return user ? json(200, { user: { id: user.id, email: user.email } }) : json(401, { error: 'Please sign in.' });
    }
    if (action === 'logout') {
        const token = sessionToken(request);
        if (token)
            await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
        return json(200, { ok: true }, { 'Set-Cookie': sessionCookie(request, '', 0) });
    }
    return authenticate(request, db, action);
}
