// The light programs of the grove. A beat on a drum runs through every program as a ring of light, outwards from the drums.
import type { FlightPlan, Program, Show } from '@stage/core';
import { AMBER, VIOLET, exp, floor, fract, hash, max, min, mix, PROGRAMS, set, sin, wave } from '@stage/lights';
import type { Colour, Pixel } from '@stage/lights';
import { lightFlag } from './flag-light.ts';

// ---- Beats ----
interface Beat { at: number; pad: number; color: Colour }
const SPEED = 7.5; // metres a second
const beats: Beat[] = []; let now = 0;
/** Somebody hits a drum. */
export function hit(pad: number, color: Colour) { beats.push({ at: now, pad, color }); if (beats.length > 6) beats.shift(); }
/** The light of one beat at a pixel: its own drum flashes, then a ring runs out and fades. */
function ring(p: Pixel, o: Colour, age: number, pad: number, color: Colour) {
  if (age < 0 || age > 5) return; if (p.role === 'drum') { const k = p.data.pad === pad ? 1.5 * exp(-age * 5) : 0; for (let i = 0; i < 3; i++) o[i] += k * (.5 + color[i]); return; }
  const behind = age * SPEED - p.r; if (behind < 0 || behind > 7) return; const k = 1.7 * exp(-behind * .95) * exp(-age * .55); if (k < .01) return;
  for (let i = 0; i < 3; i++) o[i] = o[i] * (1 - .7 * min(1, k)) + color[i] * k;
}
const drummed = (p: Pixel, o: Colour) => { for (const b of beats) ring(p, o, now - b.at, b.pad, b.color); }, silent = () => {};
/** Any program, with the light chosen for the flags and the beats that people play on top of it. */
const played = (program: Program): Program => { const top = program.name === 'Lights off' ? silent : drummed; return program.plain ? program : { ...program, f(p: Pixel, t, o) { now = t; program.f(p, t, o); if (p.role === 'flag') lightFlag(program, p, t, o, top); else top(p, o); } }; };

// ---- Programs ----
const twinkle = (p: Pixel, t: number) => { const h = hash(p.id * 1.7); return .72 + .28 * wave(t * (.12 + .2 * h) + h) + 1.1 * max(0, sin(t * (.5 + h) + h * 40)) ** 24; };
const NO_TENT = { tent: [0, 0, 0] as [number, number, number], proj: 0, speed: 0 };
/** The colours of the picture. */
function picture(p: Pixel, o: Colour) {
  const { bands, colors, line } = p.data;
  if (bands) set(o, bands[floor(p.u * p.turns) % bands.length], 1); else if (colors) set(o, colors[(p.i + line * 4) % colors.length], 1); else set(o, p.base, 1);
}
const LUNG_TA = [[.06, .22, 1], [.85, .85, 1], [1, .05, .05], [.04, .8, .16], [1, .72, .04]]; // the traditional order: blue sky, white air, red fire, green water, yellow earth
// a slow groove: at which sixteenth of two bars which drum plays
const GROOVE: [number, number][] = [[0, 2], [3, 0], [6, 3], [8, 5], [11, 1], [14, 4], [16, 2], [19, 5], [22, 3], [24, 0], [27, 4], [30, 1]], STEP = .19, BAR = 32 * STEP, PADS = [[.6, .24, 1], [.75, .4, 1], [.45, .25, 1], [.2, .4, 1], [1, .5, .22], [1, .36, .1]];

const OWN: Record<string, Program> = {
  'Like the picture': { name: 'Like the picture', ...NO_TENT, f(p, t, o) { picture(p, o); const k = p.data.still ? .6 : p.role === 'pole' || p.role === 'tree' || p.role === 'edge' ? twinkle(p, t) : p.role === 'flag' ? .82 + .18 * wave(t * .1 + p.s * .03) : p.role === 'drum' ? .72 : .95; for (let i = 0; i < 3; i++) o[i] *= k; } },
  'Drum circle': { name: 'Drum circle', ...NO_TENT, f(p, t, o) { // plays by itself; beats that people play come on top
    picture(p, o); const k = p.role === 'uv' ? .8 : p.role === 'drum' ? .5 : p.zone === 'shrine' ? .55 : .2; for (let i = 0; i < 3; i++) o[i] *= k;
    const bar = floor(t / BAR), into = t - bar * BAR; for (const [step, pad] of GROOVE) { let age = into - step * STEP; if (age < 0) age += BAR; if (age < 3.4) ring(p, o, age, pad, PADS[pad]); }
  } },
  'Five elements': { name: 'Five elements', ...NO_TENT, poles: 'Swirl', f(p, t, o) { // the five colours of Tibetan prayer flags, carried outwards by a slow wind
    const v = p.role === 'flag' ? p.i - floor(t * .7) : (p.r * .16 - t * .1), n = ((floor(v) % 5) + 5) % 5, gust = .55 + .45 * wave(p.x * .06 + p.z * .04 - t * .13); set(o, LUNG_TA[n], gust); if (p.role === 'uv') set(o, VIOLET, .9); if (p.zone === 'shrine') set(o, AMBER, .8); } },
  'Write a prayer': { name: 'Write a prayer', ...NO_TENT, f(p, t, o) { // everything steps back so that the ink in the tent stands out
    if (p.role === 'uv') return set(o, VIOLET, 1); const near = p.zone === 'tent' || p.zone === 'shrine'; mix(o, [.25, .08, .7], [.05, .12, .6], wave(p.x * .05 + p.z * .07 + t * .05), near ? .45 : .28 + .14 * wave(t * .08 + hash(p.f))); if (p.zone === 'shrine') set(o, AMBER, .6 + .1 * wave(t * .3)); if (fract(hash(p.id) + t * .03) > .992) for (let i = 0; i < 3; i++) o[i] += .5; } },
};

// One whole day without a cut: from the picture at night round the big tree, through the day, to the drums and into the tent, and back to the picture. The night gets a little more time than the day.
const flight = (): FlightPlan => ({
  pace: 1.22,
  way: [ // seconds, clock, camera, looking at, lens
    [0, .5, [1.8, 1.6, 17.5], [1.8, 2.8, 0], 39.7], // the picture
    [9, .95, [1.7, 1.7, 13.4], [1.2, 2.5, 0], 46],
    [16, 1.45, [.9, 1.9, 9.4], [.4, 2.1, 0], 52], // over the drums
    [23, 2.1, [.1, 1.75, 5.5], [0, 2.2, 0], 54], // the shrine
    [30, 2.95, [-3.3, 1.65, 3.7], [0, 3, -.5], 58],
    [37, 4.1, [-5.4, 1.7, .4], [0, 4.4, -1.5], 62],
    [43, 5.3, [-6.2, 1.7, -3.1], [1.5, 3.8, -4.5], 60],
    [49, 6.5, [-4.4, 1.7, -5.9], [4, 3.6, -7.6], 58], // the sun comes up behind the trees
    [57, 8.6, [-.2, 1.8, -7.9], [3, 2.8, -1], 58],
    [65, 11, [3.7, 1.7, -4.6], [5.4, 2.2, 1], 58], // between the big tree and the tent
    [72, 13.1, [4.1, 1.7, .2], [6.8, 1.8, 2.6], 58],
    [80, 15.2, [4.9, 1.7, 5.2], [3.6, 1.5, 8.6], 58],
    [88, 17.3, [4.6, 1.8, 10.2], [.6, 1.7, 7], 58],
    [95, 19.1, [4.4, 1.8, 14], [-3.5, 3.4, 8.8], 56], // the sun sets behind the trees
    [102, 20.5, [2.2, 1.7, 16], [-1.5, 3.2, 4], 52],
    [109, 21.7, [-1.8, 1.65, 14], [1, 3, 3], 56],
    [116, 22.55, [-2.4, 1.6, 11], [2.2, 4.6, 2], 62], // under the flags
    [123, 22.9, [.2, 1.85, 11], [1.4, 1.3, 7.4], 56], // the drums
    [131, 23.2, [3.5, 1.85, 9], [1.1, 1.3, 7.2], 56],
    [138, 23.45, [5, 1.6, 5.2], [7.8, 1.5, .8], 60],
    [145, 23.7, [6.9, 1.2, 2.93], [8.8, 1.5, -.9], 66],
    [152, 23.9, [7.86, 1.2, .96], [9.6, 1.6, -2.6], 72], // in the tent
    [159, 24.05, [6.9, 1.22, 2.93], [7.6, 2.4, -1.5], 64],
    [166, 24.2, [4.9, 1.75, 6], [.6, 3, 1.2], 58],
    [174, 24.35, [4.4, 1.7, 11.6], [1.4, 3, 0], 50],
    [183, 24.5, [1.8, 1.6, 17.5], [1.8, 2.8, 0], 39.7],
  ],
  cues: [ // from second, program
    [0, 'Like the picture'], [20, 'Deep night'], [38, 'First light'], [59, 'Warm-up'], [86, 'Golden hour'], [106, 'Like the picture'], [120, 'Drum circle'], [141, 'Write a prayer'], [160, 'Five elements'], [172, 'Like the picture'],
  ],
});

export const show: Show = {
  programs: [OWN['Like the picture'], OWN['Drum circle'], OWN['Five elements'], OWN['Write a prayer'], PROGRAMS['Warm-up'], PROGRAMS['Golden hour'], PROGRAMS.Rainbow, PROGRAMS.Heartbeat, PROGRAMS['Full power'], PROGRAMS['Deep night'], PROGRAMS['First light'], PROGRAMS['Pixel test'], PROGRAMS['Lights off']].map(played),
  flight,
};
