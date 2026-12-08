const swipeLayout = '(max-width: 520px), (hover: none) and (pointer: coarse)';

interface Swipe {
    row: HTMLElement;
    pointerId: number;
    startX: number;
    startY: number;
    width: number;
    offset: number;
}

function beginSwipe(row: HTMLElement, event: PointerEvent, open: boolean): Swipe {
    const width = row.querySelector<HTMLButtonElement>('.remove-set')!.offsetWidth;
    return { row, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, width,
        offset: open ? width : 0 };
}

function finishSwipe(swipe: Swipe, event: PointerEvent, wasOpen: boolean): boolean {
    const { row, startX, offset, width } = swipe;
    if (!row.hasAttribute('data-swiping'))
        return wasOpen;
    const revealed = event.type === 'pointerup' ? offset + startX - event.clientX >= width / 2 : wasOpen;
    row.toggleAttribute('data-swipe-open', revealed);
    row.removeAttribute('data-swiping');
    row.style.removeProperty('--set-swipe-offset');
    return revealed;
}

function dragDirection(dx: number, dy: number): 'horizontal' | 'vertical' | undefined {
    const horizontal = Math.abs(dx);
    const vertical = Math.abs(dy);
    if (horizontal >= 8 && horizontal >= vertical * 0.8)
        return 'horizontal';
    if (vertical >= 12 && vertical > horizontal * 1.25)
        return 'vertical';
}

function keepTouchDrag(event: TouchEvent, swipe: Swipe | undefined): void {
    if (!swipe || !event.cancelable || event.touches.length !== 1)
        return;
    const { clientX, clientY } = event.touches[0];
    // Keep the browser from taking over for scrolling after the row starts dragging.
    if (swipe.row.hasAttribute('data-swiping') ||
        dragDirection(swipe.startX - clientX, clientY - swipe.startY) === 'horizontal')
        event.preventDefault();
}

export function registerSetSwipe(main: HTMLElement): void {
    const layout = window.matchMedia(swipeLayout);
    let swipe: Swipe | undefined;
    let openRow: HTMLElement | undefined;

    function start(event: PointerEvent): void {
        if (!event.isPrimary || !(event.target instanceof Element))
            return;
        const row = event.target.closest<HTMLElement>('.set-row');
        if (openRow !== row) {
            openRow?.removeAttribute('data-swipe-open');
            openRow = undefined;
        }
        if (!layout.matches || event.pointerType !== 'touch' || !row)
            return;
        swipe = beginSwipe(row, event, openRow === row);
    }

    function drag(event: PointerEvent): void {
        if (!swipe || swipe.pointerId !== event.pointerId)
            return;
        const dx = swipe.startX - event.clientX;
        if (!swipe.row.hasAttribute('data-swiping')) {
            const direction = dragDirection(dx, event.clientY - swipe.startY);
            if (direction === 'vertical')
                swipe = undefined;
            if (direction !== 'horizontal' || !swipe)
                return;
            swipe.row.setPointerCapture(event.pointerId);
            swipe.row.setAttribute('data-swiping', '');
        }
        const distance = Math.max(0, Math.min(swipe.width, swipe.offset + dx));
        swipe.row.style.setProperty('--set-swipe-offset', distance + 'px');
    }

    function stop(event: PointerEvent): void {
        if (!swipe || swipe.pointerId !== event.pointerId)
            return;
        const { row } = swipe;
        openRow = finishSwipe(swipe, event, openRow === row) ? row : undefined;
        swipe = undefined;
    }

    document.addEventListener('pointerdown', start);
    document.addEventListener('pointermove', drag);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
    main.addEventListener('touchmove', event => keepTouchDrag(event, swipe), { passive: false });
    main.addEventListener('lostpointercapture', event => {
        if (event.target === swipe?.row)
            stop(event);
    });
}
