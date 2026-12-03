// Adapted from Animate UI. See animate-ui-LICENSE.txt and topography.ts.
import { smooth } from './smoothing.js';
export type Contours = {
    segments: Float64Array;
    count: number;
    used: Uint8Array;
    first: Int32Array;
    second: Int32Array;
    points: Float64Array;
    scratch: Float64Array;
};
export type Edge = [
    id: number,
    x: number,
    y: number
];
export function createContours(edges: number): Contours {
    return { segments: new Float64Array(0), count: 0, used: new Uint8Array(0),
        first: new Int32Array(edges).fill(-1), second: new Int32Array(edges).fill(-1),
        points: new Float64Array(0), scratch: new Float64Array(0) };
}
export function addSegment(c: Contours, a: Edge, b: Edge) {
    if ((c.count + 1) * 6 > c.segments.length) {
        const capacity = Math.max(256, c.count * 2);
        const segments = new Float64Array(capacity * 6);
        segments.set(c.segments);
        c.segments = segments;
        c.used = new Uint8Array(capacity);
        c.points = new Float64Array(capacity * 4 + 16);
        c.scratch = new Float64Array(capacity * 4 + 16);
    }
    c.segments.set(a, c.count * 6);
    c.segments.set(b, c.count * 6 + 3);
    c.count++;
}
function link(c: Contours, edge: number, segment: number) {
    if (c.first[edge]! < 0)
        c.first[edge] = segment;
    else
        c.second[edge] = segment;
}
function neighbour(c: Contours, edge: number, segment: number) {
    const a = c.first[edge]!;
    const next = a === segment ? c.second[edge]! : a;
    return next >= 0 && !c.used[next] ? next : -1;
}
function walk(c: Contours, start: number, cursor: number, reverse: boolean) {
    const s = c.segments;
    let current = start;
    let edge = s[start * 6 + (reverse ? 0 : 3)]!;
    for (;;) {
        const next = neighbour(c, edge, current);
        if (next < 0)
            return { cursor, edge };
        c.used[next] = 1;
        const far = next * 6 + (s[next * 6] === edge ? 3 : 0);
        if (reverse) {
            c.points[--cursor] = s[far + 2]!;
            c.points[--cursor] = s[far + 1]!;
        }
        else {
            c.points[cursor++] = s[far + 1]!;
            c.points[cursor++] = s[far + 2]!;
        }
        edge = s[far]!;
        current = next;
    }
}
function trace(path: Path2D, c: Contours, start: number) {
    c.used[start] = 1;
    const middle = (c.points.length >> 2) << 1;
    const o = start * 6;
    c.points.set(c.segments.subarray(o + 1, o + 3), middle);
    c.points.set(c.segments.subarray(o + 4, o + 6), middle + 2);
    const forward = walk(c, start, middle + 4, false);
    const closed = forward.edge === c.segments[o] && forward.cursor - middle > 6;
    const head = closed ? middle : walk(c, start, middle, true).cursor;
    smooth(path, c, { start: head, end: forward.cursor - (closed ? 2 : 0), closed });
}
export function traceLevel(path: Path2D, c: Contours) {
    for (let i = 0; i < c.count; i++) {
        c.used[i] = 0;
        link(c, c.segments[i * 6]!, i);
        link(c, c.segments[i * 6 + 3]!, i);
    }
    for (let start = 0; start < c.count; start++) {
        if (!c.used[start])
            trace(path, c, start);
    }
    for (let i = 0; i < c.count; i++) {
        const from = c.segments[i * 6]!;
        const to = c.segments[i * 6 + 3]!;
        c.first[from] = c.second[from] = -1;
        c.first[to] = c.second[to] = -1;
    }
    c.count = 0;
}
