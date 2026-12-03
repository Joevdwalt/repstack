/** A short, locally synthesized completion chime. No audio service or download. */
export function createCompletionSound() {
  let context: AudioContext | undefined;
  let desiredDeadline = 0;
  let scheduledDeadline = 0;
  const notes = new Set<OscillatorNode>();

  function clearNotes() {
    for (const note of notes) {
      try { note.stop(); } catch { /* The note may already have ended. */ }
    }
    notes.clear();
  }

  function play(at: number) {
    if (!context || context.state !== 'running') return false;
    const audio = context;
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
      notes.add(note);
      note.onended = () => { notes.delete(note); note.disconnect(); gain.disconnect(); };
      note.start(start);
      note.stop(start + 0.42);
    });
    return true;
  }

  function schedule(deadline: number) {
    desiredDeadline = deadline;
    if (scheduledDeadline === deadline) return;
    clearNotes();
    scheduledDeadline = 0;
    if (context?.state === 'running' && deadline > Date.now()) {
      if (play(context.currentTime + (deadline - Date.now()) / 1000)) scheduledDeadline = deadline;
    }
  }

  function enable() {
    try {
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      context ??= new Audio();
      if (context.state === 'running') schedule(desiredDeadline);
      else void context.resume().then(() => schedule(desiredDeadline)).catch(() => {});
    } catch { /* The visual completion message still works without audio. */ }
  }

  function complete(deadline: number) {
    if (scheduledDeadline !== deadline && context?.state === 'running') {
      if (play(context.currentTime)) scheduledDeadline = deadline;
    }
  }

  return { enable, schedule, complete, cancel: () => { desiredDeadline = 0; scheduledDeadline = 0; clearNotes(); } };
}
