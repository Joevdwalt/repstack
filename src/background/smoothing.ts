// Adapted from Animate UI. See animate-ui-LICENSE.txt and topography.ts.
import type { Contours } from './contours.js';
import { RELAX } from './terrain.js';
function relax(pts: Float64Array, options: {
    start: number;
    n: number;
    closed: boolean;
}, scratch: Float64Array) {
    const { start, n, closed } = options;
    for (let pass = 0; pass < RELAX; pass++) {
        scratch.set(pts.subarray(start, start + n * 2));
        for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
            const a = ((i - 1 + n) % n) * 2;
            const b = ((i + 1) % n) * 2;
            pts[start + i * 2] =
                (scratch[a]! + 2 * scratch[i * 2]! + scratch[b]!) / 4;
            pts[start + i * 2 + 1] =
                (scratch[a + 1]! + 2 * scratch[i * 2 + 1]! + scratch[b + 1]!) / 4;
        }
    }
}
function at(pts: Float64Array, start: number, n: number, i: number) {
    return start + ((i + n) % n) * 2;
}
export function smooth(path: Path2D, contours: Pick<Contours, "points" | "scratch">, options: {
    start: number;
    end: number;
    closed: boolean;
}) {
    const { points: pts, scratch } = contours;
    const { start, end, closed } = options;
    const n = (end - start) / 2;
    if (n < 2)
        return;
    if (n > 3)
        relax(pts, { start, n, closed }, scratch);
    if (closed && n > 2) {
        const last = at(pts, start, n, -1);
        path.moveTo((pts[last]! + pts[start]!) / 2, (pts[last + 1]! + pts[start + 1]!) / 2);
        for (let i = 0; i < n; i++) {
            const p = at(pts, start, n, i);
            const q = at(pts, start, n, i + 1);
            path.quadraticCurveTo(pts[p]!, pts[p + 1]!, (pts[p]! + pts[q]!) / 2, (pts[p + 1]! + pts[q + 1]!) / 2);
        }
        return;
    }
    path.moveTo(pts[start]!, pts[start + 1]!);
    for (let i = 1; i < n - 1; i++) {
        const p = start + i * 2;
        path.quadraticCurveTo(pts[p]!, pts[p + 1]!, (pts[p]! + pts[p + 2]!) / 2, (pts[p + 1]! + pts[p + 3]!) / 2);
    }
    path.lineTo(pts[end - 2]!, pts[end - 1]!);
}
