import { type User } from '../auth/auth.js';
import { createCloudSync } from '../cloud-sync/cloud-sync.js';
import { drawHistory } from '../history/history.js';
import { createRestTimer } from '../rest-timer/rest-timer.js';
import { drawSettings } from '../settings/settings.js';
import { requireElement } from '../shared/elements.js';
import { button, clock, date, escapeHtml, formatSet, titleBlock } from '../shared/presentation.js';
import { type Exercise, type Routine, type Session, type WorkoutSet, type WorkoutSnapshot } from '../shared/workouts.js';
import { deleteTemplateAction, saveTemplateAction, useTemplateAction } from '../templates/template-actions.js';
import { copyRoutine, drawTemplates, promptTemplate } from '../templates/templates.js';
import { createCollapsibleMotion } from '../workout/collapsible.js';
import { dialog, redrawExercise } from '../workout/dialogs.js';
import { handleClick, navigateAction, onInput, onKeydown, onToggle, registerEvents } from '../workout/events.js';
import { addSetAction, collapseAction, moveExerciseAction, moveSetAction, restAction, toggleAction } from '../workout/exercise-actions.js';
import { clearSetHighlight, positionMobileControls } from '../workout/layout.js';
import { card, draw, setExerciseCollapsed, updateProgress } from '../workout/render.js';
import { confirmAction, entryAction } from '../workout/session-actions.js';
import { checkSetAction, editSetAction } from '../workout/set-actions.js';
import { closestIndex, commit, last, nextSet, tick } from '../workout/workout-data.js';
export const main = requireElement('#main', HTMLElement);
export class WorkoutApp {
    state: WorkoutSnapshot;
    user: User;
    storageKey: string;
    revealedExercises!: WeakSet<Exercise>;
    $!: (selector: string) => HTMLElement;
    modal!: HTMLDialogElement;
    esc!: (v: unknown) => string;
    exercise!: (name: string) => Exercise;
    fresh!: () => Session;
    cloudSync!: {
        changed: () => void;
        render: () => void;
        sync: () => Promise<void>;
    };
    save!: () => void;
    page!: string;
    clock!: (v: number) => string;
    date!: (v: number) => string;
    all!: (s: Routine) => WorkoutSet[];
    button!: (act: string, label: string, cls?: string) => string;
    reduceMotion!: MediaQueryList;
    collapsibleMotion!: {
        setOpen: (content: HTMLElement, open: boolean, trigger?: HTMLElement) => void;
        reveal: (content: HTMLElement, trigger?: HTMLElement) => void;
        finishAll: () => void;
    };
    restTimer!: {
        start: () => void;
        refresh: () => void;
        enableSound: () => void;
        open: () => void;
    };
    names!: string[];
    viewport!: VisualViewport | null;
    card = card.bind(this);
    draw = draw.bind(this);
    setExerciseCollapsed = setExerciseCollapsed.bind(this);
    updateProgress = updateProgress.bind(this);
    drawHistory = drawHistory.bind(this);
    copyRoutine = copyRoutine.bind(this);
    promptTemplate = promptTemplate.bind(this);
    drawTemplates = drawTemplates.bind(this);
    drawSettings = drawSettings.bind(this);
    dialog = dialog.bind(this);
    redrawExercise = redrawExercise.bind(this);
    nextSet = nextSet.bind(this);
    last = last.bind(this);
    format = formatSet;
    titleBlock = titleBlock;
    tick = tick.bind(this);
    commit = commit.bind(this);
    closestIndex = closestIndex.bind(this);
    clearSetHighlight = clearSetHighlight.bind(this);
    positionMobileControls = positionMobileControls.bind(this);
    saveTemplateAction = saveTemplateAction.bind(this);
    deleteTemplateAction = deleteTemplateAction.bind(this);
    useTemplateAction = useTemplateAction.bind(this);
    collapseAction = collapseAction.bind(this);
    restAction = restAction.bind(this);
    toggleAction = toggleAction.bind(this);
    moveExerciseAction = moveExerciseAction.bind(this);
    moveSetAction = moveSetAction.bind(this);
    editSetAction = editSetAction.bind(this);
    addSetAction = addSetAction.bind(this);
    checkSetAction = checkSetAction.bind(this);
    entryAction = entryAction.bind(this);
    confirmAction = confirmAction.bind(this);
    onInput = onInput.bind(this);
    onKeydown = onKeydown.bind(this);
    onToggle = onToggle.bind(this);
    handleClick = handleClick.bind(this);
    navigateAction = navigateAction.bind(this);
    registerEvents = registerEvents.bind(this);
    constructor(state: WorkoutSnapshot, user: User, storageKey: string) {
        this.state = state;
        this.user = user;
        this.storageKey = storageKey;
        this.initialiseState();
        this.initialiseControls();
        this.registerEvents();
        this.draw();
        setInterval(() => this.tick(), 1000);
        this.cloudSync.sync();
    }
    initialiseState() {
        this.revealedExercises = new WeakSet<Exercise>();
        this.$ = (selector: string) => requireElement(selector, HTMLElement);
        this.modal = requireElement('#modal', HTMLDialogElement);
        this.esc = escapeHtml;
        this.exercise = (name: string): Exercise => ({ name, sets: [this.nextSet(name, 0)] });
        this.fresh = (): Session => ({ title: 'Early Morning Workout', start: Date.now(), ex: [], rest: 0 });
        this.cloudSync = createCloudSync(this.user, () => structuredClone(this.state), remote => {
            localStorage.setItem(this.storageKey, JSON.stringify(remote));
            this.state = remote;
            this.draw();
        });
        this.save = () => {
            const snapshot = JSON.stringify(this.state);
            if (snapshot === localStorage.getItem(this.storageKey))
                return;
            localStorage.setItem(this.storageKey, snapshot);
            this.cloudSync.changed();
        };
        this.page = 'workout';
    }
    initialiseControls() {
        this.clock = clock;
        this.date = date;
        this.all = (s: Routine) => s.ex.flatMap(e => e.sets);
        this.button = button;
        this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.collapsibleMotion = createCollapsibleMotion(this.reduceMotion);
        this.restTimer = createRestTimer({
            getSession: () => this.state.session,
            getDuration: () => this.state.timerSettings.seconds,
            setDuration: seconds => { this.state.timerSettings.seconds = seconds; },
            save: this.save,
        });
        this.names = ['Ab Wheel', 'Bench Press', 'Squat', 'Deadlift', 'Lat Pulldown', 'Shoulder Press', 'Seated Row', 'Biceps Curl'];
        this.viewport = window.visualViewport;
    }
}
export function startApp(state: WorkoutSnapshot, user: User, storageKey: string) { new WorkoutApp(state, user, storageKey); }
