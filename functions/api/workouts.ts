import { digest, getAccount, sameOrigin, type Account } from "../../server/auth.js";
import { readJson } from "../../server/request-body.js";
import { isSyncSnapshot, type SyncRevision, type SyncSnapshot } from "../../src/shared/workouts.js";
interface Env {
    DB?: D1Database;
}
interface WorkoutRow {
    revision: number;
    snapshot: string;
}
const MAX_BYTES = 1024 * 1024;
function reply(status: number, body: SyncRevision | SyncSnapshot | {
    error: string;
}) {
    return Response.json(body, {
        status,
        headers: { "Cache-Control": "no-store" },
    });
}
export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
    if (!["GET", "PUT"].includes(request.method)) {
        return new Response(null, {
            status: 405,
            headers: { Allow: "GET, PUT", "Cache-Control": "no-store" },
        });
    }
    if (!env.DB)
        return reply(503, { error: "Workout storage is unavailable." });
    try {
        // Keep existing sync keys working while account sessions use a private server-side key.
        const legacyKey = legacyWorkoutKey(request);
        const account = legacyKey ? null : await getAccount(request, env.DB);
        const key = legacyKey ?? account?.workout_key;
        if (!key)
            return reply(401, { error: "Please sign in." });
        const invalid = validateAccount(request, account);
        if (invalid) return invalid;
        const keyHash = await digest(key.toLowerCase());
        return await (request.method === "GET" ? getWorkout(env.DB, keyHash) : putWorkout(request, env.DB, keyHash));
    }
    catch {
        return reply(503, { error: "Workout storage is unavailable." });
    }
};
async function getWorkout(db: D1Database, keyHash: string) {
    const row = await db.prepare("SELECT revision, snapshot FROM workout_sync WHERE key_hash = ?").bind(keyHash).first<WorkoutRow>();
    if (!row)
        return reply(404, { error: "No workouts found for this sync key." });
    const snapshot = { revision: row.revision, state: JSON.parse(row.snapshot) as unknown };
    if (!isSyncSnapshot(snapshot))
        return reply(503, { error: "Workout storage is unavailable." });
    return reply(200, snapshot);
}
async function putWorkout(request: Request, db: D1Database, keyHash: string) {
    const body = await readJson(request, MAX_BYTES);
    if ("status" in body) {
        return reply(body.status, { error: body.status === 413 ? "Workout data is too large." : "Invalid JSON." });
    }
    if (!isSyncSnapshot(body.data, 0)) {
        return reply(400, { error: "Invalid workout data." });
    }
    const { revision, state } = body.data;
    const snapshot = JSON.stringify(state);
    const result = revision === 0
        ? await db.prepare("INSERT INTO workout_sync (key_hash, revision, snapshot) VALUES (?, 1, ?) ON CONFLICT DO NOTHING").bind(keyHash, snapshot).run()
        : await db.prepare("UPDATE workout_sync SET revision = revision + 1, snapshot = ? WHERE key_hash = ? AND revision = ?").bind(snapshot, keyHash, revision).run();
    return result.meta.changes === 1
        ? reply(200, { revision: revision + 1 })
        : reply(409, { error: "The saved workout data has changed." });
}

function validateAccount(request: Request, account: Account | null) {
        // An older tab must never upload one account's local data into a newer session.
        if (account && request.headers.get("X-Repstack-Account") !== account.id) {
            return reply(401, { error: "Your account changed. Reload to sign in again." });
        }
        if (account && request.method === "PUT" && !sameOrigin(request))
            return reply(403, { error: "Invalid request origin." });

return null;
}

function legacyWorkoutKey(request: Request) { return request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1]; }
