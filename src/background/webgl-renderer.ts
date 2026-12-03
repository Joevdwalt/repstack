/**
 * Adapted from Animate UI's Topography Background for vanilla TypeScript.
 * https://animate-ui.com/docs/backgrounds/topography
 * Copyright (c) 2025 Elliot Sutton. MIT + Commons Clause.
 * Full license: ./animate-ui-LICENSE.txt (distributed alongside this module).
 */
import type { GlFrame } from './frame.js';
import { FRAGMENT, VERTEX } from './shaders.js';
import { HILL_RADIUS, PERMUTATION, RANGE, RIPPLE_WIDTH } from './terrain.js';
function compile(gl: WebGLRenderingContext, type: number, source: string) {
    const shader = gl.createShader(type);
    if (!shader)
        return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}
export function createGlRenderer(gl: WebGLRenderingContext) {
    if (!gl.getExtension('OES_standard_derivatives'))
        return null;
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program)
        return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        return null;
    gl.useProgram(program);
    configureBuffer(gl, program);
    configureTexture(gl);
    const uniforms = configureUniforms(gl, program);
    return (frame: GlFrame) => {
        const w = Math.max(1, Math.round(frame.width * frame.dpr));
        const h = Math.max(1, Math.round(frame.height * frame.dpr));
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uniforms.size, w, h);
        gl.uniform1f(uniforms.dpr, frame.dpr);
        gl.uniform1f(uniforms.feature, frame.feature);
        gl.uniform1f(uniforms.z, frame.z);
        gl.uniform1f(uniforms.step, frame.step);
        gl.uniform1f(uniforms.amount, frame.amount);
        gl.uniform1f(uniforms.lift, frame.lift);
        gl.uniform2f(uniforms.hill, frame.hill[0], frame.hill[1]);
        gl.uniform4fv(uniforms.ripples, frame.ripples);
        gl.uniform1f(uniforms.reach, frame.reach);
        gl.uniform3f(uniforms.color, ...frame.color);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
}
function configureBuffer(gl: WebGLRenderingContext, program: WebGLProgram) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
}
function configureTexture(gl: WebGLRenderingContext) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, PERMUTATION.subarray(0, 256));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
function configureUniforms(gl: WebGLRenderingContext, program: WebGLProgram) {
    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
        permutation: at('permutation'),
        size: at('size'),
        dpr: at('dpr'),
        feature: at('feature'),
        z: at('z'),
        step: at('step'),
        range: at('range'),
        amount: at('amount'),
        lift: at('lift'),
        hillRadius: at('hillRadius'),
        hill: at('hill'),
        ripples: at('ripples'),
        reach: at('reach'),
        rippleWidth: at('rippleWidth'),
        color: at('color'),
    };
    gl.uniform1i(uniforms.permutation, 0);
    gl.uniform1f(uniforms.range, RANGE);
    gl.uniform1f(uniforms.hillRadius, HILL_RADIUS);
    gl.uniform1f(uniforms.rippleWidth, RIPPLE_WIDTH);
    return uniforms;
}
