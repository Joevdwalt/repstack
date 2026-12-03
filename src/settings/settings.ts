import { requireElement } from '../shared/elements.js';
import { isTimerTrigger } from '../shared/workouts.js';
import { main, type WorkoutApp } from '../workout/workout-app.js';
export function drawSettings(this: WorkoutApp): void {
    const prefs = this.state.timerSettings;
    main.innerHTML = this.titleBlock('Settings') + '<form id="timer-settings" class="card prefs"><h2>Rest timer</h2><label>Default duration (seconds)<input name="seconds" required type="number" min="1" step="1" inputmode="numeric" value="' + prefs.seconds + '"></label><label class="switch"><input name="enabled" type="checkbox" ' + (prefs.enabled ? 'checked' : '') + '> Start rest automatically</label><label>Start the timer after<select name="trigger"><option value="exercise">All sets of an exercise</option><option value="set">Each completed set</option></select></label><button class="solid">Save settings</button> <span role="status" id="saved"></span></form>';
    main.insertAdjacentHTML('beforeend', '<section id="cloud-sync" class="card prefs"></section>');
    this.cloudSync.render();
    const form = requireElement('#timer-settings', HTMLFormElement);
    const duration = requireElement('[name="seconds"]', HTMLInputElement, form);
    const enabled = requireElement('[name="enabled"]', HTMLInputElement, form);
    const trigger = requireElement('[name="trigger"]', HTMLSelectElement, form);
    trigger.value = prefs.trigger;
    trigger.disabled = !enabled.checked;
    form.oninput = () => { trigger.disabled = !enabled.checked; this.$('#saved').textContent = ''; };
    form.onsubmit = event => {
        event.preventDefault();
        const seconds = duration.valueAsNumber;
        if (!Number.isSafeInteger(seconds) || seconds < 1 || !isTimerTrigger(trigger.value))
            return;
        this.state.timerSettings = { seconds, enabled: enabled.checked, trigger: trigger.value };
        this.save();
        this.$('#saved').textContent = 'Settings saved';
    };
}
