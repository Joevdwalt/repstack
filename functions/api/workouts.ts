import { isSyncSnapshot, type SyncRevision, type SyncSnapshot } from "../../src/shared/workouts.js";
import { getAccount, sameOrigin } from "../../server/auth.js";

interface Env {
  DB?: D1Database;
}

interface WorkoutRow {
  revision: number;
  snapshot: string;
}

const MAX_BYTES = 1024 * 1024;

function reply(status: number, body: SyncRevision | SyncSnapshot | { error: string }) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readBody(request: Request): Promise<{ status: 400 | 413 } | { data: unknown }> {
  const reader = request.body?.getReader();
  if (!reader) return { status: 400 };
  const bytes = new Uint8Array(MAX_BYTES);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > MAX_BYTES) {
        await reader.cancel();
        return { status: 413 };
      }
      bytes.set(value, length);
      length += value.length;
    }
    return { data: JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))) };
  } catch {
    return { status: 400 };
  }
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (!["GET", "PUT"].includes(request.method)) {
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET, PUT", "Cache-Control": "no-store" },
    });
  }

  if (!env.DB) return reply(503, { error: "Workout storage is unavailable." });

  try {
    // Keep existing sync keys working while account sessions use a private server-side key.
    const legacyKey = request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
    const account = legacyKey ? null : await getAccount(request, env.DB);
    const key = legacyKey ?? account?.workout_key;
    if (!key) return reply(401, { error: "Please sign in." });
    // An older tab must never upload one account's local data into a newer session.
    if (account && request.headers.get("X-Repstack-Account") !== account.id) {
      return reply(401, { error: "Your account changed. Reload to sign in again." });
    }
    if (account && request.method === "PUT" && !sameOrigin(request)) return reply(403, { error: "Invalid request origin." });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key.toLowerCase()));
    const keyHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    if (request.method === "GET") {
      const row = await env.DB.prepare(
        "SELECT revision, snapshot FROM workout_sync WHERE key_hash = ?"
      ).bind(keyHash).first<WorkoutRow>();
      if (!row) return reply(404, { error: "No workouts found for this sync key." });
      const snapshot = { revision: row.revision, state: JSON.parse(row.snapshot) as unknown };
      if (!isSyncSnapshot(snapshot)) return reply(503, { error: "Workout storage is unavailable." });
      return reply(200, snapshot);
    }

    const body = await readBody(request);
    if ("status" in body) {
      return reply(body.status, { error: body.status === 413 ? "Workout data is too large." : "Invalid JSON." });
    }
    if (!isSyncSnapshot(body.data, 0)) {
      return reply(400, { error: "Invalid workout data." });
    }

    const { revision, state } = body.data;
    const snapshot = JSON.stringify(state);
    const result = revision === 0
      ? await env.DB.prepare(
          "INSERT INTO workout_sync (key_hash, revision, snapshot) VALUES (?, 1, ?) ON CONFLICT DO NOTHING"
        ).bind(keyHash, snapshot).run()
      : await env.DB.prepare(
          "UPDATE workout_sync SET revision = revision + 1, snapshot = ? WHERE key_hash = ? AND revision = ?"
        ).bind(snapshot, keyHash, revision).run();

    return result.meta.changes === 1
      ? reply(200, { revision: revision + 1 })
      : reply(409, { error: "The saved workout data has changed." });
  } catch {
    return reply(503, { error: "Workout storage is unavailable." });
  }
};
