export interface RestSession { start: number; rest: number }

/** Observes stored deadlines without treating a skipped rest as a completed one. */
export class RestTimerMonitor {
  private sessionStart: number | undefined;
  private deadline = 0;
  private announced = 0;

  update(session: RestSession | null, now: number) {
    if (this.sessionStart !== session?.start) {
      this.sessionStart = session?.start;
      this.deadline = 0;
      this.announced = 0;
    }
    const deadline = session?.rest ?? 0;
    const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
    const running = remaining > 0;
    const complete = deadline > 0 && !running;
    const started = running && deadline !== this.deadline;
    const finished = complete && deadline !== this.announced;
    this.deadline = deadline;
    if (finished) this.announced = deadline;
    return { deadline, remaining, running, complete, started, finished };
  }
}
