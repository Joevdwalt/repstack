import { requireElement } from '../shared/elements.js';
import { createCompletionSound } from './completion-sound.js';
import { createTimerDialog } from './dialog.js';
import { RestTimerMonitor, type RestSession } from './rest-timer-state.js';
interface Options {
    getSession: () => RestSession | null;
    getDuration: () => number;
    setDuration: (seconds: number) => void;
    save: () => void;
}
export const REST_CLOCK = `<button type="button" class="outline rest-clock" data-act="rest-open" aria-label="Open rest timer" title="Open rest timer" aria-haspopup="dialog" aria-controls="rest-timer-dialog"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button>`;
class RestTimer {
    options: Options;
    dialog!: HTMLDialogElement;
    find!: (selector: string) => HTMLElement;
    form!: HTMLFormElement;
    input!: HTMLInputElement;
    monitor!: RestTimerMonitor;
    sound!: {
        enable: () => void;
        schedule: (deadline: number) => void;
        complete: (deadline: number) => void;
        cancel: () => void;
    };
    observedDeadline!: number;
    timeout: ReturnType<typeof setTimeout> | undefined;
    pendingOpen!: boolean;
    clock!: (seconds: number) => string;
    constructor(options: Options) {
        this.options = options;
        this.dialog = createTimerDialog();
        this.find = (selector: string) => requireElement(selector, HTMLElement, this.dialog);
        this.form = requireElement('#rest-adjustments', HTMLFormElement, this.dialog);
        this.input = requireElement('#rest-seconds', HTMLInputElement, this.dialog);
        this.monitor = new RestTimerMonitor();
        this.sound = createCompletionSound();
        this.observedDeadline = 0;
        this.pendingOpen = false;
        this.clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
        this.registerEvents();
    }
    registerEvents() {
        this.form.onsubmit = event => { event.preventDefault(); this.applyInput(); this.input.blur(); };
        this.input.onchange = this.applyInput;
        this.dialog.addEventListener('click', this.handleClick);
        this.dialog.addEventListener('close', this.handleClose);
        document.addEventListener('close', () => {
            if (this.pendingOpen)
                this.refresh();
        }, true);
        document.addEventListener('visibilitychange', this.refresh);
        window.addEventListener('pageshow', this.refresh);
        window.addEventListener('pagehide', () => { clearTimeout(this.timeout); this.sound.cancel(); this.observedDeadline = 0; });
    }
    handleClick = (event: MouseEvent) => {
        if (!(event.target instanceof Element))
            return;
        const action = event.target.closest<HTMLElement>('[data-rest-action]')?.dataset.restAction;
        if (!action)
            return;
        this.sound.enable();
        const session = this.options.getSession();
        if (!session)
            return;
        const remaining = Math.max(0, Math.ceil((session.rest - Date.now()) / 1000));
        const state = { remaining, running: remaining > 0, complete: session.rest > 0 && remaining === 0 };
        this.performAction(action, state, session);
    };
    performAction(action: string, state: {
        remaining: number;
        running: boolean;
        complete: boolean;
    }, session: RestSession) {
        if (action === 'minus' || action === 'plus') {
            this.adjust(state, action);
        }
        else if (action === 'primary')
            this.primary(state, session);
        else if (action === 'secondary') {
            if (state.complete)
                this.start();
            else
                this.dialog.close();
        }
    }
    adjust(state: {
        running: boolean;
        remaining: number;
    }, action: string) {
        this.setSeconds(Math.min(86400, Math.max(state.running ? 0 : 1, (state.remaining || this.options.getDuration()) + (action === 'plus' ? 15 : -15))));
    }
    handleClose = () => {
        const session = this.options.getSession();
        if (session && session.rest > 0 && session.rest <= Date.now()) {
            session.rest = 0;
            this.options.save();
            this.refresh();
        }
        if (!document.querySelector('dialog[open]')) {
            document.querySelector<HTMLButtonElement>('[data-act="rest-open"]')?.focus({ preventScroll: true });
        }
    };
    primary(state: {
        complete: boolean;
        running: boolean;
    }, session: RestSession) {
        if (state.complete)
            this.dialog.close();
        else if (state.running) {
            session.rest = 0;
            this.sound.cancel();
            this.options.save();
            this.pendingOpen = false;
            this.refresh();
            this.dialog.close();
        }
        else
            this.start();
    }
    show = (): void => {
        if (!this.options.getSession())
            return;
        if (document.hidden || document.querySelector('dialog[open]:not(#rest-timer-dialog)')) {
            this.pendingOpen = true;
            return;
        }
        if (!this.dialog.open)
            this.dialog.showModal();
        this.pendingOpen = false;
    };
    refresh = (): void => {
        const session = this.options.getSession();
        const state = this.monitor.update(session, Date.now());
        if (!session) {
            clearTimeout(this.timeout);
            this.observedDeadline = 0;
            this.pendingOpen = false;
            this.sound.cancel();
            if (this.dialog.open)
                this.dialog.close();
            return;
        }
        if (state.deadline !== this.observedDeadline) {
            this.observedDeadline = state.deadline;
            clearTimeout(this.timeout);
            this.sound.schedule(state.deadline);
            if (state.running)
                this.timeout = setTimeout(this.refresh, Math.max(0, state.deadline - Date.now()));
        }
        if (state.started || state.finished)
            this.pendingOpen = true;
        if (state.finished)
            this.sound.complete(state.deadline);
        this.render(state);
        if (this.pendingOpen)
            this.show();
    };
    render(state: ReturnType<RestTimerMonitor['update']>) {
        const title = state.complete ? 'Rest finished' : 'Rest timer';
        const status = state.complete ? 'Ready for your next set.' : state.running ? 'Take a breather. Your next set is coming up.' : 'Choose your rest duration.';
        this.find('#rest-timer-title').textContent = title;
        const statusElement = this.find('#rest-timer-status');
        if (statusElement.textContent !== status)
            statusElement.textContent = status;
        this.find('#rest-timer-display').textContent = this.clock(state.running ? state.remaining : this.options.getDuration());
        this.find('#rest-timer-display').hidden = state.complete;
        this.find('#rest-finished-glyph').hidden = !state.complete;
        this.dialog.dataset.state = state.complete ? 'finished' : state.running ? 'running' : 'idle';
        this.form.hidden = state.complete;
        if (document.activeElement !== this.input)
            this.input.value = String(state.running ? state.remaining : this.options.getDuration());
        this.renderControls(state);
    }
    renderControls(state: ReturnType<RestTimerMonitor['update']>) {
        this.find('#rest-seconds-label').textContent = state.running ? 'Remaining (seconds)' : 'Duration (seconds)';
        this.find('#rest-primary').textContent = state.complete ? 'Done' : state.running ? 'Skip rest' : 'Start timer';
        this.find('#rest-secondary').textContent = state.complete ? 'Start another rest' : state.running ? 'Hide timer' : 'Close';
        document.querySelectorAll<HTMLButtonElement>('[data-act="rest-open"]').forEach(button => {
            const label = state.complete ? 'Rest finished' : state.running ? 'Rest timer: ' + this.clock(state.remaining) + ' remaining' : 'Open rest timer';
            button.setAttribute('aria-label', label);
            button.title = label;
            button.dataset.state = this.dialog.dataset.state;
        });
    }
    start = (): void => {
        const session = this.options.getSession();
        if (!session)
            return;
        this.sound.enable();
        session.rest = Date.now() + this.options.getDuration() * 1000;
        this.options.save();
        this.refresh();
        this.show();
    };
    setSeconds = (seconds: number): void => {
        const session = this.options.getSession();
        if (!session || !Number.isSafeInteger(seconds) || seconds < 0 || seconds > 86400)
            return;
        if (session.rest > Date.now())
            session.rest = Date.now() + seconds * 1000;
        else {
            this.options.setDuration(Math.max(1, seconds));
            session.rest = 0;
        }
        this.options.save();
        this.refresh();
    };
    applyInput = (): void => {
        if (this.form.reportValidity())
            this.setSeconds(this.input.valueAsNumber);
    };
}
export function createRestTimer(options: Options) {
    const instance = new RestTimer(options);
    return { start: instance.start, refresh: instance.refresh, enableSound: instance.sound.enable, open: () => { instance.sound.enable(); instance.refresh(); instance.show(); } };
}
