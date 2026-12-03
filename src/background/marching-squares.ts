// Adapted from Animate UI. See animate-ui-LICENSE.txt and topography.ts.
import { addSegment, type Contours, type Edge } from './contours.js';
import { CELL } from './terrain.js';
type Corners = [
    number,
    number,
    number,
    number
];
type Cell = {
    values: Corners;
    index: number;
    stride: number;
    x: number;
    y: number;
};
const pairs: Record<number, [
    number,
    number
][]> = {
    1: [[0, 2]], 14: [[0, 2]], 2: [[2, 1]], 13: [[2, 1]],
    3: [[0, 1]], 12: [[0, 1]], 4: [[3, 1]], 11: [[3, 1]],
    6: [[3, 2]], 9: [[3, 2]], 7: [[0, 3]], 8: [[0, 3]],
};
function intersections(cell: Cell, v: number): Edge[] {
    const { values: [a, b, c, d], index: i, stride, x, y } = cell;
    const top = i * 2;
    return [
        [top + 1, x, y + ((v - a) / (d - a)) * CELL],
        [top + 3, x + CELL, y + ((v - b) / (c - b)) * CELL],
        [top + stride * 2, x + ((v - d) / (c - d)) * CELL, y + CELL],
        [top, x + ((v - a) / (b - a)) * CELL, y],
    ];
}
export function cellSegments(contours: Contours, cell: Cell, v: number) {
    const [a, b, c, d] = cell.values;
    const code = (a > v ? 8 : 0) | (b > v ? 4 : 0) | (c > v ? 2 : 0) | (d > v ? 1 : 0);
    if (code === 0 || code === 15)
        return;
    const center = (a + b + c + d) / 4 > v;
    const ambiguous: [
        number,
        number
    ][] = (code === 5) === center ? [[0, 3], [2, 1]] : [[0, 2], [3, 1]];
    const edges = intersections(cell, v);
    for (const [from, to] of pairs[code] ?? ambiguous)
        addSegment(contours, edges[from], edges[to]);
}
