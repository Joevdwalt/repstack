interface Transition {
    animation: Animation;
    finish: () => void;
}
class CollapsibleMotion {
    reducedMotion: MediaQueryList;
    transitions!: Map<HTMLElement, Transition>;
    focusListeners!: WeakSet<HTMLElement>;
    constructor(reducedMotion: MediaQueryList) {
        this.reducedMotion = reducedMotion;
        this.transitions = new Map<HTMLElement, Transition>();
        this.focusListeners = new WeakSet<HTMLElement>();
        this.reducedMotion.addEventListener('change', this.finishAll);
    }
    finishAll = (): void => {
        for (const transition of [...this.transitions.values()])
            transition.finish();
    };
    setOpen = (content: HTMLElement, open: boolean, trigger?: HTMLElement): void => {
        const previous = this.transitions.get(content);
        if (!previous && content.hidden === !open)
            return;
        // Capture the painted state before cancelling, so rapid toggles reverse smoothly.
        const appearance = captureAppearance(content);
        previous?.finish();
        if (!prepareContent(content, open, trigger))
            return;
        content.hidden = false;
        const targetHeight = open ? content.getBoundingClientRect().height : 0;
        content.classList.add('collapsible-motion');
        const animation = content.animate([
            { height: (this.reducedMotion.matches ? targetHeight : appearance.height) + 'px', opacity: appearance.opacity, filter: appearance.filter },
            { height: targetHeight + 'px', opacity: open ? '1' : '0', filter: open ? 'blur(0px)' : 'blur(2px)' },
        ], { duration: 350, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', fill: 'both' });
        this.track(content, open, animation);
    };
    track(content: HTMLElement, open: boolean, animation: Animation) {
        const finish = () => {
            if (this.transitions.get(content)?.animation !== animation)
                return;
            this.transitions.delete(content);
            animation.onfinish = null;
            animation.oncancel = null;
            content.hidden = !open;
            content.classList.remove('collapsible-motion');
            animation.cancel();
        };
        this.transitions.set(content, { animation, finish });
        animation.onfinish = finish;
        animation.oncancel = finish;
        if (!this.focusListeners.has(content)) {
            // Focusing a revealed field settles it before its focus outline can be clipped.
            content.addEventListener('focusin', () => this.transitions.get(content)?.finish(), { capture: true });
            this.focusListeners.add(content);
        }
    }
    reveal = (content: HTMLElement, trigger?: HTMLElement): void => {
        content.hidden = true;
        this.setOpen(content, true, trigger);
    };
}
export function createCollapsibleMotion(reducedMotion: MediaQueryList) {
    const instance = new CollapsibleMotion(reducedMotion);
    return { setOpen: instance.setOpen, reveal: instance.reveal, finishAll: instance.finishAll };
}
function captureAppearance(content: HTMLElement) {
    const appearance = getComputedStyle(content);
    const filter = content.hidden ? 'blur(2px)' : appearance.filter;
    return { height: content.hidden ? 0 : content.getBoundingClientRect().height,
        opacity: content.hidden ? '0' : appearance.opacity,
        filter: filter === 'none' ? 'blur(0px)' : filter };
}
function prepareContent(content: HTMLElement, open: boolean, trigger?: HTMLElement) {
    if (!open && content.contains(document.activeElement))
        trigger?.focus({ preventScroll: true });
    content.dataset.state = open ? 'open' : 'closed';
    content.inert = !open;
    if (typeof content.animate === 'function')
        return true;
    content.hidden = !open;
    return false;
}
