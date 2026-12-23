// The light programs of the grove. A beat on a drum runs through every program as a ring of light, outwards from the drums.
import type { Cue, FlightPlan, Program, Show } from '@stage/core';
import { AMBER, VIOLET, exp, floor, fract, hash, max, min, mix, PROGRAMS, set, sin, wave } from '@stage/lights';
import type { Colour, Pixel } from '@stage/lights';
import { AS_PROGRAM, lightFlag, ONE_COLOUR } from './flag-light.ts';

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

const flags = (source: string, pattern = AS_PROGRAM, palette = AS_PROGRAM): Cue => ({ flags: { source, pattern, palette } });
// One whole day without a cut, from sunset to sunset: from the picture under the flags to the drums, into the tent, past the drums and the shrine, round the big tree into the morning, and back through the day. Every program and every way to light the flags has its hour.
const flight = (): FlightPlan => ({
  pace: 1.05,
  way: [ // seconds, clock, camera, looking at, lens
    [0, 21.1, [1.8, 1.6, 17.5], [1.8, 2.8, 0], 39.7], // the picture, at sunset
    [11, 21.8, [-.4, 1.65, 15.2], [1.2, 3, 2], 50],
    [20, 22.35, [-2.3, 1.65, 12.6], [1.6, 4.2, 2.4], 60], // under the flags
    [28, 22.65, [-1.7, 1.65, 10.9], [1.6, 3.9, 2.4], 61],
    [36, 22.9, [.2, 1.85, 11], [1.4, 1.7, 7.2], 60], // the drums
    [44, 23.1, [3.5, 1.85, 9], [1.1, 1.6, 6.8], 59],
    [51, 23.25, [5, 1.6, 5.2], [7.8, 1.5, .8], 60],
    [58, 23.45, [6.9, 1.2, 2.93], [8.8, 1.5, -.9], 66],
    [65, 23.65, [7.86, 1.2, .96], [9.6, 1.6, -2.6], 72], // in the tent
    [72, 23.9, [6.88, 1.23, 2.96], [4.6, 3.1, -1], 64],
    [79, 24.2, [4.8, 1.75, 6.4], [.4, 3.7, .8], 60],
    [87, 24.55, [4.2, 1.7, 11.6], [1.4, 3.4, 0], 54],
    [95, 24.9, [2.3, 1.75, 13.6], [1, 3.2, 0], 52],
    [103, 25.25, [.9, 1.9, 9.4], [.4, 2.1, 0], 52], // over the drums
    [111, 25.65, [.1, 1.75, 5.5], [0, 2.4, 0], 56], // the shrine
    [119, 26.2, [-3.3, 1.65, 3.7], [0, 3, -.5], 58],
    [127, 26.9, [-5.4, 1.7, .4], [0, 4.4, -1.5], 62],
    [134, 27.7, [-6.2, 1.7, -3.1], [1.5, 3.8, -4.5], 60],
    [141, 29, [-4.4, 1.7, -5.9], [4, 3.6, -7.6], 58],
    [149, 30.6, [-.2, 1.8, -7.9], [3, 2.8, -1], 58], // the sun comes up behind the trees
    [157, 33, [3.7, 1.7, -4.6], [5.4, 2.2, 1], 58], // between the big tree and the tent
    [164, 35.4, [4.1, 1.7, .2], [6.8, 1.8, 2.6], 58],
    [172, 38, [4.9, 1.7, 5.2], [3.6, 1.5, 8.6], 58],
    [180, 40.5, [4.6, 1.8, 10.2], [.6, 1.7, 7], 58],
    [188, 42.8, [4.4, 1.8, 14], [-3.5, 3.4, 8.8], 56],
    [197, 44.3, [3.3, 1.7, 16.4], [0, 3.1, 4], 48],
    [206, 45.1, [1.8, 1.6, 17.5], [1.8, 2.8, 0], 39.7],
  ],
  cues: [ // from second, program, how the flags are lit
    [0, 'Golden hour', flags('LED garland', 'Wave', 'Sunset')],
    [12, 'Warm-up', flags('LED garland', 'Breathe', 'Warm white')],
    [23, 'Like the picture'],
    [35, 'Drum circle', flags('LED garland', 'From the drums', 'Sunset')],
    [53, 'Write a prayer', flags('Black light', 'Still', 'Forest')],
    [77, 'Five elements', flags('A light in every flag', 'Still', 'Five elements')],
    [88, 'Rainbow', flags('A light in every flag', 'Line by line', 'Rainbow')],
    [99, 'Heartbeat', flags('Floodlights', AS_PROGRAM, ONE_COLOUR)],
    [110, 'Full power', flags('A light in every flag', 'Chase', 'Rainbow')],
    [122, 'Deep night', flags('LED garland', 'Sparkle', 'Moonlight')],
    [133, 'First light', flags('LED garland', 'Wind', 'Forest')],
    [152, 'Lights off'],
    [169, 'Pixel test'],
    [185, 'Golden hour', flags('LED garland', 'Wave', 'Sunset')],
  ],
});

export const show: Show = {
  programs: [OWN['Like the picture'], OWN['Drum circle'], OWN['Five elements'], OWN['Write a prayer'], PROGRAMS['Warm-up'], PROGRAMS['Golden hour'], PROGRAMS.Rainbow, PROGRAMS.Heartbeat, PROGRAMS['Full power'], PROGRAMS['Deep night'], PROGRAMS['First light'], PROGRAMS['Pixel test'], PROGRAMS['Lights off']].map(played),
  flight,
};
