interface Transition {
  animation: Animation;
  finish: () => void;
}

/** Native disclosure motion inspired by Animate UI's Collapsible behavior. */
export function createCollapsibleMotion(reducedMotion: MediaQueryList) {
  const transitions = new Map<HTMLElement, Transition>();
  const focusListeners = new WeakSet<HTMLElement>();

  function finishAll() {
    for (const transition of [...transitions.values()]) transition.finish();
  }

  function setOpen(content: HTMLElement, open: boolean, trigger?: HTMLElement) {
    const previous = transitions.get(content);
    if (!previous && content.hidden === !open) return;

    // Capture the painted state before cancelling, so rapid toggles reverse smoothly.
    const height = content.hidden ? 0 : content.getBoundingClientRect().height;
    const appearance = getComputedStyle(content);
    const opacity = content.hidden ? '0' : appearance.opacity;
    const filter = content.hidden ? 'blur(2px)' : appearance.filter;
    previous?.finish();

    if (!open && content.contains(document.activeElement)) trigger?.focus({ preventScroll: true });
    content.dataset.state = open ? 'open' : 'closed';
    content.inert = !open;
    if (typeof content.animate !== 'function') {
      content.hidden = !open;
      return;
    }

    content.hidden = false;
    const targetHeight = open ? content.getBoundingClientRect().height : 0;
    content.classList.add('collapsible-motion');
    const animation = content.animate([
      { height: (reducedMotion.matches ? targetHeight : height) + 'px', opacity, filter: filter === 'none' ? 'blur(0px)' : filter },
      { height: targetHeight + 'px', opacity: open ? '1' : '0', filter: open ? 'blur(0px)' : 'blur(2px)' },
    ], { duration: 350, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', fill: 'both' });

    const finish = () => {
      if (transitions.get(content)?.animation !== animation) return;
      transitions.delete(content);
      animation.onfinish = null;
      animation.oncancel = null;
      content.hidden = !open;
      content.classList.remove('collapsible-motion');
      animation.cancel();
    };
    transitions.set(content, { animation, finish });
    animation.onfinish = finish;
    animation.oncancel = finish;
    if (!focusListeners.has(content)) {
      // Focusing a revealed field settles it before its focus outline can be clipped.
      content.addEventListener('focusin', () => transitions.get(content)?.finish(), { capture: true });
      focusListeners.add(content);
    }
  }

  function reveal(content: HTMLElement, trigger?: HTMLElement) {
    content.hidden = true;
    setOpen(content, true, trigger);
  }

  reducedMotion.addEventListener('change', finishAll);
  return { setOpen, reveal, finishAll };
}
