function createCloudSync(getState, restoreState) {
  const storageKey = "setbook.cloud-sync.v1";
  let account;
  try {
    account = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    account = null;
  }
  let running = false;
  let timer;
  let conflict;
  let status = account ? "Waiting to sync" : "Sync is off";

  function remember() {
    if (account) localStorage.setItem(storageKey, JSON.stringify(account));
    else localStorage.removeItem(storageKey);
  }

  function refreshControls() {
    const section = document.querySelector("#cloud-sync");
    if (!section) return;
    section.querySelector("[role=status]").textContent = status;
    section.querySelector("#cloud-link").hidden = Boolean(account);
    section.querySelector("#cloud-controls").hidden = !account;
    section.querySelector("#cloud-conflict").hidden = !conflict;
    section.querySelector("#cloud-key").value = account?.key ?? "";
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

  async function request(key, method = "GET", payload) {
    const headers = { Authorization: "Bearer " + key };
    if (payload) headers["Content-Type"] = "application/json";
    return fetch("/api/workouts", { method, headers, body: payload, cache: "no-store", redirect: "error" });
  }

  async function upload(snapshot) {
    const response = await request(account.key, "PUT",
      JSON.stringify({ revision: account.revision, state: snapshot }));
    if (response.status === 409) return false;
    if (response.status === 413) throw new Error("Workout data is too large to sync. Your changes are still on this device.");
    if (!response.ok) throw new Error("Cloud sync is unavailable. Your changes are still on this device.");
    account.revision = (await response.json()).revision;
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
          if (await upload(getState())) return;
          continue;
        }
        if (!response.ok) throw new Error("Cloud sync is unavailable. Your changes are still on this device.");
        const remote = await response.json();
        const local = getState();
        const same = JSON.stringify(remote.state) === JSON.stringify(local);
        if (account.pending && !same && remote.revision !== account.revision) {
          conflict = remote;
          status = "Both copies have changes. Choose which copy to keep.";
          return;
        }
        if (account.pending && !same) {
          if (await upload(local)) return;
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
      status = error instanceof TypeError ? "Could not connect. Your changes are still on this device." : error.message;
    } finally {
      running = false;
      refreshControls();
    }
  }

  async function connect(key) {
    if (running || account) return;
    const before = JSON.stringify(getState());
    running = true;
    status = "Looking up your sync key…";
    refreshControls();
    try {
      const response = await request(key);
      if (response.status === 404) throw new Error("No workout log found for that sync key.");
      if (!response.ok) throw new Error("Could not connect. Try again when cloud sync is available.");
      const remote = await response.json();
      const local = getState();
      const same = JSON.stringify(local) === JSON.stringify(remote.state);
      const prefs = local.timerSettings;
      const hasLocalData = local.logs.length || local.session || local.templates.length ||
        prefs.seconds !== 120 || !prefs.enabled || prefs.trigger !== "exercise";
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
      status = error instanceof TypeError ? "Could not connect to cloud sync." : error.message;
    } finally {
      running = false;
      refreshControls();
    }
  }

  function render() {
    const section = document.querySelector("#cloud-sync");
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
    section.querySelector("#cloud-start").onclick = () => {
      const key = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        byte => byte.toString(16).padStart(2, "0")).join("");
      account = { key, revision: 0, pending: true };
      remember();
      sync();
    };
    section.querySelector("#cloud-connect").onsubmit = event => {
      event.preventDefault();
      connect(event.currentTarget.elements.key.value.trim().toLowerCase());
    };
    section.querySelector("#cloud-show").onclick = event => {
      const field = section.querySelector("#cloud-key");
      field.type = field.type === "password" ? "text" : "password";
      event.currentTarget.textContent = field.type === "password" ? "Show key" : "Hide key";
      if (field.type === "text") { field.focus(); field.select(); }
    };
    section.querySelector("#cloud-now").onclick = sync;
    section.querySelector("#cloud-disconnect").onclick = () => {
      if (!window.confirm("Disconnect this device? Keep a copy of your sync key to reconnect later.")) return;
      clearTimeout(timer);
      account = null;
      conflict = null;
      remember();
      status = "Sync is off";
      refreshControls();
    };
    section.querySelector("#cloud-use-remote").onclick = () => {
      if (!window.confirm("Replace the workout data on this device with the cloud copy?")) return;
      account.revision = conflict.revision;
      account.pending = false;
      const remote = conflict.state;
      conflict = null;
      status = "Synced to cloud";
      restoreState(remote);
      remember();
      refreshControls();
    };
    section.querySelector("#cloud-use-local").onclick = () => {
      if (!window.confirm("Replace the cloud copy with the workout data on this device?")) return;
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
