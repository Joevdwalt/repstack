export function createTimerDialog() {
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
    return dialog;
}
