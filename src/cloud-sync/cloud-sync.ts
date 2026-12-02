import { requireElement } from "../shared/elements.js";
import {
  DEFAULT_TIMER_SETTINGS, isSyncKey, isSyncRevision, isSyncSnapshot,
  type SyncRevision, type SyncSnapshot, type WorkoutSnapshot,
} from "../shared/workouts.js";

interface SyncAccount extends SyncRevision {
  key: string;
  pending: boolean;
}

function isSyncAccount(value: unknown): value is SyncAccount {
  return isSyncRevision(value, 0) &&
    "key" in value && isSyncKey(value.key) &&
    "pending" in value && typeof value.pending === "boolean";
}

async function readRemote(response: Response): Promise<SyncSnapshot> {
  const remote: unknown = await response.json().catch(() => null);
  if (!isSyncSnapshot(remote)) throw new Error("Cloud sync returned invalid workout data.");
  return remote;
}

export function createCloudSync(
  getState: () => WorkoutSnapshot,
  restoreState: (snapshot: WorkoutSnapshot) => void,
) {
  const storageKey = "setbook.cloud-sync.v1";
  let account: SyncAccount | null = null;
  try {
    const saved = localStorage.getItem(storageKey);
    const value: unknown = saved === null ? null : JSON.parse(saved);
    if (isSyncAccount(value)) account = value;
  } catch {
    // An unreadable account is disconnected.
  }
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let conflict: SyncSnapshot | null = null;
  let status = account ? "Waiting to sync" : "Sync is off";

  function remember() {
    if (account) localStorage.setItem(storageKey, JSON.stringify(account));
    else localStorage.removeItem(storageKey);
  }

  function refreshControls() {
    const section = document.querySelector("#cloud-sync");
    if (!section) return;
    requireElement("[role=status]", HTMLElement, section).textContent = status;
    requireElement("#cloud-link", HTMLElement, section).hidden = Boolean(account);
    requireElement("#cloud-controls", HTMLElement, section).hidden = !account;
    requireElement("#cloud-conflict", HTMLElement, section).hidden = !conflict;
    requireElement("#cloud-key", HTMLInputElement, section).value = account?.key ?? "";
    section.querySelectorAll("button").forEach(button => { button.disabled = running; });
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

  async function request(key: string, method = "GET", payload?: SyncSnapshot) {
    const headers = new Headers({ Authorization: "Bearer " + key });
    if (payload) headers.set("Content-Type", "application/json");
    return fetch("/api/workouts", { method, headers, body: payload && JSON.stringify(payload), cache: "no-store", redirect: "error" });
  }

  async function upload(account: SyncAccount, snapshot: WorkoutSnapshot) {
    const { key, revision } = account;
    const response = await request(key, "PUT", { revision, state: snapshot });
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
    if (!account || running || conflict) return;
    clearTimeout(timer);
    running = true;
    status = "Syncing…";
    refreshControls();

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await request(account.key);
        if (response.status === 404 && account.revision === 0 && account.pending) {
          if (await upload(account, getState())) return;
          continue;
        }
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

  async function connect(key: string) {
    if (running || account || !isSyncKey(key)) return;
    const before = JSON.stringify(getState());
    running = true;
    status = "Looking up your sync key…";
    refreshControls();
    try {
      const response = await request(key);
      if (response.status === 404) throw new Error("No workout log found for that sync key.");
      if (!response.ok) throw new Error("Could not connect. Try again when cloud sync is available.");
      const remote = await readRemote(response);
      const local = getState();
      const same = JSON.stringify(local) === JSON.stringify(remote.state);
      const prefs = local.timerSettings;
      const defaults = DEFAULT_TIMER_SETTINGS;
      const hasLocalData = local.logs.length || local.session || local.templates.length ||
        prefs.seconds !== defaults.seconds || prefs.enabled !== defaults.enabled || prefs.trigger !== defaults.trigger;
      if (!same && (hasLocalData || before !== JSON.stringify(local))) {
        // With revision zero, a reload also detects this unresolved conflict.
        account = { key, revision: 0, pending: true };
        conflict = remote;
        status = "This device and the cloud have different data. Choose which copy to keep.";
      } else {
        if (!same) restoreState(remote.state);
        account = { key, revision: remote.revision, pending: false };
        status = "Synced to cloud";
      }
      remember();
    } catch (error) {
      status = error instanceof TypeError ? "Could not connect to cloud sync." : error instanceof Error ? error.message : "Cloud sync is unavailable.";
    } finally {
      running = false;
      refreshControls();
    }
  }

  function render() {
    const section = requireElement("#cloud-sync", HTMLElement);
    section.innerHTML = `<h2>Cloud sync</h2>
      <p role="status"></p>
      <div id="cloud-link">
        <p>Save your workouts to the cloud and use the same sync key on another device.</p>
        <button type="button" class="solid" id="cloud-start">Create sync key</button>
        <form id="cloud-connect">
          <label>Existing sync key
            <input type="password" name="key" required minlength="64" maxlength="64" pattern="[a-fA-F0-9]{64}" autocomplete="off" spellcheck="false">
          </label>
          <button class="outline">Connect device</button>
        </form>
      </div>
      <div id="cloud-controls">
        <p>Anyone with this key can access your workout log. Keep it somewhere safe.</p>
        <label>Sync key <input id="cloud-key" type="password" readonly autocomplete="off"></label>
        <div class="cloud-actions">
          <button type="button" class="outline" id="cloud-show">Show key</button>
          <button type="button" class="solid" id="cloud-now">Sync now</button>
          <button type="button" class="outline" id="cloud-disconnect">Disconnect device</button>
        </div>
      </div>
      <div id="cloud-conflict">
        <p>This replaces one copy with the other, including workout history, templates, and settings.</p>
        <div class="cloud-actions">
          <button type="button" class="outline" id="cloud-use-remote">Use cloud copy</button>
          <button type="button" class="outline" id="cloud-use-local">Use this device’s copy</button>
        </div>
      </div>`;
    requireElement("#cloud-start", HTMLButtonElement, section).onclick = () => {
      const key = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        byte => byte.toString(16).padStart(2, "0")).join("");
      account = { key, revision: 0, pending: true };
      remember();
      sync();
    };
    const connectForm = requireElement("#cloud-connect", HTMLFormElement, section);
    connectForm.onsubmit = event => {
      event.preventDefault();
      const key = requireElement('input[name="key"]', HTMLInputElement, connectForm);
      void connect(key.value.trim().toLowerCase());
    };
    const showKey = requireElement("#cloud-show", HTMLButtonElement, section);
    showKey.onclick = () => {
      const field = requireElement("#cloud-key", HTMLInputElement, section);
      field.type = field.type === "password" ? "text" : "password";
      showKey.textContent = field.type === "password" ? "Show key" : "Hide key";
      if (field.type === "text") { field.focus(); field.select(); }
    };
    requireElement("#cloud-now", HTMLButtonElement, section).onclick = sync;
    requireElement("#cloud-disconnect", HTMLButtonElement, section).onclick = () => {
      if (!window.confirm("Disconnect this device? Keep a copy of your sync key to reconnect later.")) return;
      clearTimeout(timer);
      account = null;
      conflict = null;
      remember();
      status = "Sync is off";
      refreshControls();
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
