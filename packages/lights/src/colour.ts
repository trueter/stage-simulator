// Small tools for light programs. A colour is red, green and blue from 0 to 1; o is the colour a program writes into.
export type Colour = number[];

export const { sin, cos, exp, abs, max, min, floor, PI } = Math;
export const fract = (v: number) => v - floor(v), sat = (v: number) => max(0, min(1, v)), smooth = (a: number, b: number, v: number) => { v = sat((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const hash = (n: number) => fract(sin(n * 127.1) * 43758.55);
export const wave = (v: number) => .5 + .5 * sin(v * 2 * PI);
export const comet = (d: number, tail: number) => d < 0 ? 0 : exp(-d / tail);
export const set = (o: Colour, c: Colour, k: number) => { o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
export const mix = (o: Colour, a: Colour, b: Colour, m: number, k = 1) => { for (let i = 0; i < 3; i++) o[i] = (a[i] + (b[i] - a[i]) * m) * k; };
export const hue = (o: Colour, h: number, k = 1, s = 1) => { h = fract(h) * 6; const f = (n: number) => { const v = (n + h) % 6; return 1 - s * max(0, min(v, 4 - v, 1)); }; o[0] = f(5) * k; o[1] = f(3) * k; o[2] = f(1) * k; };
export const AMBER = [1, .5, .08], ROSE = [1, .16, .36], PINK = [1, .1, .6], VIOLET = [.5, .1, 1], BLUE = [.08, .2, 1], TEAL = [.05, .8, .75], WARM = [1, .72, .42], RED = [1, .06, .04], GOLD = [1, .66, .16], ICE = [.6, .8, 1];

// colour round: amber, rose, magenta, violet blue and back; reach 1 goes all the way to blue
const ROUND = [[1, .42, .08], [1, .14, .3], [.95, .1, .75], [.35, .16, 1], [.9, .12, .7], [1, .2, .22]];
export const drift = (v: number, reach: number): Colour => { v = fract(v) * 6 % 6; const i = floor(v), a = ROUND[i], b = ROUND[(i + 1) % 6], e = smooth(0, 1, v - i); return a.map((x, k) => { const y = x + (b[k] - x) * e, m = ROUND[2][k]; return i === 2 || i === 3 ? m + (y - m) * reach : y; }); };
export const drift3 = (o: Colour, v: number, reach: number, k = 1) => { const c = drift(v, reach); set(o, c, k); };
