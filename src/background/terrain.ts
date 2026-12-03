/**
 * Adapted from Animate UI's Topography Background for vanilla TypeScript.
 * https://animate-ui.com/docs/backgrounds/topography
 * Copyright (c) 2025 Elliot Sutton. MIT + Commons Clause.
 * Full license: ./animate-ui-LICENSE.txt (distributed alongside this module).
 */
export const CELL = 10;
export const RELAX = 2;
export const FEATURE = 280;
export const RANGE = 0.95;
export const HILL_RADIUS = 90;
export const RIPPLE_WIDTH = 60;
export const PERMUTATION = (() => {
    const table = Array.from({ length: 256 }, (_, i) => i);
    let seed = 1013;
    for (let i = 255; i > 0; i--) {
        seed = (seed * 16807) % 2147483647;
        const j = seed % (i + 1);
        [table[i], table[j]] = [table[j]!, table[i]!];
    }
    return Uint8Array.from([...table, ...table]);
})();
function fade(t: number) {
    return t * t * t * (t * (t * 6 - 15) + 10);
}
function lerp(a: number, b: number, t: number) {
    return a + (b - a) * t;
}
function grad(hash: number, x: number, y: number, z: number) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}
export function noise(x: number, y: number, z: number) {
    const p = PERMUTATION;
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = p[X]! + Y;
    const AA = p[A]! + Z;
    const AB = p[A + 1]! + Z;
    const B = p[X + 1]! + Y;
    const BA = p[B]! + Z;
    const BB = p[B + 1]! + Z;
    return lerp(lerp(lerp(grad(p[AA]!, x, y, z), grad(p[BA]!, x - 1, y, z), u), lerp(grad(p[AB]!, x, y - 1, z), grad(p[BB]!, x - 1, y - 1, z), u), v), lerp(lerp(grad(p[AA + 1]!, x, y, z - 1), grad(p[BA + 1]!, x - 1, y, z - 1), u), lerp(grad(p[AB + 1]!, x, y - 1, z - 1), grad(p[BB + 1]!, x - 1, y - 1, z - 1), u), v), w);
}
