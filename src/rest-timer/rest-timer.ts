import { requireElement } from '../shared/elements.js';
import { createCompletionSound } from './completion-sound.js';
import { RestTimerMonitor, type RestSession } from './rest-timer-state.js';

interface Options {
  getSession: () => RestSession | null;
  getDuration: () => number;
  setDuration: (seconds: number) => void;
  save: () => void;
}

export const REST_CLOCK = `<button type="button" class="outline rest-clock" data-act="rest-open" aria-label="Open rest timer" title="Open rest timer" aria-haspopup="dialog" aria-controls="rest-timer-dialog"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button>`;

export function createRestTimer(options: Options) {
  const dialog = document.createElement('dialog');
  dialog.id = 'rest-timer-dialog';
  dialog.setAttribute('aria-labelledby', 'rest-timer-title');
  dialog.setAttribute('aria-describedby', 'rest-timer-status');
  dialog.innerHTML = `<form method="dialog"><button class="close" aria-label="Close rest timer">×</button></form>
    <div class="rest-timer-content">
      <h2 id="rest-timer-title">Rest timer</h2>
      <p id="rest-timer-status" role="status" aria-live="polite"></p>
      <div class="rest-timer-face">
        <div id="rest-timer-display" class="rest-countdown" role="timer" aria-live="off"></div>
        <div id="rest-finished-glyph" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg></div>
      </div>
      <form id="rest-adjustments" class="rest-adjustments">
        <label id="rest-seconds-label" for="rest-seconds">Duration (seconds)</label>
        <div class="rest-stepper">
          <button type="button" class="outline" data-rest-action="minus" aria-label="Subtract 15 seconds">−15s</button>
          <input id="rest-seconds" type="number" min="1" max="86400" step="1" required inputmode="numeric" aria-labelledby="rest-seconds-label">
          <button type="button" class="outline" data-rest-action="plus" aria-label="Add 15 seconds">+15s</button>
        </div>
      </form>
      <div class="rest-dialog-actions">
        <button type="button" id="rest-primary" class="solid" data-rest-action="primary">Start timer</button>
        <button type="button" id="rest-secondary" class="outline" data-rest-action="secondary">Close</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const find = (selector: string) => requireElement(selector, HTMLElement, dialog);
  const form = requireElement('#rest-adjustments', HTMLFormElement, dialog);
  const input = requireElement('#rest-seconds', HTMLInputElement, dialog);
  const monitor = new RestTimerMonitor();
  const sound = createCompletionSound();
  let observedDeadline = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let pendingOpen = false;
  const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

  function show() {
    if (!options.getSession()) return;
    if (document.hidden || document.querySelector('dialog[open]:not(#rest-timer-dialog)')) {
      pendingOpen = true;
      return;
    }
    if (!dialog.open) dialog.showModal();
    pendingOpen = false;
  }

  function refresh() {
    const session = options.getSession();
    const state = monitor.update(session, Date.now());
    if (!session) {
      clearTimeout(timeout);
      observedDeadline = 0;
      pendingOpen = false;
      sound.cancel();
      if (dialog.open) dialog.close();
      return;
    }
    if (state.deadline !== observedDeadline) {
      observedDeadline = state.deadline;
      clearTimeout(timeout);
      sound.schedule(state.deadline);
      if (state.running) timeout = setTimeout(refresh, Math.max(0, state.deadline - Date.now()));
    }
    if (state.started || state.finished) pendingOpen = true;
    if (state.finished) sound.complete(state.deadline);
    const title = state.complete ? 'Rest finished' : 'Rest timer';
    const status = state.complete ? 'Ready for your next set.' : state.running ? 'Take a breather. Your next set is coming up.' : 'Choose your rest duration.';
    find('#rest-timer-title').textContent = title;
    const statusElement = find('#rest-timer-status');
    if (statusElement.textContent !== status) statusElement.textContent = status;
    find('#rest-timer-display').textContent = clock(state.running ? state.remaining : options.getDuration());
    find('#rest-timer-display').hidden = state.complete;
    find('#rest-finished-glyph').hidden = !state.complete;
    dialog.dataset.state = state.complete ? 'finished' : state.running ? 'running' : 'idle';
    form.hidden = state.complete;
    if (document.activeElement !== input) input.value = String(state.running ? state.remaining : options.getDuration());
    find('#rest-seconds-label').textContent = state.running ? 'Remaining (seconds)' : 'Duration (seconds)';
    find('#rest-primary').textContent = state.complete ? 'Done' : state.running ? 'Skip rest' : 'Start timer';
    find('#rest-secondary').textContent = state.complete ? 'Start another rest' : state.running ? 'Hide timer' : 'Close';
    document.querySelectorAll<HTMLButtonElement>('[data-act="rest-open"]').forEach(button => {
      const label = state.complete ? 'Rest finished' : state.running ? 'Rest timer: ' + clock(state.remaining) + ' remaining' : 'Open rest timer';
      button.setAttribute('aria-label', label);
      button.title = label;
      button.dataset.state = dialog.dataset.state;
    });
    if (pendingOpen) show();
  }

  function start() {
    const session = options.getSession();
    if (!session) return;
    sound.enable();
    session.rest = Date.now() + options.getDuration() * 1000;
    options.save();
    refresh();
    show();
  }

  function setSeconds(seconds: number) {
    const session = options.getSession();
    if (!session || !Number.isSafeInteger(seconds) || seconds < 0 || seconds > 86400) return;
    if (session.rest > Date.now()) session.rest = Date.now() + seconds * 1000;
    else { options.setDuration(Math.max(1, seconds)); session.rest = 0; }
    options.save();
    refresh();
  }

  function applyInput() {
    if (form.reportValidity()) setSeconds(input.valueAsNumber);
  }
  form.onsubmit = event => { event.preventDefault(); applyInput(); input.blur(); };
  input.onchange = applyInput;
  dialog.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLElement>('[data-rest-action]')?.dataset.restAction;
    if (!action) return;
    sound.enable();
    const session = options.getSession();
    if (!session) return;
    const remaining = Math.max(0, Math.ceil((session.rest - Date.now()) / 1000));
    const state = { remaining, running: remaining > 0, complete: session.rest > 0 && remaining === 0 };
    if (action === 'minus' || action === 'plus') {
      setSeconds(Math.min(86400, Math.max(state.running ? 0 : 1, (state.remaining || options.getDuration()) + (action === 'plus' ? 15 : -15))));
    } else if (action === 'primary') {
      if (state.complete) dialog.close();
      else if (state.running) {
        session.rest = 0;
        sound.cancel();
        options.save();
        pendingOpen = false;
        refresh();
        dialog.close();
      } else start();
    } else if (action === 'secondary') {
      if (state.complete) start();
      else dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    const session = options.getSession();
    if (session && session.rest > 0 && session.rest <= Date.now()) {
      session.rest = 0;
      options.save();
      refresh();
    }
    if (!document.querySelector('dialog[open]')) {
      document.querySelector<HTMLButtonElement>('[data-act="rest-open"]')?.focus({ preventScroll: true });
    }
  });
  document.addEventListener('close', () => { if (pendingOpen) refresh(); }, true);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('pagehide', () => { clearTimeout(timeout); sound.cancel(); observedDeadline = 0; });
  return { start, refresh, enableSound: sound.enable, open: () => { sound.enable(); refresh(); show(); } };
}
