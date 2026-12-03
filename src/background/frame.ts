export type GlFrame = {
    width: number;
    height: number;
    dpr: number;
    feature: number;
    z: number;
    step: number;
    amount: number;
    lift: number;
    hill: [
        number,
        number
    ];
    ripples: Float32Array;
    reach: number;
    color: [
        number,
        number,
        number
    ];
};
