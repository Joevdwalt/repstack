import assert from 'node:assert/strict';
import test from 'node:test';
import { samplePoint } from './canvas-field.js';
import { createContours } from './contours.js';
import type { GlFrame } from './frame.js';
import { cellSegments } from './marching-squares.js';
import { noise, PERMUTATION } from './terrain.js';
test('terrain noise is deterministic, periodic, and zero on lattice points', () => {
    assert.equal(new Set(PERMUTATION.subarray(0, 256)).size, 256);
    assert.deepEqual(PERMUTATION.subarray(0, 256), PERMUTATION.subarray(256));
    assert.equal(noise(0, 0, 0), 0);
    assert.equal(noise(0.25, 0.5, 0.75), noise(0.25, 0.5, 0.75));
    assert.ok(Math.abs(noise(0.25, 0.5, 0.75) - noise(256.25, 0.5, 0.75)) < 1e-10);
});
test('canvas samples preserve amplitude, lift, and disabled ripple behaviour', () => {
    const frame: GlFrame = { width: 10, height: 10, dpr: 1, feature: 100, z: 0, step: 0.1, amount: 1, lift: 0, hill: [0, 0], ripples: new Float32Array(16), reach: 10, color: [0, 0, 0] };
    assert.equal(samplePoint(frame, 0, 0), 0);
    assert.equal(samplePoint({ ...frame, lift: 1 }, 0, 0), 1);
    assert.equal(samplePoint({ ...frame, amount: 0 }, 3, 4), 0);
});
test('marching squares handles every case, including ambiguous saddles', () => {
    for (let code = 0; code < 16; code++) {
        const contours = createContours(20);
        const values = [8, 4, 2, 1].map(bit => code & bit ? 1 : -1) as [
            number,
            number,
            number,
            number
        ];
        cellSegments(contours, { values, index: 0, stride: 2, x: 0, y: 0 }, 0);
        const expected = code === 0 || code === 15 ? 0 : code === 5 || code === 10 ? 2 : 1;
        assert.equal(contours.count, expected);
        assert.ok([...contours.segments.subarray(0, expected * 6)].every(Number.isFinite));
    }
});
