import { requireElement } from "../shared/elements.js";

export interface User { id: string; email: string }

export async function requireAccount(start: (user: User, importLocal: boolean) => void) {
  const main = requireElement("#main", HTMLElement);
  const dock = requireElement(".dock", HTMLElement);
  dock.hidden = true;
  main.innerHTML = '<section class="card auth-card"><p role="status">Checking your account…</p></section>';
  function enter(user: User, importLocal = false) {
    dock.hidden = false;
    start(user, importLocal);
  }
  let signup = false;
  let busy = false;
  function render(message = "") {
    main.innerHTML = `<section class="card auth-card">
      <h1>${signup ? "Create your account" : "Welcome to Repstack"}</h1>
      <p>${signup ? "Save your workouts and pick up on another device." : "Sign in to your workout log."}</p>
      <form id="account-form">
        <label>Email<input name="email" type="email" autocomplete="username" maxlength="254" required></label>
        <label>Password<input name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" minlength="12" maxlength="128" required></label>
        ${signup ? '<p>Use at least 12 characters. Email verification and password reset are not available yet, so save your password.</p><label class="switch"><input name="import" type="checkbox"> Import the workouts previously saved on this device</label>' : ""}
        <p id="auth-status" role="status" aria-live="polite"></p>
        <button class="solid" type="submit">${signup ? "Create account" : "Sign in"}</button>
      </form>
      <button type="button" class="quiet" id="auth-switch">${signup ? "Already have an account? Sign in" : "New here? Create an account"}</button>
    </section>`;
    const status = requireElement("#auth-status", HTMLElement);
    status.textContent = message;
    const form = requireElement("#account-form", HTMLFormElement);
    requireElement("#auth-switch", HTMLButtonElement).onclick = () => { if (!busy) { signup = !signup; render(); } };
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      form.querySelectorAll("button, input").forEach(element => { (element as HTMLInputElement).disabled = true; });
      status.textContent = signup ? "Creating your account…" : "Signing in…";
      try {
        const response = await fetch(`/api/auth/${signup ? "signup" : "login"}`, {
          method: "POST", credentials: "same-origin", redirect: "error",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: requireElement('input[name="email"]', HTMLInputElement, form).value,
            password: requireElement('input[name="password"]', HTMLInputElement, form).value,
          }),
        });
        const body = await response.json() as { user?: User; error?: string };
        if (!response.ok || !body.user) throw new Error(body.error ?? "Could not sign in. Please try again.");
        const importLocal = signup && Boolean(form.querySelector<HTMLInputElement>('input[name="import"]')?.checked);
        enter(body.user, importLocal);
      } catch (error) {
        status.textContent = error instanceof TypeError ? "Could not connect. Check your connection and try again." : error instanceof Error ? error.message : "Could not sign in.";
      } finally {
        busy = false;
        form.querySelectorAll("button, input").forEach(element => { (element as HTMLInputElement).disabled = false; });
      }
    };
  }
  try {
    const response = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store", redirect: "error" });
    if (response.ok) {
      const body = await response.json() as { user: User };
      enter(body.user);
      return;
    }
    render(response.status === 401 ? "" : "Accounts are temporarily unavailable. Please try again.");
  } catch { render("Could not connect. Check your connection and try again."); }
}
