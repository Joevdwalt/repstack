class CompletionSound {
    context: AudioContext | undefined;
    desiredDeadline!: number;
    scheduledDeadline!: number;
    notes!: Set<OscillatorNode>;
    constructor() {
        this.desiredDeadline = 0;
        this.scheduledDeadline = 0;
        this.notes = new Set<OscillatorNode>();
    }
    clearNotes = (): void => {
        for (const note of this.notes) {
            try {
                note.stop();
            }
            catch { /* The note may already have ended. */ }
        }
        this.notes.clear();
    };
    play = (at: number): boolean => {
        if (!this.context || this.context.state !== 'running')
            return false;
        const audio = this.context;
        [880, 1174.66, 1567.98].forEach((frequency, index) => {
            const start = at + index * 0.15;
            const note = audio.createOscillator();
            const gain = audio.createGain();
            note.type = 'sine';
            note.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.1, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
            note.connect(gain);
            gain.connect(audio.destination);
            this.notes.add(note);
            note.onended = () => { this.notes.delete(note); note.disconnect(); gain.disconnect(); };
            note.start(start);
            note.stop(start + 0.42);
        });
        return true;
    };
    schedule = (deadline: number): void => {
        this.desiredDeadline = deadline;
        if (this.scheduledDeadline === deadline)
            return;
        this.clearNotes();
        this.scheduledDeadline = 0;
        if (this.context?.state === 'running' && deadline > Date.now()) {
            if (this.play(this.context.currentTime + (deadline - Date.now()) / 1000))
                this.scheduledDeadline = deadline;
        }
    };
    enable = (): void => {
        try {
            const Audio = window.AudioContext ?? (window as Window & {
                webkitAudioContext?: typeof AudioContext;
            }).webkitAudioContext;
            if (!Audio)
                return;
            this.context ??= new Audio();
            if (this.context.state === 'running')
                this.schedule(this.desiredDeadline);
            else
                void this.context.resume().then(() => this.schedule(this.desiredDeadline)).catch(() => { });
        }
        catch { /* The visual completion message still works without audio. */ }
    };
    complete = (deadline: number): void => {
        if (this.scheduledDeadline !== deadline && this.context?.state === 'running') {
            if (this.play(this.context.currentTime))
                this.scheduledDeadline = deadline;
        }
    };
}
export function createCompletionSound() {
    const instance = new CompletionSound();
    return { enable: instance.enable, schedule: instance.schedule, complete: instance.complete, cancel: () => { instance.desiredDeadline = 0; instance.scheduledDeadline = 0; instance.clearNotes(); } };
}
