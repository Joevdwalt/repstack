import { scrypt, timingSafeEqual } from "node:crypto";
import { readJson } from "./request-body.js";
export interface AuthEnv {
    DB?: D1Database;
}
export interface Account {
    id: string;
    email: string;
    workout_key: string;
}
const SESSION_SECONDS = 60 * 60 * 24 * 30;
export function json(status: number, body: unknown, headers: Record<string, string> = {}) {
    return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
export function randomToken() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
}
export async function digest(value: string) {
    const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, "0")).join("");
}
function derive(password: string, salt: string): Promise<Uint8Array> {
    // OWASP's scrypt N=2^14, r=8, p=5 profile uses about 16 MiB of memory.
    return new Promise((resolve, reject) => {
        scrypt(password, salt, 32, { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 }, (error, key) => {
            if (error)
                reject(error);
            else
                resolve(key);
        });
    });
}
export async function hashPassword(password: string) {
    const salt = randomToken();
    const hash = await derive(password, salt);
    return `scrypt-v1$${salt}$${Array.from(hash, b => b.toString(16).padStart(2, "0")).join("")}`;
}
export async function verifyPassword(password: string, encoded: string) {
    const [version, salt, hash] = encoded.split("$");
    if (version !== "scrypt-v1" || !/^[a-f0-9]{64}$/.test(salt ?? "") || !/^[a-f0-9]{64}$/.test(hash ?? ""))
        return false;
    const expected = Uint8Array.from(hash.match(/../g)!, byte => parseInt(byte, 16));
    return timingSafeEqual(await derive(password, salt), expected);
}
function cookieName(request: Request) {
    return new URL(request.url).protocol === "https:" ? "__Host-repstack_session" : "repstack_session";
}
export function sessionToken(request: Request) {
    const cookie = request.headers.get("Cookie")?.split(";").map(value => value.trim())
        .find(value => value.startsWith(cookieName(request) + "="))?.split("=")[1];
    return cookie && /^[a-f0-9]{64}$/.test(cookie) ? cookie : null;
}
export function sessionCookie(request: Request, token: string, seconds = SESSION_SECONDS) {
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure}`;
}
export function sameOrigin(request: Request) {
    return request.headers.get("Origin") === new URL(request.url).origin &&
        request.headers.get("Sec-Fetch-Site") !== "cross-site";
}
export async function getAccount(request: Request, db: D1Database): Promise<Account | null> {
    const token = sessionToken(request);
    if (!token)
        return null;
    return db.prepare(`SELECT users.id, users.email, users.workout_key FROM sessions
    JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?`)
        .bind(await digest(token), Date.now()).first<Account>();
}
export async function createSession(request: Request, db: D1Database, userId: string) {
    const token = randomToken();
    const oldToken = sessionToken(request);
    await db.batch([
        db.prepare("DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?")
            .bind(Date.now(), oldToken ? await digest(oldToken) : ""),
        db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(await digest(token), userId, Date.now() + SESSION_SECONDS * 1000),
    ]);
    return sessionCookie(request, token);
}
export async function allowAttempt(db: D1Database, identifier: string, limit: number) {
    const now = Date.now();
    const bucket = await digest(identifier);
    const result = await db.prepare(`INSERT INTO auth_attempts (bucket, attempts, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET
      attempts = CASE WHEN expires_at <= ? THEN 1 ELSE attempts + 1 END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    RETURNING attempts`).bind(bucket, now + 15 * 60 * 1000, now, now).first<{
        attempts: number;
    }>();
    return Boolean(result && result.attempts <= limit);
}
export function validateCredentials(value: unknown) {
    if (!value || typeof value !== "object" || !("email" in value) || !("password" in value))
        return null;
    if (typeof value.email !== "string" || typeof value.password !== "string")
        return null;
    const email = value.email.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return null;
    if (!validPasswordLength(value.password))
        return null;
    return { email, password: value.password };
}
export async function readCredentials(request: Request) {
    if (request.headers.get("Content-Type")?.split(";")[0]?.trim() !== "application/json")
        return null;
    const body = await readJson(request, 4096);
    return "data" in body ? validateCredentials(body.data) : null;
}

function validPasswordLength(password: string) { return password.length >= 12 && password.length <= 128; }
