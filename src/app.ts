import { requireAccount } from './auth/auth.js';
import { startTopography } from './background/topography.js';
import { requireElement } from './shared/elements.js';
import { loadWorkout } from './shared/workout-storage.js';
import { startApp } from './workout/workout-app.js';
const main = requireElement('#main', HTMLElement);
// A decorative background must never prevent signing in or logging a workout.
try {
    startTopography();
}
catch (error) {
    console.warn('Background unavailable', error);
}
void requireAccount((user, importLocal) => {
    const storageKey = 'setbook.workouts.account.' + user.id;
    if (importLocal && localStorage.getItem(storageKey) === null) {
        const previous = loadWorkout(localStorage);
        if (!previous) {
            main.innerHTML = '<section class="card" role="alert"><h1>Could not load workouts</h1><p>Your saved workout data is still on this device. Reload to continue without importing it.</p></section>';
            return;
        }
        localStorage.setItem(storageKey, JSON.stringify(previous));
    }
    const savedWorkout = loadWorkout(localStorage, storageKey);
    if (savedWorkout)
        startApp(savedWorkout, user, storageKey);
    else
        main.innerHTML = '<section class="card" role="alert"><h1>Could not load workouts</h1><p>Your saved workout data is still on this device.</p></section>';
});
