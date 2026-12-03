/**
 * Adapted from Animate UI's Topography Background for vanilla TypeScript.
 * https://animate-ui.com/docs/backgrounds/topography
 * Copyright (c) 2025 Elliot Sutton. MIT + Commons Clause.
 * Full license: ./animate-ui-LICENSE.txt (distributed alongside this module).
 */
import { createCanvasRenderer } from './canvas-renderer.js';
import type { GlFrame } from './frame.js';
import { FEATURE, RANGE } from './terrain.js';
import { createGlRenderer } from './webgl-renderer.js';
class Topography {
    canvas!: HTMLCanvasElement;
    gl!: WebGLRenderingContext | null;
    render!: ((frame: GlFrame) => void) | null;
    drawTerrain!: (frame: GlFrame) => void;
    reducedMotion!: MediaQueryList;
    forcedColors!: MediaQueryList;
    width!: number;
    height!: number;
    dpr!: number;
    frameId!: number;
    last!: number;
    elapsed!: number;
    lost!: boolean;
    rippleData!: Float32Array<ArrayBuffer>;
    observer!: ResizeObserver;
    constructor() {
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'topography-background';
        this.canvas.setAttribute('aria-hidden', 'true');
        this.gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
        this.render = this.gl ? createGlRenderer(this.gl) : null;
        if (!this.render) {
            // A canvas that acquired WebGL cannot subsequently acquire a 2D context.
            this.canvas = this.canvas.cloneNode() as HTMLCanvasElement;
            const context = this.canvas.getContext('2d');
            if (!context)
                return;
            this.render = createCanvasRenderer(context);
        }
        this.drawTerrain = this.render;
        document.body.prepend(this.canvas);
        this.initialiseAnimation();
    }
    initialiseAnimation() {
        this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
        this.forcedColors = matchMedia('(forced-colors: active)');
        this.width = 0;
        this.height = 0;
        this.dpr = 1;
        this.frameId = 0;
        this.last = 0;
        this.elapsed = 0;
        this.lost = false;
        this.rippleData = new Float32Array(16);
        this.canvas.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            this.lost = true;
            this.canvas.hidden = true;
            cancelAnimationFrame(this.frameId);
        });
        this.observer = new ResizeObserver(this.resize);
        this.observer.observe(this.canvas);
        this.reducedMotion.addEventListener('change', this.update);
        this.forcedColors.addEventListener('change', this.update);
        document.addEventListener('visibilitychange', this.update);
        window.addEventListener('pagehide', () => { cancelAnimationFrame(this.frameId); this.last = 0; });
        window.addEventListener('pageshow', this.update);
        this.resize();
    }
    draw = (): void => {
        const reduce = this.reducedMotion.matches;
        this.drawTerrain({
            width: this.width, height: this.height, dpr: this.dpr, feature: FEATURE * 1.25,
            z: (reduce ? 0 : this.elapsed) * 0.00005 * 0.45,
            step: 2 * RANGE / 16,
            amount: reduce ? 1 : 1 - Math.pow(1 - Math.min(1, this.elapsed / 1800), 3),
            lift: 0,
            hill: [0, 0], ripples: this.rippleData,
            reach: Math.hypot(this.width, this.height) * 0.8,
            color: [0.44, 0.72, 0.87],
        });
    };
    playing = (): boolean => {
        return !document.hidden && !this.reducedMotion.matches && !this.forcedColors.matches && !this.lost;
    };
    tick = (now: number): void => {
        this.frameId = 0;
        if (!this.playing())
            return;
        if (!this.last)
            this.last = now;
        const delta = now - this.last;
        // Full-viewport terrain needs fewer redraws than the reference's small demo.
        if (delta >= 1000 / 30) {
            const step = Math.min(delta, 64);
            this.elapsed += step;
            this.last = now;
            this.draw();
        }
        this.frameId = requestAnimationFrame(this.tick);
    };
    update = (): void => {
        cancelAnimationFrame(this.frameId);
        this.frameId = 0;
        this.last = 0;
        if (!this.lost && !document.hidden && !this.forcedColors.matches)
            this.draw();
        if (this.playing())
            this.frameId = requestAnimationFrame(this.tick);
    };
    resize = (): void => {
        const rect = this.canvas.getBoundingClientRect();
        this.width = rect.width;
        this.height = rect.height;
        this.dpr = Math.max(1, Math.min(devicePixelRatio || 1, 1.5));
        this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
        this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
        this.update();
    };
}
export function startTopography() {
    const instance = new Topography();
    void instance;
}
