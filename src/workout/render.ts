import { REST_CLOCK } from '../rest-timer/rest-timer.js';
import { requireElement } from '../shared/elements.js';
import { type Exercise } from '../shared/workouts.js';
import { exerciseMoveControls } from '../workout/reorder.js';
import { main, type WorkoutApp } from '../workout/workout-app.js';
export function card(this: WorkoutApp, exercise: Exercise, index: number): string {
    const prior = this.last(exercise.name);
    return `<article class="card exercise-card" data-ex="${index}">
      <div class="heading"><h3><button type="button" class="exercise-toggle" data-act="toggle-exercise" aria-expanded="${!exercise.collapsed}" aria-controls="exercise-sets-${index}" aria-label="${exercise.collapsed ? 'Expand' : 'Collapse'} ${this.esc(exercise.name)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg><span class="exercise-label"><span>${this.esc(exercise.name)}</span><span class="exercise-overview"${exercise.collapsed ? '' : ' hidden'}>${exercise.sets.filter(set => set.done).length} of ${exercise.sets.length} sets completed</span></span></button></h3>
        <details class="action-menu exercise-options"><summary aria-label="Actions for ${this.esc(exercise.name)}" title="Exercise actions"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></summary><div class="action-menu-panel exercise-actions">${exerciseMoveControls(index, this.state.session?.ex.length ?? 0)}<button type="button" class="exercise-remove" data-act="remove" aria-label="Remove ${this.esc(exercise.name)}" title="Remove exercise"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg></button></div></details>
      </div>
      <div id="exercise-sets-${index}" class="exercise-details" data-state="${exercise.collapsed ? 'closed' : 'open'}"${exercise.collapsed ? ' hidden inert' : ''}>
      <ol class="set-list">${exercise.sets.map((set, i) => {
        const name = this.esc(exercise.name) + ' set ' + (i + 1);
        const previousWeight = String(prior[i]?.kg ?? '');
        return `<li class="set-row" data-set="${i}">
          <div class="set-row-content">
            <div class="set-stat"><span>Set</span><strong class="set-value">${i + 1}</strong></div>
            <div class="set-stat"><span>Previous</span><span class="set-value">${previousWeight ? this.esc(previousWeight) + ' kg' : '-'}</span></div>
            <label><span>Weight (kg)</span><input type="number" inputmode="decimal" min="0" step="any" data-field="kg" aria-label="${name} weight (kg)" value="${this.esc(set.kg)}" placeholder="–"></label>
            <label><span>Reps</span><input type="number" inputmode="numeric" min="1" step="1" data-field="reps" aria-label="${name} reps" value="${this.esc(set.reps)}" placeholder="–"></label>
            <button type="button" class="check" data-act="check" aria-label="Complete ${name}" aria-pressed="${set.done}"><span aria-hidden="true">✓</span></button>
          </div>
          <button type="button" class="quiet remove-set" data-act="remove-set" aria-label="Delete ${name}" title="Delete set"><span class="remove-set-icon" aria-hidden="true">×</span><span class="remove-set-label" aria-hidden="true">Delete</span></button>
        </li>`;
    }).join('')}</ol>
      ${this.button('set', '+ Add set', 'outline add-set')}
      </div>
    </article>`;
}
export function draw(this: WorkoutApp): void {
    this.restTimer.refresh();
    this.collapsibleMotion.finishAll();
    const session = this.state.session;
    updateNavigation.call(this);
    if (this.page === 'settings')
        return this.drawSettings();
    if (this.page === 'templates')
        return this.drawTemplates();
    if (this.page === 'history')
        return this.drawHistory();
    if (!session) return drawEmpty.call(this);
    main.innerHTML = `<section class="session-header">
      ${this.titleBlock(session.title, this.date(session.start) + ' · <span id="elapsed"></span>')}
      <div class="completion"><div id="progress-ring" class="progress-ring" aria-hidden="true"><strong id="progress-count"></strong></div>
        <span id="progress-title">Completed sets</span><progress class="sr-only" id="set-progress" aria-labelledby="progress-title"></progress></div>
      <div class="session-actions">
        ${this.button('finish', 'Finish workout', 'solid')}
        ${REST_CLOCK}
        <details class="action-menu workout-options"><summary class="outline">More<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary><div class="action-menu-panel">${this.button('save-template', 'Save as template')}${this.button('rename', 'Rename workout', 'quiet')}${this.button('cancel', 'Cancel workout', 'quiet')}</div></details>
      </div>
    </section>
    <div class="layout">
      <section class="exercise-list" aria-label="Workout exercises"><div class="exercise-toolbar">
        ${session.ex.length ? `<div class="exercise-group-controls">
          <button type="button" class="quiet exercise-group-button" data-act="expand-all" title="Expand all exercises"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 7 4-4 4 4M12 3v6M4 12h16m-12 5 4 4 4-4M12 15v6"/></svg><span>Expand all</span></button>
          <button type="button" class="quiet exercise-group-button" data-act="collapse-all" title="Collapse all exercises"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 4 4 4 4-4M12 2v6M4 12h16m-12 8 4-4 4 4M12 16v6"/></svg><span>Collapse all</span></button>
        </div>` : ''}
        <div class="exercise-add-top">${this.button('exercise', '+ Add exercise')}</div>
        </div>
        ${session.ex.map(this.card).join('') || '<p class="muted">Add an exercise to log your sets.</p>'}
        <div class="mobile-workout-actions">${this.button('exercise', '+ Add exercise', 'solid')}</div>
      </section>
    </div>`;
    session.ex.forEach((entry, index) => {
        if (!entry.collapsed && !this.revealedExercises.has(entry)) {
            const panel = this.$('[data-ex="' + index + '"]');
            this.collapsibleMotion.reveal(requireElement('#exercise-sets-' + index, HTMLElement, panel), requireElement('[data-act="toggle-exercise"]', HTMLButtonElement, panel));
        }
        this.revealedExercises.add(entry);
    });
    if (this.resumePending) {
        this.resumePending = false;
        window.requestAnimationFrame?.(() => main.querySelector('[data-ex="' + this.resumeExercise + '"]')?.scrollIntoView({ block: 'start' }));
    }
    this.updateProgress();
    this.tick();
}
export function setExerciseCollapsed(this: WorkoutApp, entry: Exercise, index: number, collapsed: boolean): void {
    entry.collapsed = collapsed;
    const panel = this.$('[data-ex="' + index + '"]');
    const toggle = requireElement('[data-act="toggle-exercise"]', HTMLButtonElement, panel);
    this.collapsibleMotion.setOpen(requireElement('#exercise-sets-' + index, HTMLElement, panel), !collapsed, toggle);
    const overview = requireElement('.exercise-overview', HTMLElement, panel);
    overview.textContent = entry.sets.filter(set => set.done).length + ' of ' + entry.sets.length + ' sets completed';
    this.collapsibleMotion.setOpen(overview, collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', (collapsed ? 'Expand ' : 'Collapse ') + entry.name);
}
export function updateProgress(this: WorkoutApp): void {
    if (!this.state.session)
        return;
    const sets = this.all(this.state.session);
    const done = sets.filter(set => set.done);
    const progress = requireElement('#set-progress', HTMLProgressElement);
    progress.max = sets.length || 1;
    progress.value = done.length;
    progress.setAttribute('aria-valuetext', done.length + ' of ' + sets.length + ' sets');
    this.$('#progress-count').textContent = done.length + '/' + sets.length;
    this.$('#progress-ring').style.setProperty('--completion', (done.length / progress.max * 100) + '%');
}

function updateNavigation(this: WorkoutApp) {
    for (const tab of ['workout', 'history', 'templates', 'settings']) {
        const control = this.$(tab === 'workout' ? '#active' : '#' + tab);
        if (this.page === tab)
            control.setAttribute('aria-current', 'page');
        else
            control.removeAttribute('aria-current');
    }
}
function drawEmpty(this: WorkoutApp) {

        const recent = this.state.logs[0];
        main.innerHTML = `<section class="hero"><div class="hero-content">
        <h1>Workout log</h1><p>Start a session to log your sets.</p>
        <div class="actions">${this.button('new', 'Start workout', 'solid')}${this.button('browse-templates', 'Choose template')}</div>
      </div></section>${recent ? `<section class="card recent">
        <div><h2>Last workout</h2><p>${this.esc(recent.title)} · ${this.date(recent.start)}</p></div>
        ${this.button('view-history', 'View history')}</section>` : ''}`;
}
