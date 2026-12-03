// Adapted from Animate UI. See animate-ui-LICENSE.txt and topography.ts.
import type { GlFrame } from './frame.js';
import { CELL, HILL_RADIUS, RIPPLE_WIDTH, noise } from './terrain.js';
function rippleValue(frame: GlFrame, x: number, y: number) {
    let value = 0;
    for (let r = 0; r < 4; r++) {
        const offset = r * 4;
        if (!frame.ripples[offset + 3])
            continue;
        const p = frame.ripples[offset + 2];
        const d = Math.hypot(x - frame.ripples[offset], y - frame.ripples[offset + 1]) - p * frame.reach;
        value += 0.9 * (1 - p) * Math.cos((d / RIPPLE_WIDTH) * 1.8) * Math.exp(-(d * d) / (2 * RIPPLE_WIDTH * RIPPLE_WIDTH));
    }
    return value;
}
export function samplePoint(frame: GlFrame, x: number, y: number) {
    const nx = x / frame.feature, ny = y / frame.feature;
    let value = noise(nx, ny, frame.z) * 1.1 + noise(nx * 2.1, ny * 2.1, frame.z * 1.7) * 0.45;
    if (frame.lift > 0)
        value += frame.lift * Math.exp(-Math.hypot(x - frame.hill[0], y - frame.hill[1]) / HILL_RADIUS);
    return (value + rippleValue(frame, x, y)) * frame.amount;
}
export function sampleField(frame: GlFrame, cols: number, rows: number, field: Float32Array) {
    let i = 0;
    for (let row = 0; row <= rows; row++) {
        for (let col = 0; col <= cols; col++)
            field[i++] = samplePoint(frame, col * CELL, row * CELL);
    }
}
