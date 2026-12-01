const MAX_BYTES = 1024 * 1024;

function reply(status, body) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isNumberInput(value) {
  return typeof value === "string" || Number.isFinite(value);
}

function isRoutine(value) {
  return typeof value?.title === "string" && Array.isArray(value.ex) &&
    value.ex.every(exercise => typeof exercise?.name === "string" &&
      Array.isArray(exercise.sets) &&
      exercise.sets.every(set => set && isNumberInput(set.kg) &&
        isNumberInput(set.reps) && typeof set.done === "boolean"));
}

function isSession(value) {
  return isRoutine(value) && Number.isFinite(value.start) && Number.isFinite(value.rest);
}

function isSnapshot(state) {
  const timer = state?.timerSettings;
  return Array.isArray(state?.logs) &&
    state.logs.every(log => isSession(log) && Number.isFinite(log.end)) &&
    (state.session === null || isSession(state.session)) &&
    Array.isArray(state.templates) && state.templates.every(isRoutine) &&
    Number.isSafeInteger(timer?.seconds) && timer.seconds > 0 &&
    typeof timer.enabled === "boolean" && ["set", "exercise"].includes(timer.trigger);
}

async function readBody(request) {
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

export async function onRequest({ request, env }) {
  if (!["GET", "PUT"].includes(request.method)) {
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET, PUT", "Cache-Control": "no-store" },
    });
  }

  const key = request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!key) return reply(401, { error: "A valid sync key is required." });
  if (!env.DB) return reply(503, { error: "Workout storage is unavailable." });

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key.toLowerCase()));
  const keyHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");

  try {
    if (request.method === "GET") {
      const row = await env.DB.prepare(
        "SELECT revision, snapshot FROM workout_sync WHERE key_hash = ?"
      ).bind(keyHash).first();
      return row
        ? reply(200, { revision: row.revision, state: JSON.parse(row.snapshot) })
        : reply(404, { error: "No workouts found for this sync key." });
    }

    const { status, data } = await readBody(request);
    if (status) return reply(status, { error: status === 413 ? "Workout data is too large." : "Invalid JSON." });
    const { revision, state } = data ?? {};
    if (!Number.isSafeInteger(revision) || revision < 0 || !isSnapshot(state)) {
      return reply(400, { error: "Invalid workout data." });
    }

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
}
