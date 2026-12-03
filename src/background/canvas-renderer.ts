// Adapted from Animate UI. See animate-ui-LICENSE.txt and topography.ts.
import { sampleField } from './canvas-field.js';
import { createContours, traceLevel } from './contours.js';
import type { GlFrame } from './frame.js';
import { cellSegments } from './marching-squares.js';
import { CELL, RANGE } from './terrain.js';
class CanvasTerrain {
    width = 0;
    height = 0;
    cols = 0;
    rows = 0;
    field = new Float32Array(0);
    levelLow = new Int16Array(0);
    levelHigh = new Int16Array(0);
    bucketStart = new Int32Array(0);
    bucketCells = new Int32Array(0);
    contours = createContours(0);
    constructor(private context: CanvasRenderingContext2D) { }
    resize(frame: GlFrame) {
        if (this.width === frame.width && this.height === frame.height)
            return;
        this.width = frame.width;
        this.height = frame.height;
        this.cols = Math.ceil(this.width / CELL) + 1;
        this.rows = Math.ceil(this.height / CELL) + 1;
        this.field = new Float32Array((this.cols + 1) * (this.rows + 1));
        this.levelLow = new Int16Array(this.rows * this.cols);
        this.levelHigh = new Int16Array(this.rows * this.cols);
        this.contours = createContours(2 * (this.rows + 1) * (this.cols + 1) + 4);
    }
    corners(cell: number): [
        number,
        number,
        number,
        number
    ] {
        const row = (cell / this.cols) | 0, col = cell - row * this.cols;
        const i = row * (this.cols + 1) + col;
        return [this.field[i]!, this.field[i + 1]!, this.field[i + this.cols + 2]!, this.field[i + this.cols + 1]!];
    }
    levels(step: number) {
        let lowest = Infinity, highest = -Infinity;
        for (let cell = 0; cell < this.rows * this.cols; cell++) {
            const values = this.corners(cell);
            const first = Math.ceil((Math.min(...values) + RANGE) / step);
            const last = Math.floor((Math.max(...values) + RANGE) / step);
            this.levelLow[cell] = first;
            this.levelHigh[cell] = last;
            lowest = Math.min(lowest, first);
            highest = Math.max(highest, last);
        }
        return { lowest, highest };
    }
    buckets(lowest: number, highest: number) {
        const span = highest - lowest + 1;
        if (this.bucketStart.length < span + 1)
            this.bucketStart = new Int32Array(span + 1);
        this.bucketStart.fill(0, 0, span + 1);
        let entries = 0;
        for (let cell = 0; cell < this.rows * this.cols; cell++) {
            for (let level = this.levelLow[cell]!; level <= this.levelHigh[cell]!; level++) {
                this.bucketStart[level - lowest + 1]!++;
                entries++;
            }
        }
        for (let l = 0; l < span; l++)
            this.bucketStart[l + 1]! += this.bucketStart[l]!;
        if (this.bucketCells.length < entries)
            this.bucketCells = new Int32Array(entries * 2);
        this.fillBuckets(lowest, span);
    }
    fillBuckets(lowest: number, span: number) {
        const fill = this.bucketStart.slice(0, span);
        for (let cell = 0; cell < this.rows * this.cols; cell++) {
            for (let level = this.levelLow[cell]!; level <= this.levelHigh[cell]!; level++)
                this.bucketCells[fill[level - lowest]!++] = cell;
        }
    }
    contourLevel(level: number, lowest: number, path: Path2D, step: number) {
        const end = this.bucketStart[level - lowest + 1]!;
        for (let e = this.bucketStart[level - lowest]!; e < end; e++) {
            const cell = this.bucketCells[e]!;
            const row = (cell / this.cols) | 0, col = cell - row * this.cols;
            cellSegments(this.contours, { values: this.corners(cell), index: row * (this.cols + 1) + col,
                stride: this.cols + 1, x: col * CELL, y: row * CELL }, level * step - RANGE);
        }
        traceLevel(path, this.contours);
    }
    paint(frame: GlFrame, minor: Path2D, major: Path2D) {
        const context = this.context;
        context.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
        context.clearRect(0, 0, this.width, this.height);
        context.strokeStyle = `rgb(${frame.color.map(channel => Math.round(channel * 255)).join(',')})`;
        context.lineCap = 'round';
        context.globalAlpha = 0.4;
        context.lineWidth = 1;
        context.stroke(minor);
        context.globalAlpha = 0.85;
        context.lineWidth = 1.5;
        context.stroke(major);
        context.globalAlpha = 1;
    }
    render = (frame: GlFrame) => {
        this.resize(frame);
        if (!this.width || !this.height)
            return;
        sampleField(frame, this.cols, this.rows, this.field);
        const minor = new Path2D(), major = new Path2D();
        const { lowest, highest } = this.levels(frame.step);
        if (Number.isFinite(lowest) && highest >= lowest) {
            this.buckets(lowest, highest);
            for (let level = lowest; level <= highest; level++)
                this.contourLevel(level, lowest, level % 5 === 0 ? major : minor, frame.step);
        }
        this.paint(frame, minor, major);
    };
}
export function createCanvasRenderer(context: CanvasRenderingContext2D) {
    return new CanvasTerrain(context).render;
}
