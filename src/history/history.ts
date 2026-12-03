import { main, type WorkoutApp } from '../workout/workout-app.js';
export function drawHistory(this: WorkoutApp): void {
    const active = this.state.session;
    main.innerHTML = this.titleBlock('Workout history', this.state.logs.length + ' saved sessions') +
        `<section class="card history"><div class="heading"><h2>Sessions</h2>
        ${this.button(active ? 'resume' : 'new', active ? 'Resume workout' : 'Start workout', 'solid')}</div>
        ${this.state.logs.map((log, index) => `<details data-log="${index}">
          <summary>${this.esc(log.title)} <span class="muted">· ${this.date(log.start)}</span></summary>
          <p>${this.clock(Math.floor((log.end - log.start) / 1000))} duration</p>
          ${log.ex.map(exercise => `<p><strong>${this.esc(exercise.name)}</strong><br>${exercise.sets.map(set => this.esc(this.format(set))).join(' &nbsp;·&nbsp; ')}</p>`).join('')}
          ${this.button('save-template', 'Save as template')}</details>`).join('') || '<p>Your finished workouts will appear here.</p>'}
      </section>`;
}
