import { requireElement } from "../shared/elements.js";
import {
  DEFAULT_TIMER_SETTINGS, isSyncRevision, isSyncSnapshot,
  type SyncRevision, type SyncSnapshot, type WorkoutSnapshot,
} from "../shared/workouts.js";

interface SyncAccount extends SyncRevision {
  pending: boolean;
}

function isSyncAccount(value: unknown): value is SyncAccount {
  return isSyncRevision(value, 0) &&
    "pending" in value && typeof value.pending === "boolean";
}

async function readRemote(response: Response): Promise<SyncSnapshot> {
  const remote: unknown = await response.json().catch(() => null);
  if (!isSyncSnapshot(remote)) throw new Error("Cloud sync returned invalid workout data.");
  return remote;
}

export function createCloudSync(
  user: { id: string; email: string },
  getState: () => WorkoutSnapshot,
  restoreState: (snapshot: WorkoutSnapshot) => void,
) {
  const storageKey = "setbook.cloud-sync.account." + user.id;
  let account: SyncAccount | null = null;
  try {
    const saved = localStorage.getItem(storageKey);
    const value: unknown = saved === null ? null : JSON.parse(saved);
    if (isSyncAccount(value)) account = value;
  } catch {
    // An unreadable account is disconnected.
  }
  const local = getState();
  const hasLocalData = Boolean(local.logs.length || local.session || local.templates.length ||
    local.timerSettings.seconds !== DEFAULT_TIMER_SETTINGS.seconds ||
    local.timerSettings.enabled !== DEFAULT_TIMER_SETTINGS.enabled ||
    local.timerSettings.trigger !== DEFAULT_TIMER_SETTINGS.trigger);
  account ??= { revision: 0, pending: hasLocalData };
  let running = false;
  let signingOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let conflict: SyncSnapshot | null = null;
  let status = "Waiting to sync";

  function remember() {
    if (account) localStorage.setItem(storageKey, JSON.stringify(account));
    else localStorage.removeItem(storageKey);
  }

  function refreshControls() {
    const section = document.querySelector("#cloud-sync");
    if (!section) return;
    requireElement("[role=status]", HTMLElement, section).textContent = status;
    requireElement("#cloud-conflict", HTMLElement, section).hidden = !conflict;
    section.querySelectorAll("button").forEach(button => { button.disabled = running || signingOut; });
  }

  function queue() {
    clearTimeout(timer);
    timer = setTimeout(sync, 650);
  }

  function changed() {
    if (!account) return;
    account.pending = true;
    remember();
    if (!conflict) {
      status = "Changes saved on this device. Waiting to sync.";
      queue();
    }
    refreshControls();
  }

  async function request(method = "GET", payload?: SyncSnapshot) {
    const headers = new Headers({ "X-Repstack-Account": user.id });
    if (payload) headers.set("Content-Type", "application/json");
    return fetch("/api/workouts", { method, headers, body: payload && JSON.stringify(payload), cache: "no-store", credentials: "same-origin", redirect: "error" });
  }

  async function upload(account: SyncAccount, snapshot: WorkoutSnapshot) {
    const { revision } = account;
    const response = await request("PUT", { revision, state: snapshot });
    if (response.status === 409) return false;
    if (response.status === 413) throw new Error("Workout data is too large to sync. Your changes are still on this device.");
    if (!response.ok) throw new Error("Cloud sync is unavailable. Your changes are still on this device.");
    const saved: unknown = await response.json().catch(() => null);
    if (!isSyncRevision(saved) || saved.revision !== revision + 1) {
      throw new Error("Cloud sync returned an invalid revision.");
    }
    account.revision = saved.revision;
    account.pending = JSON.stringify(snapshot) !== JSON.stringify(getState());
    remember();
    status = account.pending ? "Waiting to sync recent edits" : "Synced to cloud";
    if (account.pending) queue();
    return true;
  }

  async function sync() {
    if (!account || running || conflict || signingOut) return;
    clearTimeout(timer);
    running = true;
    status = "Syncing…";
    refreshControls();

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await request();
        if (response.status === 404 && account.revision === 0) {
          if (await upload(account, getState())) return;
          continue;
        }
        if (response.status === 401) throw new Error("Your session expired. Reload to sign in. Your changes are saved on this device.");
        if (!response.ok) throw new Error("Cloud sync is unavailable. Your changes are still on this device.");
        const remote = await readRemote(response);
        const local = getState();
        const same = JSON.stringify(remote.state) === JSON.stringify(local);
        if (account.pending && !same && remote.revision !== account.revision) {
          conflict = remote;
          status = "Both copies have changes. Choose which copy to keep.";
          return;
        }
        if (account.pending && !same) {
          if (await upload(account, local)) return;
          continue;
        }
        if (!same && remote.revision !== account.revision) restoreState(remote.state);
        account.revision = remote.revision;
        account.pending = false;
        remember();
        status = "Synced to cloud";
        return;
      }
      status = "Cloud copy changed during sync. Please try again.";
    } catch (error) {
      status = error instanceof TypeError ? "Could not connect. Your changes are still on this device." : error instanceof Error ? error.message : "Cloud sync is unavailable.";
    } finally {
      running = false;
      refreshControls();
    }
  }

  function render() {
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
    requireElement("#account-email", HTMLElement, section).textContent = user.email;
    requireElement("#cloud-now", HTMLButtonElement, section).onclick = sync;
    requireElement("#account-logout", HTMLButtonElement, section).onclick = async () => {
      if (running || signingOut) return;
      signingOut = true;
      clearTimeout(timer);
      section.querySelectorAll("button").forEach(button => { button.disabled = true; });
      try {
        const response = await fetch("/api/auth/logout", {
          method: "POST", credentials: "same-origin", redirect: "error",
        });
        if (!response.ok) throw new Error("Could not sign out. Please try again.");
        // Keep the account's isolated local copy for unsynced edits and future sign-ins.
        window.location.reload();
      } catch {
        signingOut = false;
        status = "Could not sign out. Check your connection and try again.";
        refreshControls();
      }
    };
    requireElement("#cloud-use-remote", HTMLButtonElement, section).onclick = () => {
      if (!account || !conflict || !window.confirm("Replace the workout data on this device with the cloud copy?")) return;
      account.revision = conflict.revision;
      account.pending = false;
      const remote = conflict.state;
      conflict = null;
      status = "Synced to cloud";
      restoreState(remote);
      remember();
      refreshControls();
    };
    requireElement("#cloud-use-local", HTMLButtonElement, section).onclick = () => {
      if (!account || !conflict || !window.confirm("Replace the cloud copy with the workout data on this device?")) return;
      account.revision = conflict.revision;
      conflict = null;
      remember();
      sync();
    };
    refreshControls();
  }

  window.addEventListener("online", sync);
  return { changed, render, sync };
}
