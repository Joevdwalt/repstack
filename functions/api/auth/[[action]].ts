import {
  type AuthEnv, allowAttempt, createSession, digest, getAccount, hashPassword, json,
  randomToken, readCredentials, sameOrigin, sessionCookie, sessionToken, verifyPassword,
} from "../../../server/auth.js";

export const onRequest: PagesFunction<AuthEnv> = async ({ request, env, params }) => {
  const action = Array.isArray(params.action) ? params.action.join("/") : params.action;
  if (!["session", "login", "signup", "logout"].includes(action ?? "")) return json(404, { error: "Not found." });
  const method = action === "session" ? "GET" : "POST";
  if (request.method !== method) return json(405, { error: "Method not allowed." }, { Allow: method });
  if (method === "POST" && !sameOrigin(request)) return json(403, { error: "Please sign in from Repstack." });
  if (!env.DB) return json(503, { error: "Accounts are temporarily unavailable." });
  const db = env.DB;
  try {
    if (action === "session") {
      const user = await getAccount(request, db);
      return user ? json(200, { user: { id: user.id, email: user.email } }) : json(401, { error: "Please sign in." });
    }
    if (action === "logout") {
      const token = sessionToken(request);
      if (token) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await digest(token)).run();
      return json(200, { ok: true }, { "Set-Cookie": sessionCookie(request, "", 0) });
    }
    if (!await allowAttempt(db, "ip:" + (request.headers.get("CF-Connecting-IP") ?? "local"), 30)) {
      return json(429, { error: "Too many attempts. Try again in 15 minutes." }, { "Retry-After": "900" });
    }
    const credentials = await readCredentials(request);
    if (!credentials) return json(400, { error: "Enter a valid email and a password between 12 and 128 characters." });
    const { email, password } = credentials;
    if (!await allowAttempt(db, "email:" + email, 10)) {
      return json(429, { error: "Too many attempts. Try again in 15 minutes." }, { "Retry-After": "900" });
    }
    let user: { id: string; email: string; password_hash: string } | null;
    if (action === "signup") {
      const passwordHash = await hashPassword(password);
      const id = crypto.randomUUID();
      const inserted = await db.prepare(`INSERT INTO users (id, email, password_hash, workout_key, created_at)
        VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`)
        .bind(id, email, passwordHash, randomToken(), Date.now()).run();
      if (inserted.meta.changes !== 1) return json(409, { error: "Could not create this account. Try signing in instead." });
      user = { id, email, password_hash: passwordHash };
    } else {
      user = await db.prepare("SELECT id, email, password_hash FROM users WHERE email = ?").bind(email)
        .first<{ id: string; email: string; password_hash: string }>();
      // Spend the same password-hashing work for unknown email addresses.
      const dummy = "scrypt-v1$" + "0".repeat(64) + "$" + "0".repeat(64);
      const valid = await verifyPassword(password, user?.password_hash ?? dummy);
      if (!user || !valid) return json(401, { error: "Email or password is incorrect." });
    }
    await db.prepare("DELETE FROM auth_attempts WHERE expires_at <= ?").bind(Date.now()).run();
    return json(action === "signup" ? 201 : 200, { user: { id: user.id, email: user.email } }, {
      "Set-Cookie": await createSession(request, db, user.id),
    });
  } catch (error) {
    console.error("Account request failed", error instanceof Error ? error.message : "Unknown error");
    return json(503, { error: "Accounts are temporarily unavailable. Please try again." });
  }
};
