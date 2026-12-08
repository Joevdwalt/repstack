import { requireElement } from "../shared/elements.js";
import { forgetOfflineUser } from "../auth/auth.js";
import { DEFAULT_TIMER_SETTINGS, isSyncRevision, isSyncSnapshot, type SyncRevision, type SyncSnapshot, type WorkoutSnapshot, } from "../shared/workouts.js";
interface SyncAccount extends SyncRevision {
    pending: boolean;
}
function isSyncAccount(value: unknown): value is SyncAccount {
    return isSyncRevision(value, 0) &&
        "pending" in value && typeof value.pending === "boolean";
}
async function readRemote(response: Response): Promise<SyncSnapshot> {
    const remote: unknown = await response.json().catch(() => null);
    if (!isSyncSnapshot(remote))
        throw new Error("Cloud sync returned invalid workout data.");
    return remote;
}
class CloudSync {
    user: {
        id: string;
        email: string;
    };
    getState: () => WorkoutSnapshot;
    restoreState: (snapshot: WorkoutSnapshot) => void;
    storageKey!: string;
    account!: SyncAccount | null;
    running!: boolean;
    signingOut!: boolean;
    timer: ReturnType<typeof setTimeout> | undefined;
    conflict!: SyncSnapshot | null;
    status!: string;
    constructor(user: {
        id: string;
        email: string;
    }, getState: () => WorkoutSnapshot, restoreState: (snapshot: WorkoutSnapshot) => void) {
        this.user = user;
        this.getState = getState;
        this.restoreState = restoreState;
        this.storageKey = "setbook.cloud-sync.account." + this.user.id;
        this.account = null;
        try {
            const saved = localStorage.getItem(this.storageKey);
            const value: unknown = saved === null ? null : JSON.parse(saved);
            if (isSyncAccount(value))
                this.account = value;
        }
        catch {
            // An unreadable account is disconnected.
        }
        this.account ??= { revision: 0, pending: hasLocalData(this.getState()) };
        this.running = false;
        this.signingOut = false;
        this.conflict = null;
        this.status = "Waiting to sync";
        window.addEventListener("online", this.sync);
    }
    remember = (): void => {
        if (this.account)
            localStorage.setItem(this.storageKey, JSON.stringify(this.account));
        else
            localStorage.removeItem(this.storageKey);
    };
    refreshControls = (): void => {
        const section = document.querySelector("#cloud-sync");
        if (!section)
            return;
        requireElement("[role=status]", HTMLElement, section).textContent = this.status;
        requireElement("#cloud-conflict", HTMLElement, section).hidden = !this.conflict;
        section.querySelectorAll("button").forEach(button => { button.disabled = this.running || this.signingOut; });
    };
    queue = (): void => {
        clearTimeout(this.timer);
        this.timer = setTimeout(this.sync, 650);
    };
    changed = (): void => {
        if (!this.account)
            return;
        this.account.pending = true;
        this.remember();
        if (!this.conflict) {
            this.status = "Changes saved on this device. Waiting to sync.";
            this.queue();
        }
        this.refreshControls();
    };
    request = async (method = "GET", payload?: SyncSnapshot): Promise<Response> => {
        const headers = new Headers({ "X-Repstack-Account": this.user.id });
        if (payload)
            headers.set("Content-Type", "application/json");
        return fetch("/api/workouts", { method, headers, body: payload && JSON.stringify(payload), cache: "no-store", credentials: "same-origin", redirect: "error" });
    };
    upload = async (account: SyncAccount, snapshot: WorkoutSnapshot): Promise<boolean> => {
        const { revision } = account;
        const response = await this.request("PUT", { revision, state: snapshot });
        if (response.status === 409)
            return false;
        if (response.status === 413)
            throw new Error("Workout data is too large to sync. Your changes are still on this device.");
        if (!response.ok)
            throw new Error("Cloud sync is unavailable. Your changes are still on this device.");
        const saved: unknown = await response.json().catch(() => null);
        if (!isSyncRevision(saved) || saved.revision !== revision + 1) {
            throw new Error("Cloud sync returned an invalid revision.");
        }
        account.revision = saved.revision;
        account.pending = JSON.stringify(snapshot) !== JSON.stringify(this.getState());
        this.remember();
        this.status = account.pending ? "Waiting to sync recent edits" : "Synced to cloud";
        if (account.pending)
            this.queue();
        return true;
    };
    sync = async (): Promise<void> => {
        if (!this.account || this.running || this.conflict || this.signingOut)
            return;
        clearTimeout(this.timer);
        this.running = true;
        this.status = 'Syncing…';
        this.refreshControls();
        try {
            for (let attempt = 0; attempt < 2; attempt++) {
                if (await this.syncAttempt(this.account))
                    return;
            }
            this.status = 'Cloud copy changed during sync. Please try again.';
        }
        catch (error) {
            this.status = syncError(error);
        }
        finally {
            this.running = false;
            this.refreshControls();
        }
    };
    syncAttempt = async (account: SyncAccount): Promise<boolean> => {
        const sessionResponse = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store', redirect: 'error' });
        if (sessionResponse.status === 401)
            throw new Error('Your session expired. Sign in again. Your changes are saved on this device.');
        if (!sessionResponse.ok)
            throw new Error('Could not verify your session. Your changes are saved on this device.');
        const sessionBody = await sessionResponse.json() as { user?: { id?: unknown } };
        if (sessionBody.user?.id !== this.user.id)
            throw new Error('The signed-in account changed. Sign in again. Your changes are saved on this device.');
        const response = await this.request();
        if (response.status === 404 && account.revision === 0)
            return this.upload(account, this.getState());
        if (response.status === 401)
            throw new Error('Your session expired. Reload to sign in. Your changes are saved on this device.');
        if (!response.ok)
            throw new Error('Cloud sync is unavailable. Your changes are still on this device.');
        const remote = await readRemote(response);
        return this.reconcile(account, remote);
    };
    reconcile = async (account: SyncAccount, remote: SyncSnapshot): Promise<boolean> => {
        const local = this.getState();
        const same = JSON.stringify(remote.state) === JSON.stringify(local);
        if (account.pending && !same && remote.revision !== account.revision) {
            this.conflict = remote;
            this.status = 'Both copies have changes. Choose which copy to keep.';
            return true;
        }
        if (account.pending && !same)
            return this.upload(account, local);
        if (!same && remote.revision !== account.revision)
            this.restoreState(remote.state);
        account.revision = remote.revision;
        account.pending = false;
        this.remember();
        this.status = 'Synced to cloud';
        return true;
    };
    signOut = async () => {
        if (this.running || this.signingOut)
            return;
        this.signingOut = true;
        clearTimeout(this.timer);
        requireElement('#cloud-sync', HTMLElement).querySelectorAll("button").forEach(button => { button.disabled = true; });
        try {
            const response = await fetch("/api/auth/logout", {
                method: "POST", credentials: "same-origin", redirect: "error",
            });
            if (!response.ok)
                throw new Error("Could not sign out. Please try again.");
            forgetOfflineUser();
            // Keep the account's isolated local copy for unsynced edits and future sign-ins.
            window.location.reload();
        }
        catch {
            this.signingOut = false;
            this.status = "Could not sign out. Check your connection and try again.";
            this.refreshControls();
        }
    };
    useRemote = () => {
        if (!this.account || !this.conflict || !window.confirm("Replace the workout data on this device with the cloud copy?"))
            return;
        this.account.revision = this.conflict.revision;
        this.account.pending = false;
        const remote = this.conflict.state;
        this.conflict = null;
        this.status = "Synced to cloud";
        this.restoreState(remote);
        this.remember();
        this.refreshControls();
    };
    useLocal = () => {
        if (!this.account || !this.conflict || !window.confirm("Replace the cloud copy with the workout data on this device?"))
            return;
        this.account.revision = this.conflict.revision;
        this.conflict = null;
        this.remember();
        this.sync();
    };
    render = (): void => {
        const section = requireElement("#cloud-sync", HTMLElement);
        section.innerHTML = `<h2>Account & cloud sync</h2>
      <p id="account-email"></p>
      <p role="status"></p>
      <div class="cloud-actions">
        <button type="button" class="solid" id="cloud-now">Sync now</button>
        <button type="button" class="outline" id="account-logout">Sign out</button>
      </div>
      <div id="cloud-conflict">
        <p>This replaces one copy with the other, including workout history, templates, and settings.</p>
        <div class="cloud-actions">
          <button type="button" class="outline" id="cloud-use-remote">Use cloud copy</button>
          <button type="button" class="outline" id="cloud-use-local">Use this device’s copy</button>
        </div>
      </div>`;
        requireElement("#account-email", HTMLElement, section).textContent = this.user.email;
        requireElement("#cloud-now", HTMLButtonElement, section).onclick = this.sync;
        requireElement("#account-logout", HTMLButtonElement, section).onclick = this.signOut;
        requireElement("#cloud-use-remote", HTMLButtonElement, section).onclick = this.useRemote;
        requireElement("#cloud-use-local", HTMLButtonElement, section).onclick = this.useLocal;
        this.refreshControls();
    };
}
export function createCloudSync(user: {
    id: string;
    email: string;
}, getState: () => WorkoutSnapshot, restoreState: (snapshot: WorkoutSnapshot) => void) {
    const instance = new CloudSync(user, getState, restoreState);
    return { changed: instance.changed, render: instance.render, sync: instance.sync };
}
function hasLocalData(local: WorkoutSnapshot) {
    return Boolean(local.logs.length || local.session || local.templates.length ||
        local.timerSettings.seconds !== DEFAULT_TIMER_SETTINGS.seconds ||
        local.timerSettings.enabled !== DEFAULT_TIMER_SETTINGS.enabled ||
        local.timerSettings.trigger !== DEFAULT_TIMER_SETTINGS.trigger);
}
function syncError(error: unknown) {
    if (error instanceof TypeError)
        return 'Could not connect. Your changes are still on this device.';
    return error instanceof Error ? error.message : 'Cloud sync is unavailable.';
}
