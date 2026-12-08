import { requireElement } from '../shared/elements.js';
export interface User {
    id: string;
    email: string;
}
const OFFLINE_USER_KEY = 'repstack.offline-user';
class AccountScreen {
    main = requireElement('#main', HTMLElement);
    dock = requireElement('.dock', HTMLElement);
    signup = false;
    busy = false;
    constructor(private start: (user: User, importLocal: boolean) => void) {
        this.dock.hidden = true;
        this.main.innerHTML = '<section class="card auth-card"><p role="status">Checking your account…</p></section>';
    }
    enter(user: User, importLocal = false) {
        localStorage.setItem(OFFLINE_USER_KEY, JSON.stringify(user));
        this.dock.hidden = false;
        this.start(user, importLocal);
    }
    async check() {
        try {
            const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store', redirect: 'error' });
            if (response.ok) {
                const body = await response.json() as {
                    user: User;
                };
                this.enter(body.user);
                return;
            }
            this.render(response.status === 401 ? '' : 'Accounts are temporarily unavailable. Please try again.');
        }
        catch {
            const saved = readOfflineUser();
            if (saved) {
                this.enter(saved);
                return;
            }
            this.render('Could not connect. Sign in online once to enable offline workouts.');
        }
    }
    async credentials(form: HTMLFormElement) {
        const response = await fetch(`/api/auth/${this.signup ? 'signup' : 'login'}`, {
            method: 'POST', credentials: 'same-origin', redirect: 'error', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: requireElement('input[name="email"]', HTMLInputElement, form).value,
                password: requireElement('input[name="password"]', HTMLInputElement, form).value,
            }),
        });
        const body = await response.json() as {
            user?: User;
            error?: string;
        };
        if (!response.ok || !body.user)
            throw new Error(body.error ?? 'Could not sign in. Please try again.');
        return body.user;
    }
    submit = async (event: SubmitEvent) => {
        event.preventDefault();
        if (this.busy)
            return;
        const form = requireElement('#account-form', HTMLFormElement);
        const status = requireElement('#auth-status', HTMLElement);
        this.busy = true;
        this.disable(form, true);
        status.textContent = this.signup ? 'Creating your account…' : 'Signing in…';
        try {
            const user = await this.credentials(form);
            const importLocal = this.signup && Boolean(form.querySelector<HTMLInputElement>('input[name="import"]')?.checked);
            this.enter(user, importLocal);
        }
        catch (error) {
            status.textContent = accountError(error);
        }
        finally {
            this.busy = false;
            this.disable(form, false);
        }
    };
    disable(form: HTMLFormElement, disabled: boolean) {
        form.querySelectorAll('button, input').forEach(element => { (element as HTMLInputElement).disabled = disabled; });
    }
    render(message = '') {
        this.main.innerHTML = `<section class="card auth-card">
      <h1>${this.signup ? 'Create your account' : 'Welcome to Repstack'}</h1>
      <p>${this.signup ? 'Save your workouts and pick up on another device.' : 'Sign in to your workout log.'}</p>
      <form id="account-form">
        <label>Email<input name="email" type="email" autocomplete="username" maxlength="254" required></label>
        <label>Password<input name="password" type="password" autocomplete="${this.signup ? 'new-password' : 'current-password'}" minlength="12" maxlength="128" required></label>
        ${this.signup ? '<p>Use at least 12 characters. Email verification and password reset are not available yet, so save your password.</p><label class="switch"><input name="import" type="checkbox"> Import the workouts previously saved on this device</label>' : ''}
        <p id="auth-status" role="status" aria-live="polite"></p>
        <button class="solid" type="submit">${this.signup ? 'Create account' : 'Sign in'}</button>
      </form>
      <button type="button" class="quiet" id="auth-switch">${this.signup ? 'Already have an account? Sign in' : 'New here? Create an account'}</button>
    </section>`;
        requireElement('#auth-status', HTMLElement).textContent = message;
        requireElement('#account-form', HTMLFormElement).onsubmit = this.submit;
        requireElement('#auth-switch', HTMLButtonElement).onclick = () => {
            if (!this.busy) {
                this.signup = !this.signup;
                this.render();
            }
        };
    }
}
function accountError(error: unknown) {
    if (error instanceof TypeError)
        return 'Could not connect. Check your connection and try again.';
    return error instanceof Error ? error.message : 'Could not sign in.';
}
export async function requireAccount(start: (user: User, importLocal: boolean) => void) {
    await new AccountScreen(start).check();
}
export function forgetOfflineUser() {
    localStorage.removeItem(OFFLINE_USER_KEY);
}
function readOfflineUser(): User | null {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(OFFLINE_USER_KEY) ?? 'null');
        if (typeof value === 'object' && value !== null && 'id' in value && 'email' in value && typeof value.id === 'string' && typeof value.email === 'string')
            return { id: value.id, email: value.email };
    }
    catch { /* Ignore unreadable offline identity. */ }
    return null;
}
